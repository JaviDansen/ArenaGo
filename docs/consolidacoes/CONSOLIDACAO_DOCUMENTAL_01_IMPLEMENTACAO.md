# CONSOLIDAÇÃO-DOCUMENTAL-01 — implementação documental

## Base, escopo e método

Data: 10/12/2026, America/Sao_Paulo. Baseline local confirmada estaticamente: `develop`, HEAD `18bb819751aa473aa37bffea4542cdfc57a14410`, índice vazio e working tree limpo no início. O Git local confirma que o último commit contém frontend, testes frontend e documentação, com backend anterior em `e6fea4662b5f9edc43b300ee83b16fb090c45e61`. Não houve consulta remota. O arquivo `.gitattributes` não foi encontrado no filesystem nem no inventário versionado desta baseline; não foi criado ou incluído.

Foram inventariados 135 documentos versionados, totalizando 3.608.631 bytes de conteúdo original. Todos foram lidos para extração estrutural, título e classificação individual; os principais foram revisados semanticamente a partir de código e evidências pertinentes. Não se declara auditoria linha a linha de todos os relatos históricos. O [índice](../README.md) apresenta os 135 caminhos, finalidade/relevância, atualidade, natureza e sobreposição.

Inspeção estática incluiu módulos/controllers/DTOs/guards/serviços, schema completo, SQL/journal/snapshots, navegação/contextos/hooks/serviços frontend, testes pertinentes, scripts/configurações e exemplos `.env.example`. Nenhum arquivo `.env` real ou segredo foi consultado. Uso de parser TypeScript para extrair declarações é inspeção de texto/AST, sem compilar, typecheck ou executar código da aplicação.

## Documentos atualizados

| Caminho | Atualização |
| --- | --- |
| `README.md` | Entrada atual, funcionalidades por perfil, execução e links, publicação e limites |
| `app/README.md` | Navegação/estado/serviços, recuperação, tokens, perfis reais, Expo e distribuição |
| `backend/README.md` | Scripts reais, configuração por nome, operação, guardas e 14 migrations |
| `docs/geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md` | Reescrito como referência vigente para todo o produto, não somente refinamentos recentes |
| `docs/arquitetura/ARQUITETURA_BACKEND_ARENAGO.md` | Reescrito com arquitetura efetiva, estados corretos, segurança, transações, contratos e BI |
| `docs/refinamentos/REFINAMENTO_01_IMPLEMENTACAO.md` | Cabeçalho de encerramento atual, histórico preservado |
| `docs/refinamentos/REFINAMENTO_02_IMPLEMENTACAO.md` | Encerramento/publicação distinguidos dos bloqueios históricos |
| `docs/refinamentos/REFINAMENTO_03_IMPLEMENTACAO.md` | Estado publicado posterior às etapas locais T07, com ressalvas preservadas |
| `docs/refinamentos/REFINAMENTO_03_R1_IMPLEMENTACAO.md` | Aprovações manuais e histórico da suíte física administrativa, com reexecução final 188/188 comprovada |
| `docs/refinamentos/REFINAMENTO_03_R2_IMPLEMENTACAO.md` | Aceite visual final, publicação, matriz de 21 ajustes e evidências sem sobreposição |
| `qa/regression/README.md` | Contextualização do runner e resultados históricos |
| `qa/regression/EXECUTION.md` | Natureza histórica explícita, sem fabricar reexecução |

## Documentos criados e justificativa

| Caminho | Responsabilidade |
| --- | --- |
| `docs/README.md` | Índice central inexistente na baseline; inventário completo individual |
| `docs/arquitetura/API_ARENAGO.md` | Inventário completo de 97 rotas, decoradores/parâmetros/validações e 19 arquivos DTO |
| `docs/arquitetura/DICIONARIO_POSTGRESQL_ARENAGO.md` | 28 tabelas com todos os campos e definições/constraints/índices, funções/triggers SQL e 14 migrations |
| `docs/geral/PLANEJAMENTO_ARENAGO.md` | Reconciliação do planejamento histórico, D01–D11/C-01–C-15 e decisões abertas; não cria roadmap |
| `docs/qa/QA_ARENAGO.md` | Evidências, versões, grupos/pais TAP, sobreposição e homologação/publicação |
| `docs/historico/PANORAMA_ANTES_CONSOLIDACAO_2026_12_10.md` | Preserva o Panorama anterior e as decisões transcritas; links ajustados à pasta |
| `docs/historico/ARQUITETURA_ANTES_CONSOLIDACAO_2026_12_10.md` | Preserva desenho e contratos históricos; não é referência operacional atual |
| Este relatório | Escopo, decisões editoriais, arquivos e resultado da revisão estática |

A evidência própria é `qa-evidence/CONSOLIDACAO_DOCUMENTAL_01-changes.diff`, sobre HEAD 18bb819. Os cumulativos antigos não foram regenerados nem modificados. O SHA final desta nova evidência é entregue fora do patch para evitar autorreferência.

## Inconsistências resolvidas

