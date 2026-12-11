# ArenaGO — arquitetura backend e contratos vigentes

Referência: **10/12/2026**, `develop`, commit `18bb819751aa473aa37bffea4542cdfc57a14410`. Inventário extraído estaticamente: 97 rotas em controllers, 28 tabelas Drizzle e migrations 0001–0014. Não houve inicialização da API, banco, teste ou build nesta revisão. Contratos propostos nas versões v0.x não são endpoints vigentes por presunção.

## Mapa e fronteiras

O [AppModule](../../backend/src/app.module.ts) integra Database, Auth, Events, Participations, AdminEvents, Games, Profile, AdminRoleManagement e PushNotifications. O [bootstrap](../../backend/src/main.ts) configura `/api/v1`, proxy confiável, shutdown e bind. NestJS/Express recebe HTTP; controllers validam entrada, guards resolvem sessão; serviços autorizam e coordenam transações; PostgreSQL decide tempo, elegibilidade e integridade. O app representa esses estados e preserva intenções, sem decidir autorização.

| Domínio | Responsabilidades e fontes |
| --- | --- |
| Auth | Cadastro/login, sessão, refresh, TOTP, verificação de e-mail, recuperação de senha; `backend/src/auth/` |
| AdminRoleManagement | Consulta/lookup/concessão/revogação e invariantes de admins; módulo próprio e enrollment no Auth |
| Profile/Games | Perfil/questionário, estatísticas pessoais, jogos e versões; `profile/`, `games/` |
| Participations | Lookup, admissão, cancelamento/finalização e entrada externa Staff; `participations/` |
| Events | Filas, estações, atendimento, operações Staff e encerramento temporal; `events/events.module.ts` |
| AdminEvents | Configuração, catálogo, horários, fila externa, fechamento, Histórico/BI/público e exportação; `events/admin-events.module.ts` |
| Evaluations | Leitura/elegibilidade, envio/edição e histórico; controllers registrados por ParticipationsModule |
| Database | Injeção do pool/Drizzle e schema; não é serviço de limpeza nem repositório por usuário |
| PushNotifications/Staff notifications | Instalações, publicação após commit e transporte melhor esforço; indisponibilidade não desfaz atendimento |

O monólito mantém transações no mesmo PostgreSQL. Não é implementado banco analítico separado nem coordenação distribuída por Redis. A inicialização pode inserir catálogo/versão via OnModuleInit e iniciar regularização; iniciar o serviço não é inspeção somente leitura.

## Referências completas de contrato e persistência

- [Inventário HTTP e DTOs](API_ARENAGO.md): todas as rotas, handlers, guardas declaradas, parâmetros e ligações aos schemas/serviços.
- [Dicionário PostgreSQL](DICIONARIO_POSTGRESQL_ARENAGO.md): todos os campos, tipos, nulabilidade/defaults, PK/FK/UNIQUE/CHECK/índices de cada tabela; objetos SQL adicionais e histórico integral das migrations.
- [README backend](../../backend/README.md): configuração e comandos existentes.
- [Panorama](../geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md) e [Planejamento](../geral/PLANEJAMENTO_ARENAGO.md): jornadas, requisitos, estado e evidências.

As expressões Drizzle do dicionário são transcrições do código atual. SQL das migrations é fonte adicional de triggers/funções não expressos em Drizzle. O journal local não autentica sozinho o schema de um servidor. O dicionário não inventa constraints por analogia.

## Autenticação e autorização

Cadastro público recebe nome/e-mail/senha, cria participante e sessão conforme validação. Senha usa Argon2id, política local de senhas comuns e limitadores de cadastro/login. O access JWT dura 15 minutos; refresh é opaco, persistido por hash e rotacionado. Sessão tem limite absoluto de 30 dias, sem extensão no refresh; novo login substitui a anterior. Reuso de refresh consumido revoga sessão. O cliente não pode repetir automaticamente um refresh cujo consumo é desconhecido.

