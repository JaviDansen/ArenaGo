# ArenaGO — arquitetura da plataforma

Referência de revisão em 10/12/2026, develop, base f063722. A auditoria anterior confirmou estaticamente 97 rotas, 28 tabelas de aplicação e 14 migrations. Este documento amplia a arquitetura do backend para toda a plataforma. A revisão preserva as fontes técnicas e não executa API, banco, testes ou build.

## Arquitetura geral

O aplicativo React Native/Expo compartilha uma API NestJS entre Participante, Staff e Admin. O backend é um monólito modular com PostgreSQL e Drizzle. A topologia remota informada para desenvolvimento e homologação é Expo → API Render → PostgreSQL Neon.

```mermaid
flowchart LR
  App["Aplicativo React Native / Expo"]
  API["API NestJS no Render<br/>ArenaGO-Develop · /api/v1"]
  DB[("PostgreSQL no Neon")]
  GH["GitHub<br/>develop → main após revisão"]
  Mail["Transporte de e-mail configurável"]
  Push["Transporte push opcional"]
  App -->|HTTPS| API
  API -->|SQL e transações| DB
  API --> Mail
  API --> Push
  Push -. sinal de chamada .-> App
  GH -. código versionado .-> App
  GH -. código versionado .-> API
```

O cliente captura intenções e apresenta estado. O servidor verifica identidade, permissão, tempo e elegibilidade. O banco preserva transações e integridade. E-mail e push têm entrega externa própria, que não desfaz a operação de negócio já confirmada.

### Stack verificada

| Camada | Versões declaradas nos manifests | Fonte |
| --- | --- | --- |
| Runtime e linguagem backend | Node `>=24.15.0`, TypeScript `6.0.3` | [backend/package.json](../../backend/package.json) |
| API | NestJS `12.1.3`, CLI `12.0.8`, Express via platform-express | [backend/package.json](../../backend/package.json) |
| Persistência | `pg ^8.23.1`, Drizzle ORM `^0.45.4`, Kit `^0.31.11` | [backend/package.json](../../backend/package.json) |
| Aplicativo | Expo `~58.0.23`, React Native `0.88.1`, React/DOM `19.3.0` | [app/package.json](../../app/package.json) |
| Navegação | Native `^7.4.1`, native-stack/bottom-tabs `^7.19.2` | [app/package.json](../../app/package.json) |
| Recursos nativos | DateTimePicker `9.2.1`, SecureStore `~58.0.2`, Camera `~58.0.14`, Crypto `~58.0.7`, Notifications `~58.1.8`, FileSystem `~58.0.13`, Sharing `~58.0.22` | [app/package.json](../../app/package.json) |
| Testes | Node runner, tsx e Supertest no backend, Babel/React renderer no frontend e QA independente | [QA](../qa/QA_ARENAGO.md) |

Essas são versões declaradas e inspecionadas estaticamente. PostgreSQL 18.6 aparece nas evidências locais anteriores. A versão atual dos serviços remotos não foi consultada nesta revisão.

## Frontend

### Organização e componentes

| Diretório ou arquivo | Responsabilidade |
| --- | --- |
| `app/App.js`, `app/index.js` | Composição dos provedores, restauração e árvore inicial. |
| `app/navigation/` | Navegação e abas, incluindo `MainTabs.js` do Participante. |
| `app/screens/auth/` | Autenticação, segundo fator e gate de sessão. |
| `app/context/` | AuthContext, ParticipationContext e critérios compartilhados. |
| `app/screens/home/`, `profile/`, `participation/`, `arena/`, `event-entry/` | Fluxos do Participante. |
| `app/screens/staff/` | Contexto de evento, painel, entrada e estações. |
| `app/screens/admin/` | Home, criação, estrutura/operação, catálogo, permissões, Histórico/BI e hooks administrativos. |
| `app/services/` | HTTP, parsing, stores, intenções, armazenamento, push e exportação. |
| `app/components/`, `app/theme/` | Componentes reutilizáveis, ícones, tokens, estrelas e estados. |
| `app/tests/`, `qa/regression/` | Regressões do app e infraestrutura de validação independente. |

Hooks administrativos ficam junto do domínio em `screens/admin/`. Os arquivos `useAdminEventPanel`, `useAdminBi`, `useAdminHistory` e `useGeneralBiRead` coordenam leituras. Serviços `adminEventsService`, `adminExperienceCatalogService`, `adminHistoryService`, `adminBiService`, `adminGeneralBiService` e `adminPermissionsService` validam projeções reais. Os stores Staff e ParticipationContext tratam os domínios operacionais correspondentes.