Admin não é mais apenas Heliom em memória: configuração/catálogo/permissões/Histórico/BI estão integrados. Recuperação de senha e onboarding TOTP de outros Admins existem. Nove migrations e 23/27 tabelas são contagens históricas; checkout atual tem 14 migrations e 28 tabelas. O nome AdminDemoNavigator ainda registra rotas reais, não constitui prova de simulação. Fotografias foram retiradas do escopo em favor de ícone/localização opcionais.

Estados agora discriminam valores persistidos: participação waiting/active/finished/canceled; fila waiting/called/closed com motivo; atendimento pending/completed/absent/canceled. Fase efetiva e estado armazenado não são intercambiáveis. Os três conceitos estatísticos (participação, entrada persistida e pessoa única) e as populações A/B foram separados.

R2.13 usa entrada persistida para remover estação, com prazo/closure/histórico/locks preservados; não requer migration. update_event unificado bloqueia metadata inteira após participação registrada e não tem expectedUpdatedAt. O planejamento anterior sobre renomeação/criação estrutural não foi generalizado para contornar regras atuais.

A homologação visual final R2 foi informada como aprovada em 10/12/2026, superando a pendência visual dos registros anteriores. Estado live/deploy/migrations remotas são atribuídos ao responsável. Nenhuma aprovação remota foi inventada pela existência do commit local.

## Evidências consolidadas e limites

R2: 66/66 frontend anterior mantido separadamente; último resultado por arquivo 21 + 11 + 19 = 51/51, substituindo 49/50. Backend R2.13 4/4 e PostgreSQL 13/13, exit 0 e preservação, conforme operador/evidências anteriores. Lint/typechecks/build já aprovados nos escopos registrados. A task não executou nem revalidou essas campanhas.

Render informado: ArenaGO-Develop, backend e6fea46, deploy dep-dcdgvufb9u1s73beaa4g live, concluído às 17:48:52 de 10/12/2026 em Brasília; API pública https://arenago-develop.onrender.com. Desenvolvimento com migrations 0001–0014 informado. Último commit frontend 18bb819 não exige migration ou novo deploy backend.

REF01/02/03 preservam falhas, investigações, limites e resultados por versão. Não há total único deduplicado de todas as campanhas; 14 resultados físicos TAP da T07 incluem grupo pai. Na lane administrativa R1, 187/188 é o resultado histórico anterior; a reexecução final foi 188/188, exit 0, `preserved: true`, com TAP e JSON estruturado conferidos diretamente em `%TEMP%\arenago-r13-admin-configuration-retest-49d1b6d6e1f44496bdd096169ac28e8b`. As campanhas não são somadas. Ausência de nova prova remota autenticada pós-publicação permanece. Políticas integrais de retenção/LGPD/menores, recuperação geral TOTP, contingência, distribuição nativa/carga e origem de intenções Staff mantêm limites. Decisões históricas específicas D04/D09/C-10 são explicitadas no planejamento, sem implementação nova.

## Conferência estática de entrega

Links relativos das referências vigentes foram conferidos; fontes de scripts e campos/migrations correspondem aos caminhos existentes. Os comandos npm documentados correspondem aos manifests; invocação direta de tsc é identificada como tal e não como script inexistente. `npm test` backend não inclui o .test.cjs automaticamente, e frontend não possui lint/typecheck/build script: diferenças documentadas.

A evidência própria foi verificada por aplicação direta sobre arquivo Git da baseline em pasta temporária, reconstrução dos documentos (com distinção de LF/CRLF), aplicação reversa e restauração dos originais. UTF-8 estrito e whitespace do conteúdo conferidos; espaços de contexto do unified diff não foram apagados. Relatórios e índices foram reabertos após gravação.

A comparação com o manifesto inicial da task confirmou preservação dos arquivos não documentais versionados, AGENTS.md e patches históricos. Os **597/597 arquivos locais de backend/dist** conservaram nomes e hashes; 594 é contagem de campanhas anteriores, não contagem afirmada do diretório atual. Branch/HEAD e staging vazio preservados. Não houve alteração de produção, testes/fixtures, migrations/schema, configurações, dependências, banco ou estado remoto, nem instalação, servidores, testes, lint, typecheck, build, staging, commit, push ou deploy.

Entrega: 20 documentos (12 existentes atualizados e 8 novos, incluindo este relatório e dois arquivos históricos) e um novo patch de evidência. Pronta para revisão e publicação manual pelo responsável, sem declarar prontidão de produção.
Resultado da conferência final: **596 links locais verificados, zero destinos ausentes** nos 20 documentos entregues, incluindo os dois históricos. Os **124 patches históricos** permaneceram com hashes idênticos. Na reconstrução do patch novo, 13 arquivos coincidiram em bytes e sete diferiram somente por LF/CRLF; todos os 20 coincidiram após normalização de fim de linha. A reversão restaurou os 12 documentos originais byte a byte e removeu os oito novos. As referências de URL com usuário/senha encontradas nos documentos alterados são exemplos sintéticos em loopback, não credenciais operacionais. A confirmação de preservação usa o manifesto inicial desta tarefa, sem ler arquivos .env reais.

## R1 — organização estrutural