`RequireSessionAuth`/SessionAuthGuard resolvem usuário e sessão atuais. Papel enviado pelo cliente, UUID de rota e precedência de navegação não autorizam. Serviços revalidam atividade, revogação, concessão e fator, inclusive sob locks nos comandos críticos. Admin global precisa 2FA; Staff precisa concessão no evento. A precedência de tela é admin > staff > participante, não uma hierarquia que dispense guardas.

Admin recebe desafio temporário no login (5 minutos), sem acesso administrativo até TOTP/código de recuperação válido. Tokens temporários têm finalidade distinta de access. Há credenciais TOTP protegidas, prevenção de reuso, códigos de recuperação de uso único e auditoria. O primeiro bootstrap é CLI restrito; convites posteriores usam `totp-invitation` e `/auth/2fa/enrollment/setup|confirm`, introduzidos na 0010. A ausência histórica do onboarding de outros Admins foi superada; recuperação/reset geral e contingência continuam sem fluxo integral comprovado.

A concessão exige elegibilidade; revogação protege o último Admin apto conforme a regra do serviço. Isso não garante dois Admins operacionais, que são diretriz anterior de operação. Convite/ativação não permitem inscrição administrativa pública. Não registrar segredos TOTP, códigos, tokens ou URLs autenticadas.

Recuperação de senha (`forgot-password`, `reset-password`) usa token de uso único, validade 30 minutos, respostas públicas não enumeradoras, cooldown/limites e revogação de sessões na conclusão. Verificação de e-mail tem fluxo e token separados. Disponibilidade e destinatário do transporte não são garantidos pelo retorno público uniforme. Fonte: controladores e serviços Auth, [PARTICIPANTE-03](../participante/PARTICIPANTE_03_IMPLEMENTACAO.md).

O proxy usa allowlist explícita `ARENAGO_TRUSTED_PROXY_CIDRS`, desativada por padrão, recusando faixas universais. Os rate limits são locais ao processo. A topologia e cabeçalhos efetivos de Render não foram reatestados; não declarar proteção distribuída ou correta atribuição universal de IP.

## Modelo relacional e integridade

Identidade é compartilhada: `users` tem perfil e papéis, sessões e credenciais. Um evento possui experiências, cada experiência estações e filas; um modelo de catálogo pode gerar experiências em vários eventos. `experience_template_id` é nullable para legados. `default_stations` é lista JSONB do modelo, não vínculo vivo entre linhas de estação e catálogo.

Cada participação pertence a um usuário/evento, com inscrição, entrada efetiva e finalização separadas. Filas/atendimentos referenciam participação, experiência e estação, com FKs compostas para isolamento. Avaliação e snapshot são por participação. `external_entry_calls` preserva chamadas de ingresso; não é a mesma ocorrência de `service_sessions`. `idempotency_operations` preserva a decisão de um comando e sua referência/resultado; `audit_logs` preserva rastreabilidade distinta de replay.

Há UNIQUEs parciais para participação corrente, fila corrente, chamada pendente e relações elegíveis; índices e checks protegem estados e tempo. `bigint` de ordem é projetado como string quando necessário para evitar perda de precisão JavaScript. Datas precisas em DTOs podem preservar microssegundos; não reformatar versões esperadas com precisão inferior. O dicionário detalha defaults e nulabilidade por coluna.

## Estados e transições

| Domínio | Estados e efeitos |
| --- | --- |
| Evento persistido | scheduled → open → closing/closed, conforme regras; leituras derivam fase efetiva scheduled/not_ready/open/closing/closed. `not_ready` não é valor persistido do status. |
| Participação | `waiting` (espera externa) → `active` (Arena) → `finished`; cancelamento pode produzir `canceled`. `arena_entered_at` distingue inscrição de entrada e persiste após finalização. |
| Fila interna | `waiting` → `called` → `closed`. O resultado é registrado em `close_reason`, por exemplo completed/absent/staff_queue_removed; não são novos valores do status. |
| Atendimento | `pending` → `completed`/`absent`/`canceled`. Remoção/desistência/encerramento têm motivo próprio em `cancel_reason`; ausência/remoção libera estação segundo transação. |
| Estação | available/unavailable; disponibilidade não mede sozinha ocupação. Ocupação deriva do atendimento pendente. |
| Avaliação | Ausente → enviada; edição e primeiro comentário tardio são janelas derivadas, não novos status persistidos. |