Apesar do nome histórico, `AdminDemoNavigator.js` registra as telas administrativas reais. Diretórios demonstrativos preservados não determinam o destino da sessão autenticada. Fontes em [App.js](../../app/App.js), [navegação Admin](../../app/screens/admin/AdminDemoNavigator.js) e [ParticipationContext](../../app/context/ParticipationContext.js).

### Navegação, sessão e isolamento por identidade

O [AuthSessionGate](../../app/screens/auth/AuthSessionGate.js) aplica precedência `admin > staff > participante`. O destino pode ser AdminArea, StaffPending/StaffEventsNavigator, questionário ou MainTabs. A precedência decide apresentação, enquanto autorização depende da API. Troca de conta ou sessão altera a chave da navegação e invalida callbacks incompatíveis.

O [AuthContext](../../app/context/AuthContext.js) confirma `/auth/me` após login, refresh e restauração. Falha bloqueia a área correspondente e oferece recuperação. O access token permanece em memória. O refresh opaco usa SecureStore em Android/iOS e memória no web. Senha e access token não passam pelo adaptador de refresh. Não há persistência de tokens em localStorage/AsyncStorage nesse fluxo. Fonte em [tokenStorage.js](../../app/services/tokenStorage.js).

A renovação tem uma execução por vez. Quando o consumo do refresh é incerto, a repetição automática é bloqueada pela política de rotação. Pode ser necessário novo login. Logout limpa o estado local e tenta revogar a sessão remota. Uma resposta perdida não comprova revogação. A perda de sessão preserva a participação e sua posição persistidas.

### Comunicação HTTP e falhas

O [apiConfig.js](../../app/config/apiConfig.js) resolve a base pública e acrescenta `/api/v1` sem duplicação. A preferência é `EXPO_PUBLIC_API_BASE_URL`, com compatibilidade para `EXPO_PUBLIC_API_URL` e override explícito. Sem configuração, usa `http://127.0.0.1:3000`. A API remota precisa ser configurada pelo ambiente público do Expo. Produção exige HTTPS, com exceções locais previstas pelo cliente.

O [httpClient.js](../../app/services/httpClient.js) centraliza as requisições. Serviços de domínio validam respostas e traduzem estados. Falhas de rede, timeout, armazenamento e respostas Problem Details têm consequências próprias. Campos opcionais são aceitos nas respostas antigas apenas onde o parser prevê essa compatibilidade. Escritas mantêm schemas estritos.

Rascunho local não é gravação no servidor. Estados confirmados e formulários em edição têm ciclos próprios. Reads tardios são invalidados por identidade, evento, seção e foco conforme o flow. A leitura anterior de uma permissão ou contagem não substitui a guarda do comando no servidor.

### Polling, foco e pull-to-refresh

Staff usa leituras operacionais de 5s e de eventos/fase de 60s nos stores correspondentes, com foco/foreground, deduplicação e proteção contra respostas antigas. Os hooks administrativos têm políticas por domínio. O BI individual compartilha leitura entre atualização automática, foco e gesto.

O pull-to-refresh reutiliza a mesma consulta e recusa gesto sem contexto válido ou durante POST crítico. No Staff, [StaffLiveScreen](../../app/screens/staff/components/StaffLiveScreen.js) mantém RefreshControl estruturalmente presente desde a primeira renderização. [StaffRefreshContext](../../app/screens/staff/components/StaffRefreshContext.js) coordena registro e limpeza. A hierarquia estável evita remontar painel e store quando a disponibilidade muda. A disponibilidade limita a ação sem remover o controle da hierarquia. A investigação Android, prova antes/depois e seus limites pertencem ao relatório [REFINAMENTO-02](../refinamentos/REFINAMENTO_02_IMPLEMENTACAO.md).

### Intenções persistidas e respostas incertas

Flows e storages conservam corpo, chave e contexto de operações cujo resultado ainda não é conhecido. Timeout e remount não provam falha da transação. O cliente consulta o estado persistido ou o resultado anterior antes de repetir um comando, sem gerar nova chave arbitrária.