Esta seção sucede a consolidação semântica anterior. Foram movidos 128 documentos, mantendo os 143 documentos já existentes ao fim daquela entrega: 131 dentro de docs/ e 12 referências/instruções/evidências fora. Nenhuma duplicação ou remoção de conteúdo foi introduzida. Os oito documentos novos da consolidação anterior foram preservados; não foram criados novos nesta R1. Nomes de arquivos mantidos; somente sua categoria/localização mudou.

```text
docs/
  README.md
  geral/ (4 documentos)
  arquitetura/ (5 documentos)
  participante/ (25 documentos)
  staff/ (43 documentos)
  admin/ (25 documentos)
  seguranca/ (10 documentos)
  infraestrutura/ (2 documentos)
  qa/ (4 documentos)
  refinamentos/ (5 documentos)
  historico/ (3 documentos)
  consolidacoes/ (4 documentos)
```

A categoria funcional prevalece para relatórios de Participante, Staff e Admin, ainda que históricos. Autenticação/e-mail/TOTP/papéis transversais ficam em seguranca; SDK e HTTP inicial em infraestrutura; fixtures/regressões transversais em qa; decisões/arquitetura comuns em arquitetura; consolidações em consolidacoes. Os dois textos substituídos já preservados na rodada anterior continuam em historico junto do planejamento original. Não foram criados subdiretórios adicionais ou índices redundantes.

A documentação de módulos (README raiz/app/backend/qa), AGENTS/app-CLAUDE e evidências Markdown de qa-evidence permanecem fora de docs com a responsabilidade original. Não foi encontrada referência em código/configuração que exigisse manter um arquivo antigo como redirecionamento. Os patches históricos não foram editados e podem continuar citando caminhos antigos como registro da versão de origem.

Links relativos, referências de caminho e destinos de código/SQL/evidências nos Markdown foram recalculados para cada origem/destino. Blocos de código históricos foram preservados; exemplos de comandos e sua sintaxe não foram reinterpretados como links. O inventário de 135 documentos da baseline foi reutilizado e seus caminhos atualizados. Nenhuma revisão semântica das 97 rotas, 28 tabelas ou 14 migrations foi repetida.

A conferência final desta R1 verifica a quantidade total, conteúdo integral após transformação de referências, links locais, aplicação/reconstrução/reversão e UTF-8/whitespace. A evidência continua exclusivamente qa-evidence/CONSOLIDACAO_DOCUMENTAL_01-changes.diff, base 18bb819751aa473aa37bffea4542cdfc57a14410; não foi criado segundo cumulativo. O índice Git real permanece vazio, sem commit, push, deploy, execução de testes ou operações de banco. Resultados numéricos finais da revisão estática são adicionados abaixo após a conferência.

### Resultado final da R1

Conferência: 143 documentos preservados, sendo 131 em docs/; 128 movimentados; nenhuma duplicação ou perda. Foram verificados 1.142 links locais, sem destino ausente. O índice central oferece navegação por perfil e domínio e mantém a classificação individual anterior com caminhos atualizados. Somente índice e relatório receberam texto organizacional novo; os demais conteúdos conservaram integralmente suas informações, com transformação de referências. Uma linha branca redundante no EOF de PARTICIPANTE_VISUAL_01_IMPLEMENTACAO.md foi removida para aprovação do whitespace, sem alteração de texto histórico.

O cumulativo desta task aplica diretamente sobre 18bb819, reconstrói todos os arquivos presentes e confirma a ausência dos caminhos movidos; a reversão restaura os blobs originais e remove os novos caminhos. Na reconstrução, 15 arquivos coincidem byte a byte e 123 diferem apenas por LF/CRLF; todos coincidem após normalização. UTF-8 estrito e whitespace do conteúdo aprovados. O patch usa exclusões/adições nos caminhos movidos, sem exigir alteração do índice para gerar detecção de renames.

Os 124 patches históricos mantiveram seus hashes; somente o cumulativo atual foi regenerado. Arquivos não documentais, AGENTS.md, 597/597 artefatos dist e staging vazio permanecem preservados. Branch develop e HEAD 18bb819751aa473aa37bffea4542cdfc57a14410 confirmados. Nenhum teste, lint, typecheck, build, auditoria de dependências, banco, commit, push ou deploy foi executado. O SHA-256 final é informado na entrega, fora do próprio patch.

## Apêndice — rastreabilidade histórica preservada em 10/12/2026

Este apêndice foi acrescentado na correção AD-07 da AUDITORIA-DOCUMENTAL-01, base f063722. Preserva as formulações do planejamento histórico e a matriz reconciliada antes mantida em PLANEJAMENTO_ARENAGO.md. O estado histórico das campanhas continua ligado às respectivas versões. As anotações de pendência abaixo registram aquela data. As pendências atuais do produto estão no [Planejamento](../geral/PLANEJAMENTO_ARENAGO.md).

### Formulações de origem

Transcrição das 30 decisões D01–D11, C-01–C-15, DA-01–DA-03 e RA-01, incluindo as observações da época. O [documento histórico integral](../historico/DOCUMENTO_ARENAGO_HISTORICO_V0_7_12.md) conserva contexto, revisões e fontes. O conteúdo foi preservado sem reinterpretar as pendências antigas como novas autorizações.