Confira os valores exatos nos CHECKs e parsers por domínio; transições não são livre atualização de string. Participação finalizada automaticamente não é saída voluntária nem prova de presença física até aquele instante.

O horário PostgreSQL é a referência dos comandos. `starts_at < official_ends_at <= operational_deadline_at <= official_ends_at + 1h`. Fechamento controlado pode estabelecer deadline administrativo anterior; imediato utiliza instante de solicitação. O prazo efetivo considera regras de closure, não apenas relógio do cliente. O scheduler regulariza no bootstrap e periodicamente (30s padrão; 1s a 1h configurável), sem sobrepor trabalho; em test só habilita explicitamente. Leituras podem projetar fechamento lógico sem depender de regularização física imediata.

Perda de capacidade/readiness após abertura não é, por si, autorização para encerrar artificialmente o evento. Desligar fila externa e fechar evento são comandos distintos, com efeitos e confirmação próprios. Não confundir término oficial, margem operacional e janelas de avaliação.

## Transações, locks e concorrência

Os serviços usam transações e locks explícitos, com revalidação de sessão/objeto após espera. A ordem concreta varia por operação e está nos serviços; não há promessa de uma ordem universal para todo o sistema. Configuração Admin bloqueia evento, experiência/estação e identidade/concessão/sessão; transações de login/refresh ordenam usuário, sessão e refresh. Uma decisão de autorização anterior à espera não é suficiente para a escrita final.

Admissão/entrada e remoção estrutural compartilham o lock da linha do evento. A R2.13 foi coberta em ambas as ordens de aquisição no ensaio físico informado; isso não prova ausência de deadlock para qualquer operação. FIFO não pode pular o primeiro elegível para ganhar vazão. Unicidades/FKs são segunda barreira, não substitutos da validação. Auditoria, resultado idempotente e alteração de negócio ficam atômicos nas operações respectivas.

A nova regra central `stationCanBeRemoved` exige: evento scheduled/open; nenhum sinal de fechamento administrativo; instante anterior a `LEAST(official_ends_at, operational_deadline_at)`; nenhuma participação do evento com `arena_entered_at IS NOT NULL`; nenhum atendimento histórico da estação/experiência. A regra não usa mais `starts_at` nem a mera existência de inscrição como bloqueio. Após primeira entrada, terminar/cancelar a participação não libera remoção. A projeção `canRemove` reutiliza o predicado; o POST revalida sob lock. A lixeira visível/desabilitada não contorna essa decisão.

## Idempotência e recuperação

Comandos protegidos recebem `Idempotency-Key`, vinculada a ator, operação e fingerprint normalizado. Reenvio do mesmo comando permite replay sob autorização atual; corpo diferente ou operação em andamento retorna conflito. TTLs Admin, Staff, fila Participante e avaliação são distintos e explícitos. Vencimento não demonstra expurgo seguro nem autorização para nova escrita.

No frontend, uma intenção de resultado desconhecido mantém corpo e chave. Polling, remount, troca de foco e passagem de tempo não provam falha do POST. Operações antigas de criação livre não podem ser convertidas por nome em `templateId`; consulta de resultado/replay e orientação de nova seleção respeitam a origem da intenção.

R2.19 salva somente nome/ícone/localização alterados em **um PATCH transacional**, preservando intenção em caso incerto e consultando estado persistido antes de repetir. Esse PATCH não aceita `expectedUpdatedAt`; não alegar comparação otimista de versão. Após participação registrada, `update_event` bloqueia todos esses campos, inclusive ícone/localização; o app consulta contagem no BI e falha fechado, mas a consulta pontual não substitui a guarda transacional. Horários têm endpoint/versão próprios, preservando precisão.