Intenções antigas de criação livre de experiência não são convertidas pelo nome em `templateId`. O fluxo consulta a operação anterior quando aplicável, reconhece resultado já efetivado e orienta nova seleção quando necessário. Preserva a intenção de resultado desconhecido. O [desenho de intenções Staff](../staff/STAFF_IDEMPOTENCY_ORIGIN_RETENTION_DESIGN.md) registra os limites de origem, retenção e coordenação entre aparelhos.

A edição unificada de informações do evento envia só campos modificados em um PATCH, mantém a intenção no resultado incerto e consulta antes do reenvio. O frontend bloqueia os três campos após participação registrada ou quando a consulta de elegibilidade falha. O servidor revalida a decisão sob transação.

### Notificações e recursos nativos

Câmera lê QR Code para a consulta autenticada. SecureStore protege o refresh no dispositivo. Vibração e avisos informam uma chamada, seguida de consulta do estado oficial. FileSystem/Sharing apoiam exportação manual de dados agregados.

O [pushSessionBinding](../../app/services/pushSessionBinding.js) integra permissão e instalação ao contexto da sessão. A infraestrutura usa opt-in, configuração pública de habilitação/projeto e transporte no servidor, com provider `none` por padrão. A publicação de chamada ocorre após commit. A falha de entrega não reverte atendimento. Configuração de build, credenciais e distribuição têm evidência operacional própria.

### Design system e identidade visual

Tokens gerais ficam em `app/theme/`. `CatalogIcon` e `catalogIcons` preservam emojis coloridos e fallback. Os consumidores Admin definem cor clara para os ícones monocromáticos. `AdminButton`, `AdminLiveScreen`, seções, fields e cartões compartilham apresentação, estados e acessibilidade.

O Admin real utiliza [AdminAccentTheme](../../app/screens/admin/components/AdminAccentTheme.js) e [AdminBrandUI](../../app/screens/admin/components/AdminBrandUI.js), apoiados em [AdminLiveUI.liveColors](../../app/screens/admin/components/AdminLiveUI.js) e [adminTheme](../../app/screens/admin/components/adminTheme.js). Os tokens efetivos compartilhados com a renderização Staff incluem accent `#b960f5`, border `#c476ed`, background `#090412`, surface `#151020`, muted `#c7b9d9` e iconFill `#38204f`. Os tokens demo antigos têm consumidores próprios. A segunda série de evolução usa `#9CAAF5`, com x e escala comuns à primeira.

Botões Copiar código e QR Code usam wrappers equivalentes e rótulo acessível Visualizar QR Code. Atalhos de estação têm toque mínimo de 44 pontos, lixeira desabilitada e orientação quando inelegível. Safe area, rolagem, quebra de texto, roles e labels de acessibilidade integram os componentes. Propriedades de harness em 320 pontos e fonte ampliada não medem todos os layouts nativos. Homologações e campanhas estão em [QA](../qa/QA_ARENAGO.md).

## Backend

### Mapa e fronteiras

O [AppModule](../../backend/src/app.module.ts) integra Database, Auth, Events, Participations, AdminEvents, Games, Profile, AdminRoleManagement e PushNotifications. O [bootstrap](../../backend/src/main.ts) configura `/api/v1`, proxy confiável, shutdown e bind. NestJS/Express recebe HTTP; controllers validam entrada, guards resolvem sessão; serviços autorizam e coordenam transações; PostgreSQL decide tempo, elegibilidade e integridade. O app representa esses estados e preserva intenções, sem decidir autorização.

| Domínio | Responsabilidades e fontes |
| --- | --- |
| Auth | Cadastro/login, sessão, refresh, TOTP, verificação de e-mail, recuperação de senha; `backend/src/auth/` |
| AdminRoleManagement | Consulta/lookup/concessão/revogação e invariantes de admins; módulo próprio e enrollment no Auth |
| Profile/Games | Perfil/questionário, estatísticas pessoais, jogos e versões; `profile/`, `games/` |
| Participations | Lookup, admissão, cancelamento/finalização e entrada externa Staff; `participations/` |
| Events | Filas, estações, atendimento, operações Staff e encerramento temporal; `events/events.module.ts` |
| AdminEvents | Configuração, catálogo, horários, fila externa, fechamento, Histórico/BI/público e exportação; `events/admin-events.module.ts` |
| Evaluations | Leitura/elegibilidade, envio/edição e histórico; controllers de leitura e escrita registrados por EventsModule |
| Database | Injeção do pool/Drizzle e schema; não é serviço de limpeza nem repositório por usuário |
| PushNotifications/Staff notifications | Instalações, publicação após commit e transporte melhor esforço; indisponibilidade não desfaz atendimento |