| ID | Formulação histórica | Estado ou pendência na fonte histórica |
| --- | --- | --- |
| **D01** | Uma fila compartilhada por experiência e várias estações. Staff autorizado pelo evento e Admin global alteram disponibilidade. Chamada pendente precisa ser resolvida antes de desativar estação; indisponível não chama, não fecha fila nem altera outras estações. Sem transferência, prioridade especial ou cancelamento técnico específico. Ausência pode ser usada presencialmente para problema técnico e não prova falta real. | Regras transacionais de concorrência e registro no BI. |
| **D02** | Saída voluntária da fila externa cancela a participação e perde posição; sem avaliação. Pode ingressar novamente se permitido, criando participação nova sem posição anterior. Serviços de persistência ainda não implementados. Reentrada no mesmo evento cria nova participação sem apagar histórico. | Nenhuma nova regra de negócio definida. |
| **D03** | No máximo uma participação corrente por conta, incluindo espera externa. Pode finalizar participação ativa sem experiência concluída. Finalizar durante espera interna remove da fila sem ausência e mantém conclusões anteriores. Finalizar após chamada cancela por desistência e não conta como ausência ou conclusão; estação fica livre se disponível. Avaliação exige pelo menos uma conclusão confirmada pelo Staff, também para avaliação posterior. A saída isolada da fila interna é uma operação distinta: C-15 mantém a participação `active`. | Detalhes técnicos de estados e concorrência. |
| **D04** | Staff autorizado por **evento**, opera todas as experiências daquele evento. **Admin global**, com gestão de eventos, permissões e BI consolidado. Uma conta pode acumular perfis. Admin concede/revoga por busca do e-mail **de conta já existente**; Staff vinculado a eventos, Admin global. | Escopo específico de funções de BI/configuração, níveis de exportação, auditoria detalhada e proteções contra perda dos últimos Admins. |
| **D05** | Staff registra manualmente conclusão ou ausência; sem timeout individual automático em operação normal. Estação aguarda resolução da ocorrência antes de nova chamada. Ausência retorna ao fim da fila **somente antes do corte efetivo de novas inscrições** (encerramento oficial ou antecipação administrativa), enquanto novas entradas na fila forem permitidas; após esse horário, mesmo durante operação residual, **não retorna**. Desistência voluntária pode cancelar chamada. D07 cancela automaticamente chamadas pendentes no limite final. | Concorrência e tratamento técnico das operações. |
| **D06** | Desativar fila externa libera todos os `waiting`; novas participações entram `active` enquanto desligada. **Reativar faz somente novas participações aguardarem**; participantes já liberados continuam `active`. | Detalhes transacionais de ativação/desativação concorrentes. |
| **D07** | No horário oficial vigente, bloqueia definitivamente novas participações, reentradas e inscrições em filas. Margem operacional de até 1h para quem já aguardava, sem obrigação de atendimento até o limite; organização pode encerrar antes via D09. No limite, encerra esperas e cancela chamadas pendentes sem ausência/conclusão; não permite chamadas ou confirmações posteriores das ocorrências canceladas. Preserva conclusões anteriores e finaliza automaticamente participações abertas, inclusive as ainda em `waiting`. Brasil na primeira versão; instantes UTC e fuso IANA local. Admin só altera o horário antes de atingir o horário oficial vigente, nunca durante a hora adicional nem para momento igual ou anterior ao atual; não há reabertura. | Concorrência entre fechamento/confirmação e fuso concreto por localidade. |
| **D08** | **Uma avaliação por participação**, nota obrigatória 1–5 e comentário opcional. Primeiro envio até **30 dias após finalização da participação**; após esse prazo a pendência expira. Edição de nota e comentário até **7 dias após primeiro envio**. Entre dias 8–30 após envio, **somente quem ainda não comentou** pode adicionar comentário uma única vez; após 30 dias tudo é definitivo. Edição não reinicia prazo; BI usa a nota mais recente sem duplicar avaliação; nova participação pode gerar nova avaliação. | Tratamento exato de limites de tempo, moderação de texto, políticas excepcionais de correção e implementação de auditoria. |
| **D09** | Modos imediato e controlado permanecem. **Imediato** encerra naquele instante todas as participações abertas e cancela esperas e chamadas pendentes, preservando conclusões anteriores; não obriga navegação à Home, e avaliação aparece no retorno para quem for elegível e ainda tiver pendência. **Controlado** permite até 1h respeitando limite programado anterior. **Ao iniciá-lo, todas as participações ainda aguardando na fila externa são finalizadas automaticamente naquele instante, sem avaliação e com motivo administrativo específico; participantes `active` e atendimentos internos preexistentes seguem até o limite controlado.** Admin pode antecipar o fim. Justificativa obrigatória; auditar modo, motivo, responsável e horário. No limite, encerrar esperas e chamadas conforme D07. Mensagens automáticas padronizadas no app; sem personalização pelo Admin ou push; justificativa não é mostrada automaticamente. | Nenhuma regra de negócio adicional definida. |
| **D10** | BI prioritariamente **agregado e estatístico**, sem identificação nominal de participantes. Preservar por prazo indeterminado **dados efetivamente anônimos** de participações, experiências, avaliações e indicadores; manter dados pessoais de contas ativas somente enquanto houver finalidade legítima. Registrar o **snapshot das respostas do questionário em cada nova participação**: eventos antigos permanecem com respostas da época, novas participações usam respostas atualizadas. Na exclusão da conta durante evento: encerrar participação e esperas/chamados pendentes, preservar **contribuições estatísticas agregadas seguras** das conclusões anteriores quando possível, revogar sessões e eliminar credenciais e registros pessoais conforme política aplicável. **Não reter históricos individuais apenas pela remoção de identificadores**. **Não excluir automaticamente contas inativas** na primeira versão. | Prazos de retenção identificável, bases legais, responsabilidades, definição/validação de anonimização efetiva, política de exclusão e direitos do titular, proteção de pequenos grupos e comentários, permissões e auditoria de exportações. |
| **D11** | Avisos dentro do aplicativo inicialmente; push posteriormente; servidor é fonte oficial da posição/chamada. | Frequência e mecanismo de atualização, reconexão, apresentação de avisos. |
| **DA-01** | Node.js + TypeScript + NestJS (adaptador HTTP padrão), monólito modular, PostgreSQL; Neon preferido condicionado às cotas | **Aprovada; fundação implementada localmente (Task 6.2)** |
| **DA-02** | Drizzle ORM + `pg` + migrações SQL versionadas com Drizzle Kit | **Aprovada; fundação implementada localmente (Task 6.2)** |
| **DA-03** | Identidade e sessões com e-mail/senha, access token e refresh token, regras detalhadas abaixo | **Produto aprovado; identidade/sessões implementadas; lacunas de recuperação no estado consolidado** |
| **RA-01** | BI como experiência principal do Admin; exportação **manual por download**, sem conexão direta com Google Drive. Prioridade sugerida CSV/XLSX; formatos definitivos ainda não aprovados. | **Diretriz aprovada; exportação não implementada** |
| **C-01 — Ausência em operação residual** | Depois do encerramento oficial, registrar ausência **não recoloca** o participante no fim da fila, ainda que a estação possa atender pessoas que já estavam esperando. | Nova `queue_entry` por ausência somente enquanto ingressos em fila forem permitidos. Substitui trechos antigos que mencionavam apenas “janela de chamadas”. |
| **C-02 — Margem opcional** | O limite operacional adicional pode ser de **zero a 60 minutos** após o horário oficial, não é sempre uma hora. | Registrar e validar o limite efetivamente autorizado; proteger transações também no limite exato. |
| **C-03 — Encerramento administrativo imediato** | Cancela pendências e finaliza **todas as participações abertas imediatamente**, preservando conclusões anteriores. | Finalização no backend; estado recuperável mesmo com app fechado. |
| **C-04 — Navegação após fechamento automático** | **Não enviar diretamente à Home**. Quando o usuário retornar, exibir fluxo de avaliação **somente se houve conclusão Staff, ainda não avaliou e está no prazo**; caso contrário informar encerramento sem oferecer avaliação indevida. Permitir “Avaliar mais tarde”. | Elegibilidade e pendência derivadas de participações, serviços e avaliações; sem tabela extra. Mesmo princípio no limite operacional automático. |
| **C-05 — Abertura automática** | Evento torna-se apto à entrada **automaticamente no horário configurado**, **somente** se estiver pronto: nome, código de ingresso, horários válidos, fuso horário IANA, configuração da fila externa, pelo menos uma experiência com estação disponível e pelo menos um Staff autorizado para o evento. | Avaliar prontidão no backend sem depender da tarefa agendada; não exige Staff conectado no instante da abertura nem Staff vinculado permanentemente à estação. |
| **C-06 — Questionário antes de ingressar** | Cadastro cria a conta antes do questionário e encaminha diretamente para suas três etapas, **sem botão “Preencher depois”**. Login posterior permanece possível mesmo se o questionário tiver sido interrompido. **Participar de evento exige conclusão integral do questionário**; preenchimento não se repete por evento e snapshots históricos não mudam com atualização do perfil. | Transação de ingresso valida o perfil e cria snapshot correspondente; catálogo de jogos pertence ao perfil atual. |
| **C-07 — Privacidade conservadora** | Na exclusão, preferir **agregados estatísticos efetivamente seguros** e eliminar dados individuais identificáveis quando aplicável; eventual preservação de históricos individuais requer anonimização validada. | Snapshots imutáveis por atualização comum, **não** indeléveis; desenho de retenção, bases legais e anonimização ainda pendente antes do piloto. |
| **C-08 — Concorrência e retries** | FIFO real por experiência, chamada atômica, um resultado por atendimento, horários como autoridade do servidor, idempotência de ações críticas e limpeza reexecutável. | Índices, locks, transações e testes PostgreSQL real; detalhes SQL ficam na arquitetura. |
| **C-09 — Questionário versionado e avaliação pendente** | Perfil atual mutável; congelar respostas/versão em cada participação. Avaliação pendente calculada por elegibilidade, **sem tabela separada de pendências**. | Colunas tipadas para campos conhecidos, `JSONB` quando justificado e tabela de versões no esquema técnico candidato. |
| **C-10 — Código de ingresso [APROVADO]** | Código único em todo o histórico, **imutável desde a criação** e **não reutilizável**. Aceita somente ASCII `A–Z`, `0–9` e hífen; após `String.trim()` deve ter 4–64 caracteres. Hífen somente entre grupos alfanuméricos, sem hífen inicial, final ou consecutivo. Pesquisa ignora maiúsculas/minúsculas e whitespace externo reconhecido por `String.trim()`; espaços internos, acentos, símbolos e demais caracteres Unicode não ASCII são rejeitados. | Uma função TypeScript reutilizável do backend é a autoridade canônica para criação futura e consulta. O índice `UNIQUE` e o `CHECK upper(btrim(...))` atuais cobrem unicidade e forma maiúscula/trim ASCII, mas **não** validam integralmente alfabeto, comprimento, padrão de hífens ou whitespace Unicode do JavaScript. Preservar eventos/códigos arquivados. Restrição SQL adicional poderá exigir migração incremental após auditoria dos dados existentes; nenhuma migração adicional foi criada nesta etapa. |
| **C-11 — Refresh e continuidade da Arena** | Reuso de refresh token consumido revoga a sessão, mesmo após perda de resposta legítima; se necessário, novo login. Isso **não encerra a participação, não tira da fila e não registra ausência**. | Rotação atômica, linhagem de tokens, mutex no cliente, atenção a rede instável, retomada da participação após login e testes específicos antes do piloto. |
| **C-12 — Fila externa no fechamento controlado** | Ao iniciar encerramento administrativo **controlado antecipado**, encerrar imediatamente todas as participações ainda `waiting` na fila externa com motivo administrativo específico, sem avaliação. Manter filas e atendimentos internos preexistentes das participações `active` até o limite controlado; sem admitir novas entradas/inscrições. | Alterar `waiting → finished` de modo atômico com o fechamento, preservar histórico, não confundir com desistência voluntária. Ausência após corte Admin antecipado não reingressa em fila, mesmo antes do horário oficial. |
| **C-13 — Edições durante o evento [APROVADO]** | Após o **primeiro ingresso/participação criada** no evento (inclusive na espera externa), bloquear alteração dos nomes/identificações de experiências e estações e cadastro de novas experiências; antes desse marco essas operações podem ser realizadas. **Adicionar estações a experiências já existentes durante a operação é permitido**, mantendo a mesma fila da experiência. Não excluir fisicamente experiências ou estações que já tenham sido usadas. A disponibilidade das estações e as concessões/revogações de Staff seguem operacionais durante o evento; horários e encerramentos seguem D07/D09. | Distinguir mutações **estruturais** (bloqueadas quando já houver participação) de ações **operacionais** (estações/Staff/filas). Impedir corrida entre primeiro ingresso e edição estrutural; preservar referências históricas. A regra não cria permissão para mudar o código de ingresso imutável. |
| **C-14 — Perda de capacidade operacional [APROVADO]** | Se o evento aberto ficar **sem Staff autorizado** ou **sem nenhuma estação disponível**, bloquear **novos ingressos no evento**, mantendo participações, esperas, posições e conclusões existentes. Se uma experiência ficar sem estação disponível, bloquear **novas entradas na fila dessa experiência**, sem afetar outras experiências aptas. Não registrar ausências, cancelar esperas nem encerrar evento automaticamente por essa perda de capacidade. Após restaurar Staff/estação, novas entradas voltam a ser possíveis **somente antes dos cortes oficial e administrativo**. A revogação de Staff por segurança nunca é impedida por ele ser o último. | Calcular elegibilidade dinamicamente no backend, sem falso encerramento e sem nova tabela de prontidão. Respeitar pendência antes de desativar estação; nenhum usuário perde posição por indisponibilidade de recursos. |
| **C-15 — Desistência voluntária da fila interna [APROVADO em 30/10/2026]** | O titular pode abandonar sua entrada `waiting` ou `called` e continuar com participação `active`, sem fila. Resolver eventual chamada `pending` atomicamente, sem ausência/conclusão; preservar histórico, conclusões anteriores e posições alheias. Nova experiência exige nova intenção/chave/ordem FIFO e todas as guardas de ingresso. Desistência pode ocorrer após o corte de novas entradas enquanto o estado e o prazo operacional permitirem; isso não autoriza reentrada após o corte. | Serviço interno E07.3 implementado com tentativa explícita, idempotência e motivos técnicos identificáveis; comandos Staff futuros devem preservar locks/condições de resolução única. PostgreSQL revalidado pelo responsável e E07.3 aprovada na auditoria; integração aprovada com ressalvas, conforme fechamento da seção 12. Expurgo e homologação dos escritores reais permanecem dependências futuras. Ver seção 7 e arquitetura §16.2; sem rota ou migração. |