A migration 0007 preparou origem/retenção/epochs Staff; isso não implica que toda a prova de origem foi ativada. Recibo histórico não substitui estado corrente. Não há garantia de exclusão mútua entre aparelhos pela persistência SecureStore. Preservar limites do [desenho Staff](../staff/STAFF_IDEMPOTENCY_ORIGIN_RETENTION_DESIGN.md).

## Contratos de integração importantes

| Operação | Entrada/saída principal e invariantes |
| --- | --- |
| Cadastro/login | `{name,email,password}` / senha real; admin exige desafio/fator; refresh e logout são contratos próprios. |
| Lookup/ingresso | `POST /events/lookup {accessCode}`; `POST /participations {eventId}` idempotente, retorno com `participationId`. Não existe o GET genérico de evento Participante proposto nas versões antigas. |
| Criar evento | Nome até 180, código normalizado, fuso IANA, instantes explícitos, fila externa, `iconKey` opcional/null, `location` opcional/null até 240; branco normalizado para null. Horários e ícone rejeitados se inválidos. |
| Alterar evento | Apenas `name?`, `iconKey?`, `location?`, `reason?`; ao menos um campo; schema estrito. Não altera código, horário ou closure. |
| Experiência nova | `{templateId,reason?}`; modelo existente/ativo; nome copiado do catálogo, vínculo preservado. Criação livre rejeitada. Unicidade modelo/evento. |
| Estações | Criar/renomear por `label` até 120, remoção por POST `/remove` com idempotência e elegibilidade. Labels duplicadas são rejeitadas no escopo existente. |
| Catálogo | Nome, descrição/categoria/ícone conforme DTO, versão esperada nos comandos correspondentes, até 100 estações padrão. Arquivamento não destrói experiências legadas/vinculadas. |
| Histórico Admin | Somente eventos efetivamente encerrados, filtros e cursor; comentários com ordenação/cursor ligados ao evento. Não completar página com outro evento. |
| BI individual | `overview`, `ranking`, `ratings`, `durationA/B`, `audience`, evento e instante de observação. Sem população, média null. |
| BI Geral | Períodos 30/90/12m/all/custom; custom exige datas válidas; comparison 2–3 IDs distintos; teto técnico 250 eventos/2000 ranking, recusas recuperáveis. |
| Exportar BI | `{report,format:'pdf'|'csv'}`; agrega os mesmos filtros; compartilhamento manual no app. Não há Drive/XLSX. |
| Avaliação | Nota 1–5 e comentário opcional; POST idempotente e PATCH elegível. Primeiro envio até 720h após finalização; edição completa até 168h após envio; primeiro comentário tardio até 720h após envio nas condições do policy. |
| Público | Categorias e denominadores de snapshots compatíveis; perfil completo agregado sem ficha nominal arbitrária. |

Todos os detalhes de campos, flags, cursores, precisão e limites são determinados pelos DTOs linkados no inventário API. Schemas `.strict()` rejeitam campos extras. Controllers mapeiam falhas de validação/autenticação/autorização/não encontrado/conflito/indisponibilidade para Problem Details com `type`, `title`, `status`, `detail`, `code` e extensões quando aplicáveis. Exemplos: `VALIDATION_ERROR`, `EVENT_CONFIGURATION_LOCKED`, `EVENT_START_CHANGE_LOCKED`, conflitos de idempotência. Não tratar HTTP 500 ou desconexão como confirmação de falha da transação; não exibir detalhes internos/credenciais.

## BI: populações e agregação