O monólito mantém transações no mesmo PostgreSQL. Não é implementado banco analítico separado nem coordenação distribuída por Redis. A inicialização pode inserir catálogo/versão via OnModuleInit e iniciar regularização; iniciar o serviço não é inspeção somente leitura.

### Autenticação e autorização

Cadastro público recebe nome/e-mail/senha, cria participante e sessão conforme validação. Senha usa Argon2id, política local de senhas comuns e limitadores de cadastro/login. O access JWT vale por até 15 minutos, limitado pela expiração absoluta da sessão; refresh é opaco, persistido por hash e rotacionado. Sessão tem limite absoluto de 30 dias, sem extensão no refresh; novo login substitui a anterior. Reuso de refresh consumido revoga sessão. O cliente não pode repetir automaticamente um refresh cujo consumo é desconhecido.

`RequireSessionAuth`/SessionAuthGuard resolvem usuário e sessão atuais. Papel enviado pelo cliente, UUID de rota e precedência de navegação não autorizam. Serviços revalidam atividade, revogação, concessão e fator, inclusive sob locks nos comandos críticos. Admin global precisa 2FA; Staff precisa concessão no evento. A precedência de tela é admin > staff > participante, não uma hierarquia que dispense guardas.

Admin recebe desafio temporário no login (5 minutos), sem acesso administrativo até TOTP/código de recuperação válido. Tokens temporários têm finalidade distinta de access. Há credenciais TOTP protegidas, prevenção de reuso, códigos de recuperação de uso único e auditoria. O primeiro bootstrap é CLI restrito; convites posteriores usam `totp-invitation` e `/auth/2fa/enrollment/setup|confirm`, introduzidos na 0010. A ausência histórica do onboarding de outros Admins foi superada; recuperação/reset geral e contingência continuam sem fluxo integral comprovado.

A concessão exige elegibilidade; revogação protege o último Admin apto conforme a regra do serviço. Isso não garante dois Admins operacionais, que são diretriz anterior de operação. Convite/ativação não permitem inscrição administrativa pública. Não registrar segredos TOTP, códigos, tokens ou URLs autenticadas.

Recuperação de senha (`forgot-password`, `reset-password`) usa token de uso único, validade 30 minutos, respostas públicas não enumeradoras, cooldown/limites e revogação de sessões na conclusão. Verificação de e-mail tem fluxo e token separados. Disponibilidade e destinatário do transporte não são garantidos pelo retorno público uniforme. Fonte: controladores e serviços Auth, [PARTICIPANTE-03](../participante/PARTICIPANTE_03_IMPLEMENTACAO.md).

O proxy usa allowlist explícita `ARENAGO_TRUSTED_PROXY_CIDRS`, desativada por padrão, recusando faixas universais. Os rate limits são locais ao processo. A topologia e cabeçalhos efetivos de Render não foram reatestados; não declarar proteção distribuída ou correta atribuição universal de IP.

### Estados e transições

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

### Transações, locks e concorrência

Os serviços usam transações e locks explícitos, com revalidação de sessão/objeto após espera. A ordem concreta varia por operação e está nos serviços; não há promessa de uma ordem universal para todo o sistema. Configuração Admin bloqueia evento, experiência/estação e identidade/concessão/sessão; transações de login/refresh ordenam usuário, sessão e refresh. Uma decisão de autorização anterior à espera não é suficiente para a escrita final.

Admissão/entrada e remoção estrutural compartilham o lock da linha do evento. A R2.13 foi coberta em ambas as ordens de aquisição no ensaio físico informado; isso não prova ausência de deadlock para qualquer operação. FIFO não pode pular o primeiro elegível para ganhar vazão. Unicidades/FKs são segunda barreira, não substitutos da validação. Auditoria, resultado idempotente e alteração de negócio ficam atômicos nas operações respectivas.