### Decisões posteriores e evidências

A matriz a seguir conserva a reconciliação de 10/12/2026 transferida do Planejamento. Referências de consulta foram adaptadas ao destino documental. D04/D09 permanecem decisões abertas e C-10 mantém a ressalva SQL. R2.13 e R2.19 identificam expressamente as regras posteriores.

### Requisitos reconciliados

| Requisito ou decisão | Estado atual | Fonte de implementação/evidência |
| --- | --- | --- |
| DA-01/DA-02: monólito modular NestJS, TypeScript, PostgreSQL e Drizzle | Implementado; sem exigência de microsserviços, Fastify ou Redis | `backend/src/app.module.ts`, [Arquitetura](../arquitetura/ARQUITETURA_ARENAGO.md) |
| Identidade real, precedência Admin > Staff > Participante e sessão única | Implementado; precedência visual não concede autorização | [Sessão](../seguranca/AUTH_STABLE_SESSION_BINDING_IMPLEMENTACAO.md), `app/screens/auth/AuthSessionGate.js` |
| Cadastro, confirmação de e-mail e recuperação DA-03 | Implementados, incluindo redefinição e revogação de sessões. Entrega depende do transporte de e-mail configurado | [PARTICIPANTE-03](../participante/PARTICIPANTE_03_IMPLEMENTACAO.md), `backend/src/auth/password-reset.controller.ts` |
| Admin com TOTP; bootstrap restrito; convite de outros administradores | Implementados; o onboarding deixou de ser exclusivo do primeiro Admin | [ADMIN-12](../admin/ADMIN_12_IMPLEMENTACAO.md), `backend/src/auth/totp-enrollment.controller.ts` |
| Recuperação/reset geral de TOTP e contingência sem segundo Admin | Não comprovados como fluxo geral entregue. Códigos de recuperação existem; não equivalem a reset administrativo | Planejamento histórico, módulos Auth e ADMIN-12 |
| Dois administradores aptos antes de evento real | Diretriz de operação; proteção contra retirar o último apto não garante automaticamente dois | [T6.1-D](../seguranca/T6_1_D_IMPLEMENTACAO.md) |
| Questionário e jogos; snapshot por participação | Implementados; alteração de perfil não reescreve snapshots | Schemas, `profile-questionnaire.service.ts`, relatórios Participante |
| Código/QR, fila externa, chamada e entrada efetiva | Integrados à API; cadastro na fila não é entrada na Arena | [Controle de entrada](../staff/STAFF_ENTRY_CALL_FLOW_IMPLEMENTACAO.md) |
| Fila interna FIFO e atendimento por estação; desistência C-15 | Implementados; desistir da fila não finaliza a participação | Relatórios E07/E08, serviços de fila e ciclo de vida |
| Encerramento imediato/controlado, scheduler e prazos | Implementados; encerramento lógico não mede saída física | `backend/src/events/event-closure.policy.ts`, E08.6–E08.8 |
| Histórico/avaliação, edição e primeiro comentário tardio D08 | Integrados e homologados nos escopos registrados | PARTICIPANTE-03, REFINAMENTO-01/02 |
| Gestão administrativa real de eventos, estrutura, Staff e operação | Implementada; classificação antiga de 14 telas demonstrativas foi superada | ADMIN-01–12, REFINAMENTO-03 |
| Catálogo obrigatório para novas experiências | Implementado via `templateId`; leitura/operação de legados sem vínculo preservada | REFINAMENTO-03 T03/T04 |
| Fotografias de eventos | Removidas do escopo por decisão posterior. Somente ícone opcional e localização textual; sem upload ou serviço de imagem | REFINAMENTO-03 T03 |
| Estações padrão de modelos | Implementadas em `default_stations`, migration 0014. Copiadas na criação de experiência, sem sincronização destrutiva posterior | REFINAMENTO-03-R1 |
| Remoção de estações antes do início/sem inscrições | Regra substituída na R2.13: permitida até primeira entrada persistida de qualquer participação do evento, respeitando encerramento, prazo e histórico da estação | `backend/src/events/admin-station-removal.ts`, REFINAMENTO-03-R2 |
| Edição unificada de nome/ícone/localização | Implementada em um PATCH. Todos bloqueados após participação registrada; não só o nome. Sem `expectedUpdatedAt` nesse contrato | REFINAMENTO-03-R2 R2.19 |
| BI individual/consolidado e perfis demográficos | Implementados com bases distintas, snapshots e versões; não usar população de duração como usuários distintos | REFINAMENTO-03 T02/T05/T06, ADMIN-09–11 |
| RA-01: exportar resultados | PDF e CSV agregados implementados; Drive/XLSX não fazem parte da entrega | ADMIN-11 |
| Push de chamadas | Infraestrutura e opt-in implementados; provider `none` padrão. Distribuição nativa/credenciais e entrega física não inferidas de testes | PARTICIPANTE-02 e configuração push |
| Identidade visual dos três perfis | Refinamentos 01/02/03 e R1/R2 entregues; homologação visual final R2 aceita pelo responsável em 10/12/2026 | [Relatório R2](../refinamentos/REFINAMENTO_03_R2_IMPLEMENTACAO.md) |