| Campo | Significado no código vigente |
| --- | --- |
| `overview.participations` | Total de linhas de participação do evento, incluindo sem entrada. |
| `uniqueParticipants` | `count(DISTINCT user_id)` nas participações do evento. Duas participações da mesma pessoa contam uma. |
| `arenaEntries` | Participações com `arena_entered_at IS NOT NULL`; reentradas do mesmo usuário podem contar várias vezes. |
| `uniquePeople` consolidado | Usuários distintos com entrada no conjunto filtrado; não somar únicos de cada evento. |
| `completed`, ranking | Ocorrências de atendimento concluídas, não participantes cadastrados. Agregações prévias evitam multiplicação por joins. |
| `durationA` | Por participação com entrada e conclusão: `max(service_sessions.resolved_at) - arena_entered_at`, só `completed`, fim não anterior à entrada; média e população dessas participações. Não exige saída voluntária. |
| `durationB` | `finished_at - arena_entered_at` para participação `finished`, motivo `voluntary`, intervalo não negativo. |
| `ratings` | Nota corrente por avaliação; edição não cria nova avaliação no denominador. |

A/B têm populações independentes. Consolidado calcula média sobre as participações elegíveis do conjunto, não média simples das médias dos eventos. Histórico usa a legenda humana de A sem nomenclatura técnica no cartão. Evolução usa entradas e únicos por evento, não população elegível da duração. Dados ausentes continuam indisponíveis; zero é observação válida. Fontes: [admin-bi.ts](../../backend/src/events/admin-bi.ts), [admin-general-bi.query.ts](../../backend/src/events/admin-general-bi.query.ts), [admin-audience.ts](../../backend/src/events/admin-audience.ts).

Snapshots são por participação. Público consolidado deduplica pessoa pela primeira entrada efetiva no conjunto; não reconstrói snapshot ausente com perfil atual. Versões incompatíveis são comunicadas. Agregados de idade, jogos/interesse e comentários exigem análise de privacidade; não há prova de anonimato universal por retirar nome/e-mail.

## Operação, migrations e ambientes

Drizzle Kit usa SQL versionado, journal e snapshots; `db:migrate` prefere `DATABASE_DIRECT_URL` e pode carregar dotenv. Conferir destino e autenticar histórico físico antes de qualquer execução manual autorizada. Nunca alterar hash do banco ou normalizar LF/CRLF silenciosamente: hash físico é dos bytes. A 0010 em CRLF de um banco local precisou cópia isolada histórica compatível; não modificar migration histórica para contornar guarda.

0013 adicionou ícone/localização; 0014 adicionou estações padrão. **R2.13 não exige migration**: usa `arena_entered_at` já existente. Os 21 ajustes R2 não criam migration adicional. Não aplicar scripts históricos nem limpar fixtures por nome parcial. Bancos locais dedicados e suas guardas têm papéis/journals diferentes, inclusive prefixos históricos intencionais; não compartilhar uma URL genérica entre campanhas.

Render/Neon e baseline publicada constam no [Panorama](../geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md), com proveniência do operador. Não há `render.yaml` ou `eas.json` versionado demonstrando configuração completa nesses serviços. O npm `start:prod` é nome de script, não uma certificação de prontidão. TLS deve validar certificado no destino remoto; leitura desta documentação não autoriza banco, migration ou deploy.

## Privacidade, limites e história

Não expor credenciais, dados pessoais de filas ou tokens em logs/exports. Configuração pública Expo contém somente valores publicáveis. Sessões/papéis/snapshots/avaliações e auditoria contêm dados pessoais, exigindo bases, retenção, direitos dos titulares e proteção de menores. Não se afirma LGPD integral, ausência de vulnerabilidades, garantia de carga, recuperação de desastre ou auditoria de segurança completa.

Os resultados reais e suas limitações estão na [QA consolidada](../qa/QA_ARENAGO.md). Limites conhecidos: PATCH metadata sem versão otimista; comprovação remota autenticada pós-publicação ausente; origem/retenção Staff não integral; parte dos relatórios físicos históricos tem aprovação limitada ou incompleta. Essas condições não são resolvidas por testes simulados nem pelo novo texto.

A [arquitetura anterior](../historico/ARQUITETURA_ANTES_CONSOLIDACAO_2026_12_10.md) preserva o desenho-alvo de 23 tabelas, contratos v0.1–v0.5, decisões históricas e evolução. Foi substituída como referência operacional por este documento e pelos dois inventários atuais; propostas históricas não implementadas continuam identificadas como tais.