A nova regra central `stationCanBeRemoved` exige: evento scheduled/open; nenhum sinal de fechamento administrativo; instante anterior a `LEAST(official_ends_at, operational_deadline_at)`; nenhuma participação do evento com `arena_entered_at IS NOT NULL`; nenhum atendimento histórico da estação/experiência. A regra não usa mais `starts_at` nem a mera existência de inscrição como bloqueio. Após primeira entrada, terminar/cancelar a participação não libera remoção. A projeção `canRemove` reutiliza o predicado; o POST revalida sob lock. A lixeira visível/desabilitada não contorna essa decisão.

### Idempotência e recuperação

Comandos protegidos recebem `Idempotency-Key`, vinculada a ator, operação e fingerprint normalizado. Reenvio do mesmo comando permite replay sob autorização atual; corpo diferente ou operação em andamento retorna conflito. TTLs Admin, Staff, fila Participante e avaliação são distintos e explícitos. Vencimento não demonstra expurgo seguro nem autorização para nova escrita.

No frontend, uma intenção de resultado desconhecido mantém corpo e chave. Polling, remount, troca de foco e passagem de tempo não provam falha do POST. Operações antigas de criação livre não podem ser convertidas por nome em `templateId`; consulta de resultado/replay e orientação de nova seleção respeitam a origem da intenção.

R2.19 salva somente nome/ícone/localização alterados em **um PATCH transacional**, preservando intenção em caso incerto e consultando estado persistido antes de repetir. Esse PATCH não aceita `expectedUpdatedAt`; não alegar comparação otimista de versão. Após participação registrada, `update_event` bloqueia todos esses campos, inclusive ícone/localização; o app consulta contagem no BI e falha fechado, mas a consulta pontual não substitui a guarda transacional. Horários têm endpoint/versão próprios, preservando precisão.

A migration 0007 preparou origem/retenção/epochs Staff; isso não implica que toda a prova de origem foi ativada. Recibo histórico não substitui estado corrente. Não há garantia de exclusão mútua entre aparelhos pela persistência SecureStore. Preservar limites do [desenho Staff](../staff/STAFF_IDEMPOTENCY_ORIGIN_RETENTION_DESIGN.md).

### Contratos de integração importantes

| Operação | Entrada/saída principal e invariantes |
| --- | --- |
| Cadastro/login | Cadastro recebe `{name,email,password}` e login recebe `{email,password}`. Admin conclui senha seguida de TOTP ou código de recuperação pelo desafio temporário. Refresh e logout são contratos próprios. |
| Lookup/ingresso | `POST /events/lookup {accessCode}`; `POST /participations {eventId}` idempotente, retorno com `participationId`. Não existe o GET genérico de evento Participante proposto nas versões antigas. |
| Criar evento | Nome até 180, código normalizado, fuso IANA, instantes explícitos, fila externa, `iconKey` opcional/null, `location` opcional/null até 240; branco normalizado para null. Horários e ícone rejeitados se inválidos. |
| Alterar evento | Apenas `name?`, `iconKey?`, `location?`, `reason?`; ao menos um campo; schema estrito. Não altera código, horário ou closure. |
| Experiência nova | `{templateId,reason?}`; modelo existente/ativo; nome copiado do catálogo, vínculo preservado. Criação livre rejeitada. Unicidade modelo/evento. |
| Estações | Criar/renomear por `label` até 120, remoção por POST `/remove` com idempotência e elegibilidade. Labels duplicadas são rejeitadas no escopo existente. |
| Catálogo | Criação recebe name, iconKey, description? e defaultStations?. Edição recebe somente os quatro campos opcionais, com ao menos um informado. Arquivar/reativar recebe reason obrigatório. DTOs estritos, sem categoria nem expectedUpdatedAt. updatedAt é projeção de leitura. Transação, lock e idempotência protegem as escritas, sem comparação otimista de versão. Até 100 estações padrão. Arquivamento preserva os vínculos existentes. |
| Histórico Admin | Somente eventos efetivamente encerrados, filtros e cursor; comentários com ordenação/cursor ligados ao evento. Não completar página com outro evento. |
| BI individual | `overview`, `ranking`, `ratings`, `durationA/B`, `audience`, evento e instante de observação. Sem população, média null. |
| BI Geral | Períodos 30/90/12m/all/custom; custom exige datas válidas; comparison 2–3 IDs distintos; teto técnico 250 eventos/2000 ranking, recusas recuperáveis. |
| Exportar BI | `{report,format:'pdf'|'csv'}`; agrega os mesmos filtros; compartilhamento manual no app. Não há Drive/XLSX. |
| Avaliação | Nota 1–5 e comentário opcional; POST idempotente e PATCH elegível. Primeiro envio até 720h após finalização; edição completa até 168h após envio; primeiro comentário tardio até 720h após envio nas condições do policy. |
| Público | Categorias e denominadores de snapshots compatíveis; perfil completo agregado sem ficha nominal arbitrária. |