### Decisões e comprovações ainda abertas

Permanecem sem resolução documental suficiente: política integral de privacidade/retenção/anonimização e tratamento de menores; contingência e recuperação geral de TOTP; distribuição nativa e instalação do candidato final; capacidade operacional/carga, observabilidade e recuperação de desastre; comprovação atual da topologia de proxy confiável; prova independente de teste remoto autenticado após a publicação final. Não há autorização para implementar essas frentes nesta consolidação.

O [registro anterior do Panorama](../historico/PANORAMA_ANTES_CONSOLIDACAO_2026_12_10.md) preserva a transcrição detalhada das decisões e o estado antigo, inclusive afirmações hoje superadas. A aceitação dos refinamentos não certifica prontidão de produção nem conformidade LGPD integral.

### Rastreabilidade D01–D11 e C-01–C-15

As descrições integrais originais permanecem no planejamento histórico; esta matriz atualiza sua situação sem criar requisitos.

| ID | Regra e reconciliação atual |
| --- | --- |
| D01 | Fila FIFO por experiência, múltiplas estações e resolução de chamada: implementado. Sem prioridade especial/transferência arbitrária. |
| D02 | Sair da espera externa cancela e perde posição; novo ingresso é nova participação: implementado. |
| D03 | Uma participação corrente; finalizar Arena e desistir só da fila são comandos distintos: implementado; avaliar exige conclusão Staff. |
| D04 | Admin global, Staff por evento, papéis acumuláveis: implementado com gestão real. Jogar como participante a partir de conta Admin continua sem decisão de produto comprovada; navegação exclusiva não resolve essa intenção. |
| D05 | Conclusão/ausência manual e reinserção apenas antes do corte: implementado; ausência não é resultado técnico separado. |
| D06 | Desligar fila externa libera aguardando; religar afeta novas participações: implementado; regras de chamadas pendentes são transacionais. |
| D07 | Cortes oficial/operacional, margem 0–60 min, sem reabertura: implementado. Evidência não certifica presença física até o horário lógico. |
| D08 | Uma avaliação elegível por participação; envio 30d, edição 7d, primeiro comentário tardio até 30d do envio: integrado. |
| D09 | Fechamento imediato/controlado e auditoria implementados. A intenção histórica de antecipar novamente um encerramento controlado já solicitado não é aceita como novo comando: AdminCloseService trata closure existente como event_already_closed. Divergência mantida para decisão, sem alterar código. |
| D10 | Snapshots e BI agregado implementados; exclusão/anonimização/retenção integral e menores sem comprovação completa. |
| D11 | Avisos no app/polling/vibração implementados; push posteriormente implementado opcionalmente, com entrega/distribuição próprias. |
| C-01 | Ausência após corte não reinsere: preservado. |
| C-02 | Margem opcional 0–60 min: preservada; não presumir sempre 1h. |
| C-03 | Fechamento imediato encerra pendências e preserva conclusões: implementado. |
| C-04 | Retorno e avaliação elegível com Avaliar mais tarde: integrado; ressalvas físicas históricas mantidas. |
| C-05 | Readiness dinâmica antes de abrir/admitir; não exige Staff conectado: integrada ao Admin real e servidor. |
| C-06 | Conta precede questionário; questionário incompleto encaminha ao fluxo correspondente: implementado. |
| C-07 | Histórico individual só pode ter retenção anônima mediante validação real: política completa pendente. |
| C-08 | FIFO/atomicidade/idempotência/relógio servidor: implementados; não inferir garantia universal de concorrência dos mocks. |
| C-09 | Perfil mutável, versão e snapshot por participação; pendência derivada: implementado. |
| C-10 | Código imutável/único histórico e normalização: implementado no contrato. CHECK SQL de upper/btrim não cobre toda a gramática JavaScript; diferença já registrada, sem migration nova nesta tarefa. |
| C-11 | Refresh consumido reapresentado revoga sessão, sem alterar participação: preservado. |
| C-12 | Fechamento controlado finaliza espera externa e mantém apenas operação interna elegível até prazo: implementado. |
| C-13 | Configuração preserva restrições por operação. O código atual permite criar/renomear estação sob suas guardas próprias; experiências e metadata continuam bloqueadas por participação. Remoção de estação foi substituída expressamente na R2.13 pela primeira entrada persistida, respeitando histórico/encerramento/prazos. Não aplicar uma proibição genérica anterior a todas as operações. |
| C-14 | Perda de capacidade bloqueia novas admissões, sem fabricar ausência/fechamento ou destruir posições: preservado. |
| C-15 | Retirada interna mantém participação ativa, resolve chamada/ponteiros atomicamente e não autoriza reingresso após corte: integrado. |

D04, D09 e C-10 mantêm os limites e decisões específicos reconciliados naquela atualização. A classificação das decisões atuais está no Planejamento. Ver a [Arquitetura](../arquitetura/ARQUITETURA_ARENAGO.md) e os serviços linkados antes de interpretar o desenho antigo como contrato atual.