Todos os detalhes de campos, flags, cursores, precisão e limites são determinados pelos DTOs linkados no inventário API. Schemas `.strict()` rejeitam campos extras. Controllers mapeiam falhas de validação/autenticação/autorização/não encontrado/conflito/indisponibilidade para Problem Details com `type`, `title`, `status`, `detail`, `code` e extensões quando aplicáveis. Exemplos: `VALIDATION_ERROR`, `EVENT_CONFIGURATION_LOCKED`, `EVENT_START_CHANGE_LOCKED`, conflitos de idempotência. Não tratar HTTP 500 ou desconexão como confirmação de falha da transação; não exibir detalhes internos/credenciais.

### BI populações e agregação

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

## Persistência

### Modelo relacional e integridade

Identidade é compartilhada: `users` tem perfil e papéis, sessões e credenciais. Um evento possui experiências, cada experiência estações e filas; um modelo de catálogo pode gerar experiências em vários eventos. `experience_template_id` é nullable para legados. `default_stations` é lista JSONB do modelo, não vínculo vivo entre linhas de estação e catálogo.

Cada participação pertence a um usuário/evento, com inscrição, entrada efetiva e finalização separadas. Filas/atendimentos referenciam participação, experiência e estação, com FKs compostas para isolamento. Avaliação e snapshot são por participação. `external_entry_calls` preserva chamadas de ingresso; não é a mesma ocorrência de `service_sessions`. `idempotency_operations` preserva a decisão de um comando e sua referência/resultado; `audit_logs` preserva rastreabilidade distinta de replay.

Há UNIQUEs parciais para participação corrente, fila corrente, chamada pendente e relações elegíveis; índices e checks protegem estados e tempo. `bigint` de ordem é projetado como string quando necessário para evitar perda de precisão JavaScript. Datas precisas em DTOs podem preservar microssegundos; não reformatar versões esperadas com precisão inferior. O dicionário detalha defaults e nulabilidade por coluna.

### Referências completas de contrato e persistência

- [Inventário HTTP e DTOs](API_ARENAGO.md): todas as rotas, handlers, guardas declaradas, parâmetros e ligações aos schemas/serviços.
- [Dicionário PostgreSQL](DICIONARIO_POSTGRESQL_ARENAGO.md): todos os campos, tipos, nulabilidade/defaults, PK/FK/UNIQUE/CHECK/índices de cada tabela; objetos SQL adicionais e histórico integral das migrations.
- [README backend](../../backend/README.md): configuração e comandos existentes.
- [Panorama](../geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md) e [Planejamento](../geral/PLANEJAMENTO_ARENAGO.md) apresentam, respectivamente, capacidades atuais e decisões futuras. Resultados e homologações ficam em QA.

As expressões Drizzle do dicionário são transcrições do código atual. SQL das migrations é fonte adicional de triggers/funções não expressos em Drizzle. O journal local não autentica sozinho o schema de um servidor. O dicionário não inventa constraints por analogia.

### Operação, migrations e ambientes

Drizzle Kit usa SQL versionado, journal e snapshots; `db:migrate` prefere `DATABASE_DIRECT_URL` e pode carregar dotenv. Conferir destino e autenticar histórico físico antes de qualquer execução manual autorizada. Nunca alterar hash do banco ou normalizar LF/CRLF silenciosamente: hash físico é dos bytes. A 0010 em CRLF de um banco local precisou cópia isolada histórica compatível; não modificar migration histórica para contornar guarda.

0013 adicionou ícone/localização; 0014 adicionou estações padrão. **R2.13 não exige migration**: usa `arena_entered_at` já existente. Os 21 ajustes R2 não criam migration adicional. Não aplicar scripts históricos nem limpar fixtures por nome parcial. Bancos locais dedicados e suas guardas têm papéis/journals diferentes, inclusive prefixos históricos intencionais; não compartilhar uma URL genérica entre campanhas.

O [QA](../qa/QA_ARENAGO.md#estado-remoto-e-produção) identifica a proveniência do histórico remoto informado. As configurações dos ambientes e as exigências de TLS estão na seção de Infraestrutura abaixo.

## Infraestrutura

### Ambientes e hospedagem

ArenaGO-Develop é o ambiente remoto informado de desenvolvimento e homologação. A API NestJS usa Render e PostgreSQL usa Neon. O Expo consulta a origem pública `https://arenago-develop.onrender.com` sob `/api/v1`. Estado live, commit implantado e migrations remotas têm proveniência no [QA](../qa/QA_ARENAGO.md#estado-remoto-e-produção).

A existência desse ambiente não conclui produção nem distribuição em lojas. Não há `render.yaml` ou `eas.json` versionado que comprove toda a configuração dos serviços externos. O nome `start:prod` representa um script de execução. A versão do servidor remoto e sua topologia atual exigem conferência autorizada própria.

### Configuração pública e segredos

`EXPO_PUBLIC_API_BASE_URL` é configuração publicável. Banco, JWT, chaves TOTP e credenciais de transporte pertencem ao backend e não são incluídos no Expo. Exemplos de ambiente são referências parciais. Arquivos privados não são evidência a copiar para documentação.

O runtime Nest resolve `DATABASE_URL`. O CLI de migrations prefere `DATABASE_DIRECT_URL`, com destino lógico conferido. TLS remoto valida o certificado e pode exigir CA própria. O bind local padrão e a configuração de proxy são explícitos. Parâmetros, pré-requisitos e scripts operacionais estão no [README backend](../../backend/README.md).

### Desenvolvimento local e versionamento

O app pode usar a API remota sem NestJS e PostgreSQL locais. A alternativa local serve a desenvolvimento e testes isolados, com banco dedicado, identidade e guardas por campanha. O [README do app](../../app/README.md) explica as origens alcançáveis por emulador e aparelho.

O GitHub mantém o código. `develop` integra mudanças e `main` recebe a sincronização após revisão e aprovação. A auditoria identificou a cópia documental no caminho antigo existente em `main`. A regularização dessa diferença pertence à sincronização posterior do responsável.

Instalação e inicialização são operações distintas. `npm ci` instala dependências e o bootstrap pode executar tarefas de inicialização e scheduler. Testes, migrations, seeds e distribuição exigem as autorizações correspondentes. O conteúdo técnico não autoriza acesso a serviços ou bancos.

### Limitações e decisões arquiteturais

Monólito modular, PostgreSQL, Drizzle/pg e ausência de armazenamento externo de fotografias preservam as decisões já adotadas. A [matriz reconciliada](../consolidacoes/CONSOLIDACAO_DOCUMENTAL_01_IMPLEMENTACAO.md#apêndice--rastreabilidade-histórica-preservada-em-10122026) registra DA-01–DA-03 e decisões posteriores.

Rate limits locais, configuração de proxy, retenção, reset geral TOTP, origem de intenções Staff, ausência de versão otimista em alguns comandos, capacidade/carga e recuperação de desastre têm os limites descritos nas seções correspondentes e em QA. Novas propostas pertencem ao [Planejamento](../geral/PLANEJAMENTO_ARENAGO.md). O [Panorama](../geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md) descreve o alcance funcional presente.
### Privacidade, limites e história

Não expor credenciais, dados pessoais de filas ou tokens em logs/exports. Configuração pública Expo contém somente valores publicáveis. Sessões/papéis/snapshots/avaliações e auditoria contêm dados pessoais, exigindo bases, retenção, direitos dos titulares e proteção de menores. Não se afirma LGPD integral, ausência de vulnerabilidades, garantia de carga, recuperação de desastre ou auditoria de segurança completa.

Os resultados reais e suas limitações estão na [QA consolidada](../qa/QA_ARENAGO.md). Limites conhecidos: PATCH metadata sem versão otimista; comprovação remota autenticada pós-publicação ausente; origem/retenção Staff não integral; parte dos relatórios físicos históricos tem aprovação limitada ou incompleta. Essas condições não são resolvidas por testes simulados nem pelo novo texto.

A [arquitetura anterior](../historico/ARQUITETURA_ANTES_CONSOLIDACAO_2026_12_10.md) preserva o desenho-alvo de 23 tabelas, contratos v0.1–v0.5, decisões históricas e evolução. Foi substituída como referência operacional por este documento e pelos dois inventários atuais; propostas históricas não implementadas continuam identificadas como tais.
