# REFINAMENTO-03 — T02 — Backend do Histórico e BI individual

> **Estado consolidado em 10/12/2026:** implementação e validações locais registradas nesta cronologia foram incorporadas à develop, seguidas pelos refinamentos [R1](REFINAMENTO_03_R1_IMPLEMENTACAO.md) e [R2](REFINAMENTO_03_R2_IMPLEMENTACAO.md). O responsável confirma publicação final 18bb819 e homologação visual final R2 em 10/12; backend publicado e6fea46 no serviço ArenaGO-Develop e desenvolvimento com migrations 0001–0014. As afirmações de não publicação/não homologação e migration remota pendente nas seções T07/T08 abaixo descrevem aquela versão histórica e estão superadas por esse relato posterior. Não houve nova consulta remota ou teste nesta consolidação. [QA atual](../qa/QA_ARENAGO.md) preserva lacunas físicas, logs e escopos sem transformá-los em aprovação integral.

## Estado e base

Implementação preparada sobre `develop`, HEAD `68b9941f7fe586553b21f0775cec57b32d3147bc`. Inicialmente não havia alterações rastreadas; `.gitattributes` era não rastreado e foi preservado. T01 foi diagnóstico sem alterações. T02 contém somente backend, regressões e documentação; não altera telas, catálogo, contratos Staff/Participante, schema ou migrations.

Estado: **T02 concluída tecnicamente; integração PostgreSQL aprovada após correção da fixture**. Base `develop`, HEAD `68b9941f7fe586553b21f0775cec57b32d3147bc`. A T02 altera somente backend, regressões e documentação; não altera telas, catálogo, contratos Staff/Participante, schema ou migrations.

Consolidado informado pelo operador: testes unitários/HTTP 233/233; revalidação da guarda 17/17, subconjunto dos 233; integrações PostgreSQL 5/5 (quatro suítes previamente aprovadas e a REF03 revalidada); typechecks de produção e testes aprovados; ESLint aprovado; preflight local aprovado; PostgreSQL local com 12/12 migrations. Evidências unitárias T02-V2: `%TEMP%\arenago-ref03-t02v2-66a9395de37749a1a05b5bd72213926f`. A revalidação física REF03 e preflight foram executados manualmente pelo operador conforme T02-R1-V1, exit 0; evidências em `%TEMP%\arenago-ref03-t02-r1-c2fd8d5339a14a3a8fa335fafbed042e`. As 17 revalidações são subconjunto, não são somadas aos 233. O incidente anterior `uv_os_get_passwd returned ENOMEM` ocorreu no runner Codex, antes dos casos; foi superado na execução manual e não constitui falha funcional.

Build oficial Nest `npm.cmd run build`, executado no diretório `backend`, exit 0. Evidência capturada pelo Codex em `%TEMP%\arenago-ref03-t02v4-build-afcc367db3344d0cb30fd89644681e6e`: duração 10243,3 ms; `backend/dist` tinha 591 arquivos antes e 594 depois. O operador também informou execução manual do mesmo build com exit 0, sem duração ou contagem de artefatos atribuídas a essa execução. O build foi a única etapa autorizada a regenerar `dist`; nenhum build foi repetido nesta consolidação.

As migrations 0011 e 0012 foram aplicadas pelo operador no PostgreSQL local dedicado antes da aprovação física: histórico final 12/12, objetos e índices válidos, privilégios preservados, exit 0. Essa atualização do banco de testes não representa migration nova da T02 nem execução no Neon. UNDB4 (9/5) e UNDB5 (12/2) são referências fornecidas pelo responsável, não consultadas nem fixadas no código.

## Contratos implementados

| Leitura administrativa (prefixo `/api/v1`) | Alteração |
| --- | --- |
| `GET /admin/events/history` | Cada item passa a incluir `uniqueParticipants`. |
| `GET /admin/events/:eventId/summary` | `overview.uniqueParticipants`; demais campos preservados. |
| `GET /admin/events/:eventId/bi` | `overview.uniqueParticipants`; `arenaEntries`, durações A/B, notas, ranking e público preservados. |
| `GET /admin/events/:eventId/comments?limit=20&cursor=...` | Novo: `{eventId,items:[{comment,rating,submittedAt}],nextCursor}`. Limite padrão 20 e máximo 50. |
| `GET /admin/events/:eventId/audience` | Novo: `{eventId,audience:{age,gender,education,games,marketKnowledge,marketInterest}}`. |

`uniqueParticipants` conta usuários distintos com qualquer participação registrada no evento, mesmo sem ingresso efetivo. A consulta BI agrega em `people`, independentemente de atendimentos e avaliações; o Histórico agrupa participações somente dos eventos da página e faz LEFT JOIN dos resultados, retornando zero sem registros. Não há consulta por card. O resumo reutiliza a mesma consulta BI. `uniquePeople` do BI consolidado e as populações demográficas não foram modificados.

Os campos novos são aditivos. Os schemas novos exigem a presença de `uniqueParticipants` na saída atual; nenhum campo anterior foi removido. Clientes administrativos antigos do repositório consomem os campos conhecidos sem validação estrita de chaves adicionais; o frontend não foi alterado nesta etapa. Compatibilidade de clientes externos não inspecionados exige validação própria.

## Comentários e paginação

O novo módulo `admin-event-details.ts` valida o limite e um cursor versionado Base64URL canônico. O cursor contém evento, timestamp de seis casas e UUID da avaliação como desempate; não é credencial, assinatura ou mecanismo de autorização. A rota rejeita cursor de outro evento. A consulta sempre restringe o evento independentemente do cursor, aplica `(submitted_at,id)<(cursor)` e ordena ambos decrescentemente. O lookahead de um registro determina `nextCursor`; o UUID não integra os itens divulgados.

A semântica é primeiro envio: editar comentário/nota não muda a ordenação de `submitted_at`. O conteúdo devolvido é o atual, respeitando comentário não nulo/não branco e o schema existente de até 2000 caracteres e nota 1–5. A prévia existente permanece com até três comentários e formato intacto. O frontend futuro pode mostrar dois e detectar mais por meio do terceiro; o novo endpoint percorre os demais sem carregar tudo de uma vez.

Cada página tem seu próprio snapshot repeatable-read, read-only, como as leituras administrativas existentes. Não há snapshot persistente entre páginas: edições/remoções de comentários entre requisições podem alterar o conjunto visível. O keyset garante desempate determinístico em dados estáveis; não promete fotografia imutável de múltiplas requisições.

## Público e proteções

O serviço usa `audienceForEvents` com filtro parametrizado de um único evento e modo estendido, seguido de `discloseGeneralAudienceDetails`, já utilizados pelo BI consolidado. Preserva primeiro ingresso efetivo por usuário, snapshots históricos, denominadores, tratamento de versões incompatíveis e seleção de jogos curados. As dimensões retornam `available`, itens ou motivo de indisponibilidade, e `denominator` conforme o helper existente (nulo quando indisponível). Não há acesso ao Perfil atual, respostas individuais, nomes de autor, nascimento, e-mail ou novos cruzamentos.

As rotas são reutilizáveis por Histórico e BI individual e aceitam evento existente em qualquer fase, como a leitura BI; apenas o resumo continua exigindo evento encerrado. Evento ausente responde 404; evento sem dados responde coleção vazia/dimensões indisponíveis. A autenticação existente e a autorização dentro da transação exigem conta ativa, Admin global, sessão válida, não revogada/não expirada e segundo fator. A existência do evento é consultada somente depois da autorização. Ambas as respostas usam `Cache-Control: no-store` e o mapeamento RFC 7807 existente.

A divulgação de células pequenas segue a política existente, sem supressão nova. Há risco de identificação indireta em populações pequenas, inclusive UNDB5; comentários também podem conter dados pessoais digitados pelo participante. O acesso administrativo não transforma esses textos em conteúdo anonimizado. Nenhuma nova política de divulgação ou sanitização destrutiva foi introduzida.

## Arquivos e regressões preparadas

- Produção: `admin-bi.ts`, `admin-event-history.ts`, `admin-event-details.ts` (novo), `admin-configuration-query.service.ts` e `admin-configuration.controller.ts`.
- Unitários: `refinamento03-reads.test.ts` (novo), `admin-bi.test.ts`, `admin-configuration.test.ts` e `admin-configuration-http.test.ts`.
- PostgreSQL: `refinamento03-reads.integration.test.ts` (novo), `admin-bi.integration.test.ts` e `admin-event-history.integration.test.ts`.

As regressões verificam campo nos três contratos, agregado independente, zero, deduplicação, inclusão de usuário sem entrada, isolamento, limite/cursor inválido, vínculo do cursor com evento, empates temporais, percurso completo, prévia inalterada, ausência de identificação do autor, autenticação/no-store e autorização antes da existência. As provas demográficas reutilizam snapshots e verificam primeiro ingresso, jogos curados, denominadores e incompatibilidade. As populações/fórmulas A/B permanecem no teste BI e na nova fixture; a fixture histórica de resumo recebeu público/comentários obrigatórios já existentes, sem mudança no contrato.

A integração nova reutiliza `assertAdminRoleManagementTestDatabaseUrls` e `startAdminRoleManagementAfterPreflight`, destino dedicado `127.0.0.1:55432/arenago_roles_test`, com identidade/role/migrations verificadas pela guarda. Usa clones temporários das tabelas públicas sem dados, conexão única e rollback; não cria banco nem aplica migrations. Esta preparação não autoriza a execução física, que exige aprovação específica e credenciais do operador sem exposição.

## Migration, desempenho e limites

Não foi criada migration: todos os dados já existem. O schema possui índices por evento nas participações e unicidade da avaliação por participação. A paginação limita o payload, mas não torna o custo de filtrar e ordenar comentários constante com o crescimento do evento. Antes de recomendar índice adicional, medir plano/custo em ambiente dedicado e obter aprovação; não foi executado EXPLAIN nesta tarefa. Não há justificativa para alterar schema ou acrescentar infraestrutura nesta implementação.

## Registro histórico da preparação inicial de validação

Após autorização e seleção manual confirmada de Luna Medium, configurar `NODE_ENV=test`, dotenv inexistente, URLs sintéticas em loopback porta 1, `TSX_TSCONFIG_PATH=tsconfig.test.json` e os quatro TTLs de idempotência. Inspecionar scripts e capturar spec/TAP, stderr e exit code. Em `backend`:

```powershell
node --import tsx --test --test-reporter=spec test/unit/refinamento03-reads.test.ts test/unit/admin-bi.test.ts test/unit/admin-audience.test.ts test/unit/admin-configuration.test.ts test/unit/admin-configuration-http.test.ts test/unit/admin-general-bi.test.ts test/unit/admin-general-bi-http.test.ts
node node_modules/typescript/bin/tsc --noEmit --incremental false -p tsconfig.json
npm.cmd run typecheck:test
```

Se o runner apresentar ENOMEM, classificar bloqueio ambiental e usar o procedimento individual externo já documentado, sem repetições automáticas. A campanha PostgreSQL separadamente autorizada deverá incluir as três integrações alteradas, `admin-audience.integration.test.ts` e a regressão do BI consolidado; preservar guardas, registros, timeouts e pós-validação. Na homologação futura conferir UNDB4/UNDB5, sem converter essa referência em asserção fixa de produção.

## Evidência

Patch único `qa-evidence/REFINAMENTO_03-changes.diff`, cumulativo sobre `68b9941f7fe586553b21f0775cec57b32d3147bc`. Aplicação direta, reconstrução, reversibilidade e whitespace são verificações estáticas, não aprovação funcional. SHA-256 é informado na entrega, fora do próprio cumulativo. Nenhum resultado de execução é atribuído aos testes preparados.

## T02-V3.1 — guarda do BI consolidado

A guarda ADMIN-11 introduzida em e85bd31 exigia nove migrations e hashes exatos. A função compartilhada de outra campanha mantém intencionalmente o prefixo 0001–0009, mesmo após a inclusão de 0010–0012 (87d9f10). A suíte BI usa clones temporários das tabelas e não depende de writes públicos; o checkout atual contém 12 migrations. A suíte passa a ler o journal completo pelo migrador Drizzle; a guarda comum continua verificando identidade, role, privilégios, tabelas, ausência de Admin e timestamps completos. A guarda adicional continua conferindo cada hash e rejeita histórico vazio ou divergente. A guarda da outra campanha não foi alterada. A fixture, transação, search_path temporário, rollback e cenários BI permanecem intactos.

Naquela etapa, a verificação física não havia sido executada porque banco, role e histórico não tinham sido confirmados. O estado foi substituído pelo preflight e pela campanha física aprovados registrados no início deste relatório e em T02-R1/T02-V4.

## T02-R1 — fixture temporal da integração PostgreSQL

O operador informou a aplicação local das migrations 0011 e 0012 pelo migrador Drizzle, com histórico 12/12, e a campanha física: ADMIN-09, ADMIN-10, ADMIN-10.1 e ADMIN-11 aprovadas; REF03 reprovada (4/5, exit 1, 4477,1734 ms TAP). Logs: `%TEMP%\arenago-ref03-t02v33-retry-c-af8b85eb46814ef7829a4f628dfc22ce`. Revalidação unitária informada: 17/17; typecheck de testes e lint posteriores à guarda passaram, exit 0. Esses resultados precedem a correção R1.

A asserção mede durationA: última conclusão por participação após entrada, por meio de participations → queue_entries → service_sessions, atendimento completed e resolved_at não anterior ao ingresso. Na fixture, p[0] tem entrada `2026-01-01` sem fuso e conclusão `2026-01-01T01:00:00Z`; PostgreSQL interpreta o primeiro timestamp no fuso da sessão. A discrepância observada é compatível com ingresso posterior à conclusão, excluído pelo HAVING. O fuso efetivo da sessão não foi registrado; portanto a análise não comprova qual configuração específica foi usada. A fixture passa a usar `2026-01-01T00:00:00Z`, garantindo uma hora. Não foram alteradas fórmulas A/B, elegibilidade, guardas ou expectativas. A participação é finished/voluntary, terminada em 2026-01-02; esses campos pertencem a durationB, não condicionam durationA. A ADMIN-09 aprovada usa timestamps explícitos com Z.

Na campanha que falhou, as asserções posteriores não foram alcançadas. A execução física subsequente aprovada percorreu a suíte REF03 corrigida por inteiro, portanto esse limite histórico foi resolvido. Nenhum teste ou banco foi executado durante a correção da fixture.

## T02-V4.1 — encerramento técnico

A T02 está concluída tecnicamente. Os totais aprovados são 233/233 testes unitários/HTTP; 17/17 na revalidação da guarda, subconjunto dos 233; 5/5 integrações PostgreSQL (ADMIN-09, ADMIN-10, ADMIN-10.1, ADMIN-11 e REF03 corrigida); typechecks de produção e testes; ESLint; preflight; 12/12 migrations locais; e build oficial Nest com exit code 0. Nenhum resultado é somado duas vezes.

A execução de build registrada pelo Codex foi `npm.cmd run build`, no diretório `backend`, exit 0 em 10243,3 ms. O diretório `dist` passou de 591 para 594 arquivos. Logs stdout/stderr e metadados: `%TEMP%\arenago-ref03-t02v4-build-afcc367db3344d0cb30fd89644681e6e`. O operador também informou uma execução manual aprovada (exit 0), sem duração ou contagem de artefatos fornecidas. Não houve novo build na consolidação documental.

A aplicação de migrations 0011 e 0012 no PostgreSQL local foi realizada e relatada pelo operador. O histórico final foi confirmado em 12/12, com quatro índices válidos, tabela `push_installations`, constraint `uq_sessions_id_user` e privilégios da role preservados. Nenhuma migration da T02 foi criada; nenhuma migration foi aplicada ao Neon.

O patch cumulativo permanece baseado em `68b9941f7fe586553b21f0775cec57b32d3147bc`. Aplicação direta, reconstrução, reversibilidade e whitespace foram novamente conferidos durante a atualização documental. A homologação física da REF03 foi aprovada; a T02 não inicia a T03.

## T03 - criacao de eventos (implementada, validacao pendente)

Decisao do responsavel: fotografias de eventos foram removidas completamente do escopo, inclusive do gerenciamento futuro. Nao ha upload, URL de fotografia, armazenamento externo ou dependencias de imagens. O gerenciamento futuro podera editar icone e localizacao; nao foi antecipado nesta etapa.

O fluxo Admin real reutiliza AdminSetupSteps, CatalogIcon e catalogIcons. A identidade do evento aceita iconKey opcional (12 identificadores do catalogo) e location opcional, com trim, limite de 240 caracteres Unicode e recusa de controles. Ausente/null/branco representam localizacao nula; icone ausente/null utiliza o gamepad padrao. O rascunho permanece no coordenador durante navegacao, e fica bloqueado apos criacao. O corpo POST /admin/events aceita iconKey e location; a projecao administrativa devolve os campos nulos para registros antigos. O servico frontend confere o retorno da metadata para evitar confirmar uma API antiga que a ignore.

POST /admin/events/:eventId/experiences passa a exigir templateId e justificativa opcional. Nomes livres deixam de ser aceitos em novos pedidos, inclusive nos demais consumidores dessa rota. A leitura e a manutencao operacional de experiencias legadas sem template continuam disponiveis; nao houve backfill nem exclusao. As regras existentes de modelo arquivado, duplicidade por evento, locks, autorizacao e idempotencia permanecem. Intencoes antigas de criacao livre nao devem ser reenviadas contra o novo contrato; requerem consulta do estado e encerramento da tentativa no fluxo existente. O seletor de catalogo existente continua sendo utilizado. A leitura de estrutura acrescenta iconKey derivado do template; legado usa fallback e nenhum valor do catalogo e duplicado na experiencia.

Migration preparada: 0013_event_presentation.sql, LF, aditiva, com icon_key varchar(32) e location varchar(240) anulaveis e check de icones. Schema, journal e snapshot novo acompanham a migration. Migrations anteriores permanecem intactas. A migration deve ser aplicada em etapa explicitamente autorizada antes do novo backend; a T02 fisica aprovada utilizava 12 migrations e nao prova o schema novo. Guardas historicas com prefixos fixos podem bloquear campanhas futuras; nao foram alteradas nesta T03. A projecao de metadata pode elevar a quantidade de objetos auxiliares que fixtures temporarias precisam reproduzir (experience_templates).

Regressoes preparadas: backend/test/unit/refinamento03-creation.test.ts e app/tests/refinamento03Creation.test.cjs. Cobrem metadata ausente/valida/invalida, trim/null/branco/limite, catalogo obrigatorio e legado legivel, seletor e icones das estacoes. Nao foram executadas. Campanha futura: estas duas suites, adminEventSetup, adminEventTemplatePicker, adminEventStructure e suites admin-configuration unitarias/HTTP. As fixtures antigas que usam criacao livre precisam ser adaptadas para modelos do catalogo durante preparacao da validacao; essa expectativa antiga nao deve ser considerada regressao da regra aprovada. Testes HTTP/SQL de persistencia e homologacao do fluxo completo ainda sao necessarios. A T03 nao esta concluida.

## T03.1 — cobertura em preparação

Inspeção local identificou expectativas de criação livre em adminEventSetup.test.cjs, adminEventStructure.test.cjs, roleRoutingIntegration.test.cjs e suítes backend admin-configuration. Elas ainda não foram adaptadas: incluem replay e recuperação de intenções anteriores e exigem preservação individual das garantias. A leitura de experiências legadas não deve ser convertida em vínculo artificial. Preparada uma regressão HTTP em admin-configuration-http.test.ts para metadata, rejeição de valores inválidos, templateId, criação livre e Staff. A fixture HTTP original e os demais cenários ainda exigem adequação; não se afirma aprovação.

Migration 0013: duas colunas anuláveis e check de ícone, sem backfill; journal e snapshot preparados, sem aplicação. A guarda comum usa o journal completo, enquanto guardas de campanhas históricas com prefixos fixos permanecem incompatíveis intencionalmente; é necessária seleção de guarda apropriada para testes físicos. A preparação de testes PostgreSQL completos e cobertura de interação frontend não foi concluída. Não houve execução de testes ou banco nesta etapa. A T03 segue pendente.

## T03.2 — preparação adicional (incompleta)

A fixture HTTP da rota de criação usa templateId e foi acrescentada cobertura de erro 404 modelo ausente, 409 arquivado/duplicado e limite de 240 caracteres. A integração preparada refinamento03-creation.integration.test.ts usa guarda de journal completo, pool limitado, tabelas temporárias e rollback para conferir colunas, ícone de template arquivado e experiência legada; não cobre ainda a escrita pelo serviço nem a projeção administrativa completa. Nenhuma das duas foi executada. Fixtures antigas de criação e interações frontend continuam pendentes de adaptação. A guarda comum lê o journal completo; checkoutMigrations da campanha histórica ainda impõe prefixo de nove e não foi alterada. O estado permanece incompleto, sem declarar prontidão para campanha.

## T03.3 — adaptação parcial de fixtures

A fixture compartilhada backend de create_experience usa templateId ativo, inclusive no replay; preserva os cenários de auditoria, autorização e falhas. A expectativa de fingerprint com nome livre passou a exigir rejeição do DTO, preservando o cálculo separado do hash antigo. A validação de motivo também reconhece a rejeição da criação livre. No wizard, a expectativa da identidade inclui os dois campos opcionais. Nenhuma campanha foi executada.

Pendências: adminEventSetup.test.cjs, adminEventStructure.test.cjs e cenários administrativos de roleRoutingIntegration.test.cjs ainda incluem fluxos de criação livre e precisam de adaptação individual. O coordenador adminStructureIntents ainda pode reenviar intenção antiga por nome; isso requer tratamento e regressão para evitar POST inválido e preservar recuperação. Não considerar T03.3 nem T03 concluídas.

## T03.3-R1 — proteção de intenção antiga (parcial)

O coordenador compartilhado impede tentativa de addExperience sem templateId antes de alterar attempts ou iniciar transporte. A intenção e sua chave permanecem para releitura e descarte explícito; resultado com identificador ainda pode ser confirmado pela estrutura. A mensagem instrui conferir a estrutura e selecionar novamente no catálogo após encerrar a tentativa. O fluxo de estrutura rejeita novas criações por nome. Não ocorre conversão automática de nome em templateId. Regressões preparadas em adminEventStructure.test.cjs e adminEventSetup.test.cjs cobrem recusa de POST, preservação de chave e reconhecimento por identificador; um cenário administrativo de roteamento passa a exigir ausência do campo livre. Não executadas.

A adaptação dos demais cenários antigos de adminEventSetup, adminEventStructure e roleRoutingIntegration permanece incompleta, inclusive casos de replay e operações interrompidas. Outras ocorrências em testes backend também exigem revisão individual. O comportamento de retenção foi inspecionado estaticamente, não validado em execução. A T03.3-R1 não está concluída e não deve ser encaminhada como pronta para validação.


## T03-R2 — tratamento dirigido após T03-V1

A T03-V1 executou 150 testes: 128 aprovados, 22 reprovados, sem skips, cancelamentos ou TODO, exit 1, TAP 132970,2877 ms. Logs: %TEMP%/arenago-ref03-t03v1-a90dc8685e744734843e9c279bd9c76d. Esses resultados antecedem as alterações abaixo.

- Setup: cinco cenários de persistência, recuperação de experiência e estação, encerramento e confirmação Staff passaram a usar seleção de template e resposta vinculada. A recuperação de intenção legada verifica o aviso antes de editSetup, que limpa a mensagem, e preserva chave e tentativas; não foi comprovada falha funcional pela asserção anterior.
- Estrutura: os quatro cenários de POST, replay, histórico e 409 passaram a usar templates; rejeição da criação livre e validação de nomes de renomeação permanecem cobertas.
- Roteamento: CatalogIcon usa no harness um mock de LineIcon que cria elemento React; dez falhas de renderização demandam revalidação. O teste do wizard verifica a existência do campo sem invocar o helper assíncrono de edição. O escopo da busca na árvore deve ser confirmado na revalidação.
- Staff AUD-01/AUD-05: comparação estática com 68b9941 não identificou alteração em código Staff; a causa da exposição de Ana permanece indeterminada. Comparação isolada da base exige autorização específica de campanha; não classificar como preexistente.

Nenhuma campanha foi executada na R2. As alterações e a falha Staff aguardam validação; não há aprovação implícita.

## T03-R2.1 — isolamento Staff e escopo do wizard

Na T03-V2, 149/150 testes passaram; AUD-01/AUD-05 falhou na ocultação de Ana após 404. Na T03-V2.1 o caso isolado passou na base 68b9941 (1/1, exit 0, TAP 12580,03 ms) e falhou no checkout atual (0/1, exit 1, TAP 12442,1681 ms). Evidências: %TEMP%/arenago-ref03-staff-compare-b1dc3a047a09498f8ee1cb4bc42887ec. A divergência está observada, mas sua causa permanece indeterminada; uma execução em cada ambiente não elimina intermitência.

Não há alteração direta em arquivos Staff. O diff do harness muda o mock de LineIcon dentro de CatalogIcon; não há evidência estática de que esse ramo seja executado no cenário Staff. O teste de roteamento tem alterações administrativas e um helper adicional, sem mudança direta nas fixtures AUD-01/AUD-05. Requer comparação isolada variando um arquivo por vez: checkout atual com harness da base, checkout atual com teste de roteamento da base, e seus respectivos controles; repetir a execução somente conforme hipótese e registrar spec, TAP e exit code. Para evitar escrita no checkout, usar cópias temporárias por git archive, aplicar o cumulativo apenas nas cópias e disponibilizar dependências locais por vínculos. A execução diagnóstica requer Luna Medium conforme AGENTS.md.

A regressão do wizard agora exige rota AdminEventSetup ativa, uma instância de AdminEventSetupScreen montada, ausência do TextInput nessa instância e presença do botão de catálogo. A alteração aguarda validação; nenhuma campanha foi executada nesta etapa. A correção de Staff permanece pendente de causa comprovada.

## T03-V3.1 e T03-R3 — validação manual e ajustes do mock

O responsável executou manualmente a T03-V3.1: ESLint exit 0 (8713,7 ms), Drizzle db:check exit 0 (1164,7 ms) e testes unitários/HTTP 231/236 aprovados, cinco falhas, nenhum skip, cancelamento ou TODO, exit 1, TAP 13750,7321 ms. Typechecks de produção e testes foram aprovados anteriormente. Evidências: %TEMP%/arenago-ref03-t03v31-j0pCJB. Os resultados antecedem R3 e não são aprovação da nova versão.

A validação uniforme da justificativa usava nome livre em create_experience, cujo contrato exige templateId. A fixture agora usa um UUID de template para essa operação e continua verificando justificativas válidas e inválidas. As outras quatro falhas ocorreram porque o mock reconhecia qualquer SQL contendo FROM experience_templates, incluindo a subconsulta de ícone na projeção de experiências, e retornava equivocadamente {name, active} ao parser estrito. O mock agora identifica a seleção de template pelo prefixo e tabela, permitindo que a seleção de experiência receba a fixture completa. As asserções de transação, locks, auditoria, idempotência, replay, no-op e rejeição do contrato antigo permanecem.

R3 não executou testes, typecheck, lint ou Drizzle check; os 231 testes anteriores precisam de revalidação conforme impacto, sem contagem duplicada. Revalidar inicialmente test/unit/admin-configuration.test.ts e depois a campanha unitária/HTTP da T03-V3.1 em ambiente sintético. A intermitência independente AUD-01/AUD-05 continua pendente; não constitui aprovação da autorização Staff. T03 permanece aberta.

## T03-V3.2 e T03.4 — preparação PostgreSQL

O responsável informou revalidação manual dos oito arquivos unitários/HTTP: 236/236, nenhum reprovado, cancelado, skip ou TODO; TAP 11187,1164 ms, exit 0. Evidências: %TEMP%/arenago-ref03-t03v32-GrAxFK. Este resultado substitui a campanha anterior de 231/236, sem somar campanhas sobrepostas.

A suíte física previamente preparada usava fixtures temporárias e experienceSelection para metadata e projeção de template arquivado e legado. A T03.4 acrescentou conferência de hashes e timestamps após a guarda existente, teste físico da constraint de ícone em tabela temporária com constraints e consulta real configurationProjection para identidade e metadata. O pool continua limitado a uma conexão, com rollback e guarda dedicada do banco. Não foi executada nem houve acesso ao PostgreSQL nesta etapa.

Cobertura ainda pendente: criação pelos serviços reais, normalização persistida, leitura pelo serviço administrativo, rejeições de template inexistente/arquivado/duplicado, idempotência, auditoria e cardinalidade completa de estações. A infraestrutura precisa adaptar transações internas dos serviços sem permitir COMMIT da transação externa ou escrita nas tabelas públicas; isso ainda não está implementado. Não considerar a campanha física preparada integralmente ou aprovada. A pendência intermitente AUD-01/AUD-05 permanece independente.

## T03.4.1 — cobertura preparada com serviços e transações reais

Estado: **preparação da T03.4.1 implementada; execução física e validações estáticas automatizadas ainda pendentes**. As pendências de preparação listadas na T03.4 acima foram tratadas nesta rodada. Não houve execução de testes, typecheck, lint, build, migrations ou conexão PostgreSQL. Não se declara aprovação física nem encerramento da T03.

Foi inspecionada a suíte admin-configuration.integration.test.ts: ela utiliza serviços reais com fixtures públicas identificadas e limpeza explícita, inclusive falhas SQL por conexão dedicada. BI e Histórico utilizam clones temporários, search_path restrito e rollback, sem serviços de escrita. Esta suíte reutiliza a guarda de destino/role e startAdminGeneralBiAfterPreflight, que acrescenta a conferência integral dos timestamps e hashes do journal e gerencia liberação da conexão e pool. Nenhuma guarda histórica foi alterada. O journal atual inclui 0013; sua ausência no banco bloqueia o preflight.

### Decisão de isolamento

Não foi injetado um falso transaction nem substituído o executor de persistência. Uma única PoolClient é entregue diretamente ao Drizzle e às instâncias reais de AdminConfigurationService e AdminConfigurationQueryService. O pool tem max=1, timeout de conexão de 2s, statement_timeout de 10s e idle_in_transaction_session_timeout de 15s. Os serviços não recebem o pool e não têm mecanismo de obter outra conexão.

Uma transação de preparação cria clones de sessão com LIKE public.<tabela> INCLUDING ALL e ON COMMIT PRESERVE ROWS, copiando colunas, NOT NULL, CHECKs, defaults e índices únicos/parciais. Os FKs relevantes às escritas são adicionados explicitamente entre tabelas temporárias, pois LIKE não copia FKs. A preparação faz COMMIT somente dos objetos temporários e termina antes da primeira chamada de serviço. Não há transação externa aberta durante as chamadas: cada serviço executa seu BEGIN/COMMIT/ROLLBACK real, mantendo READ COMMITTED nas mutações e REPEATABLE READ READ ONLY nas leituras. Isso evita que um COMMIT interno encerre uma transação externa de fixtures e evita ignorar a configuração transacional, como ocorreria ao adaptar essas chamadas para savepoints de uma transação já iniciada.

O search_path da sessão é pg_temp, pg_catalog, sem public. A suíte confere a identidade OID de todas as relações usadas antes das chamadas e no encerramento. Depois da preparação, default_transaction_read_only=on protege a sessão: PostgreSQL permite DML e locks em tabelas temporárias existentes, mas rejeita escrita em tabelas públicas, inclusive se qualificada explicitamente. Nenhum serviço solicita READ WRITE; as verificações preparam também a confirmação do modo read-only da sessão. As falhas para comprovar atomicidade vêm de constraints reais adicionadas somente aos clones antes dessa proteção; não são mocks de persistência.

Cada falha dos serviços recebe o ROLLBACK real do Drizzle. O caso físico de constraint de ícone usa BEGIN, SAVEPOINT e ROLLBACK TO SAVEPOINT em conexão temporária, sem envolver chamadas de serviço nessa transação. O finally executa rollback defensivo e compara assinaturas de integridade dos registros públicos das 11 tabelas envolvidas; são hashes em memória, sem exportar registros ou criar backups. A guarda compartilhada libera/descarta o cliente em finally e fecha o pool, destruindo as tabelas temporárias também após falha de fixture, SQL ou asserção. Não há limpeza por DELETE em tabelas públicas.

### Matriz de cobertura preparada

Todos os cenários estão em backend/test/integration/refinamento03-creation.integration.test.ts, com um grupo e sete subtestes sequenciais:

| Subteste | Operação real e comprovação preparada |
| --- | --- |
| Identidade | mutate(create_event) com music e localização com espaços; SQL confirma valores persistidos; event e events retornam os mesmos dados normalizados. |
| Metadata opcional e legado | Criação real sem metadata, null explícito e localização branca; persistência e leitura de nulos; fixture de evento antigo omite as novas colunas e é lida pelo serviço. |
| Constraint do ícone | UPDATE direto apenas no clone, sem DTO, exige SQLSTATE 23514 e constraint ck_events_icon; rollback preserva o valor anterior. |
| Catálogo, replay e auditoria | mutate(create_experience) usa template ativo, persiste vínculo e nome oficial, projeta vr, confirma recibo completed e auditoria única; replay preserva todos os registros, inclusive após arquivamento do template. |
| Rejeições | Serviço rejeita template inexistente, arquivado e duplicado com kind específico; estado de eventos/experiências/estações/auditoria/recibos permanece idêntico. Corpo livre é rejeitado sem efeitos. |
| Estrutura e cardinalidade | Criação real de duas experiências vinculadas e estações; legado sem template preparado diretamente; leitura experiences após arquivamento retorna exatamente três experiências e quatro estações, associadas por UUID, ícones corretos e sem registros do outro evento. Leituras não escrevem. |
| Atomicidade | Constraints temporárias falham na auditoria e na conclusão do recibo após os efeitos anteriores; snapshot exige rollback completo, inclusive da reserva; nova solicitação válida pode utilizar a chave revertida. Logger observa BEGIN com os isolamentos reais, COMMIT e ROLLBACK. |

Os inserts diretos estão limitados à preparação de conta/sessão/Admin, templates, registros legados e às provas de constraints. Criação de novos eventos, experiências e estações, autorização, idempotência, auditoria e leituras administrativas passam pelo código real da aplicação. Não houve alteração em produção ou nos contratos Staff/Participante.

### Limites e próxima validação

Esta campanha comprovará persistência PostgreSQL e isolamento de sessão; não cobre concorrência entre sessões nem os triggers públicos não copiados por LIKE. Os FKs incluídos são os do caminho de escrita aqui exercitado; não se afirma reprodução integral do grafo de constraints de todas as tabelas públicas. A fixture de evento antigo simula a linha após a migration aditiva, não executa a migration nem comprova seu upgrade físico. As duas proteções (search_path restrito e transações read-only com escrita temporária) e os cenários ainda precisam ser executados no PostgreSQL local 18.6, após aplicação separadamente autorizada da 0013.

Após revisão e autorização de validação com Luna Medium: primeiro typecheck dos testes e lint, sem build. Preparar ambiente sem dotenv real, NODE_ENV=test, TSX_TSCONFIG_PATH=tsconfig.test.json, segredos JWT sintéticos e os TTLs STAFF_IDEMPOTENCY_TTL_SECONDS, PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS, ADMIN_IDEMPOTENCY_TTL_SECONDS e EVALUATION_IDEMPOTENCY_TTL_SECONDS. Na campanha física explicitamente autorizada, as três URLs DATABASE_URL, DATABASE_DIRECT_URL e EVENTS_TEST_DATABASE_URL devem ser idênticas e fornecidas de modo privado para 127.0.0.1:55432/arenago_roles_test, role arenago_roles_test; as guardas verificam identidade, privilégios, ausência de Admin público histórico, tabelas e migrations completas antes de qualquer fixture. Não aplicar migrations automaticamente.

Comando dirigido futuro em backend, com destinos dos reporters fora do repositório e captura do exit code real:

```powershell
node --import tsx --test --test-concurrency=1 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=tap --test-reporter-destination="$evidenceDir\T03-creation.tap.log" test/integration/refinamento03-creation.integration.test.ts
```

Devido ao ENOMEM histórico, preferir o executor PowerShell manual já aprovado, capturando stdout, stderr, duração e resultado dos sete subtestes mais o grupo, sem repetir campanhas anteriores. Confirmar SHA do cumulativo e manifesto dos 594 arquivos dist antes/depois. A preservação dos dados públicos é verificada por assinaturas dentro da suíte. Nenhum resultado físico é antecipado.

Mantidos os 236/236 unitários/HTTP informados pelo responsável na T03-V3.2, sem somar os 231 da campanha sobreposta. A instabilidade AUD-01/AUD-05 permanece pendência independente e não representa autorização Staff aprovada.

Verificação estática da entrega: sintaxe TypeScript por parser (sem typecheck), UTF-8, whitespace do conteúdo e aplicação direta do cumulativo na base 68b9941, reconstrução dos arquivos e reversibilidade conferidas. Não são resultados de execução da suíte. Os hashes dos 594 arquivos de dist correspondem integralmente ao manifesto local da campanha manual T03-V3.1. A rodada modifica somente esta documentação, a suíte de criação e o cumulativo; staging vazio, branch e HEAD preservados, .gitattributes não rastreado.

## T03.5 — interação frontend preparada

O fluxo de identidade já apresenta diretamente as opções de ícones; não existe botão separado para abrir seletor. A regressão de navegação ADMIN-05 foi ampliada para selecionar, trocar, remover e selecionar novamente um ícone, preencher localização, voltar de etapa, confirmar o payload normalizado e verificar que os controles de escolha desaparecem após criação. O teste do seletor foi ampliado para estados de carregamento, erro, nova tentativa e catálogo vazio. Validação de localização nula, branca, normalizada, 240/241 caracteres e ícone inválido permanece coberta na suíte de identidade. A suíte ADMIN-08.D já aprovada cobre rota ativa do wizard, ausência do campo livre, abertura do catálogo, templateId no POST e nome retornado pelo servidor. O seletor cobre filtro status=active, paginação e bloqueio de template já vinculado; setup e estrutura cobrem replay e recuperação de intenções.

Limitações da preparação: ainda faltam regressões renderizadas que comprovem visualmente o ícone padrão, sua alteração e remoção, o fallback de ícone legado ou desconhecido e a associação de ícones com múltiplas experiências e estações durante navegação. Também faltam interações específicas para remoção e valores brancos de localização e apresentação da mensagem de erro por limite excedido. A cobertura não está concluída integralmente. Nenhum teste foi executado nesta rodada; AUD-01/AUD-05 permanece pendência independente. Recomenda-se validar após completar essas lacunas: refinamento03Creation, adminEventSetup, adminEventTemplatePicker, adminEventStructure e os cenários administrativos de roleRoutingIntegration.

## T03.5.1 — lacunas de interação preparadas

Foram preparados três novos cenários renderizados em roleRoutingIntegration: estrutura com quatro experiências e duas estações distintas, e criação com localização removida vazia ou preenchida apenas com espaços. Os dois cenários de localização verificam campo sem maxLength, mensagem de 241 caracteres, bloqueio do POST, correção e payload com location null. O cenário de estrutura verifica propriedades dos componentes CatalogIcon, fallback gamepad para ausência ou chave desconhecida, tamanhos para estações, URL e corpo da criação vinculados ao UUID correto, e preservação após navegação. O cenário ADMIN-05 existente foi ampliado para confirmar componente e fallback do ícone padrão antes da seleção e após limpar.

As buscas dos novos campos e ícones usam AdminEventSetupScreen e exigem rota ativa e uma instância montada. A validação de localização normalizada e o limite de 240 também permanecem nas regressões da T03.5, junto com catálogo, replay e idempotência. As alterações não foram executadas; a preparação e os pressupostos dos mocks aguardam campanha dirigida com Luna Medium. Executar refinamento03Creation, adminEventSetup, adminEventTemplatePicker, adminEventStructure e os cenários administrativos de roleRoutingIntegration, em ambiente isolado e com logs. O fallback de chave desconhecida é defensivo; o contrato atual do backend fornece identificadores válidos ou nulos.

Preservados os 236/236 testes unitários/HTTP informados pelo responsável, os sete subtestes físicos preparados ainda não executados e a pendência independente AUD-01/AUD-05. Não somar campanhas sobrepostas nem considerar aprovadas as regressões novas.

## T03-R4 — correção dirigida e revalidação ADMIN-05

A campanha T03-V3.3 executou 154 testes nos cinco arquivos frontend: 153 aprovados, 1 reprovado, sem skips, cancelamentos ou TODO, exit code 1. TAP: 128206,0 ms; processo: 128276,9 ms. Por arquivo: adminEventSetup 17/17, adminEventStructure 21/21, adminEventTemplatePicker 3/3, refinamento03Creation 2/2 e roleRoutingIntegration 110/111. Evidências completas: %TEMP%/arenago-ref03-t03v33-f7d7b0b6acbb497eaddb308e5b51270d.

A falha foi no ADMIN-05, roleRoutingIntegration.test.cjs:1148. Depois de avançar da etapa de identidade e retornar, o teste esperava o texto bruto “  Arena A  ”, enquanto o campo mostrava “Arena A”. A inspeção confirmou que next aplica eventIdentity ao formulário ao validar e avançar, e eventIdentity remove espaços externos da localização. A divergência era a expectativa de exibição do rascunho: a normalização aprovada mantém o conteúdo significativo e canonicaliza espaços externos. A asserção foi mantida e ajustada para esperar “Arena A”; as asserções posteriores de navegação, criação, payload iconKey/location e imutabilidade da identidade após a criação permanecem no teste.

Resultados relacionados observados na T03-V3.3: o teste renderizado de ícones de múltiplas experiências, estações, fallback legado/desconhecido, associação e navegação passou (caso REF03 no fim de roleRoutingIntegration). Os cenários renderizados de localização vazia e somente espaços passaram, incluindo limite de 241 caracteres, mensagem, bloqueio de POST e payload nulo. As regressões do seletor do catálogo e os casos básicos de identidade também passaram. No ADMIN-05, os checks renderizados do ícone padrão, seleção e remoção ocorreram antes da asserção que falhou; o restante desse caso não foi executado pela interrupção causada pela falha.

Verificações estáticas da T03-V3.3: typecheck de produção exit 0 (6,87 s), typecheck dos testes exit 0 (11,56 s; inclui a integração de criação REF03), ESLint backend exit 0 (9,64 s) e node --check aprovado para 12/12 arquivos JavaScript/CJS alterados. O app não possui script próprio de lint/typecheck. Drizzle check permanece aprovado na T03-V3.1 e não foi repetido. O cenário AUD-01/AUD-05 passou nesta campanha, mas a instabilidade histórica observada tanto na base como no checkout continua sendo uma pendência independente e não é considerada definitivamente resolvida.

O cumulativo permaneceu com SHA-256 6D8ADAB41644224AD351C929BBB0D22B4501492643A7A69600EFF24F25EF4E62 durante essa validação. O manifesto dos 594 arquivos de backend/dist antes/depois foi idêntico, SHA-256 do manifesto DBDA640DEF0502D2D928C1B7A3A749456677BD2F1937DFA716ECB86953613683. Logs da campanha e verificações em %TEMP%/arenago-ref03-t03v33-f7d7b0b6acbb497eaddb308e5b51270d.

A revalidação T03-R4 executou exclusivamente o ADMIN-05 afetado, filtrado pelo nome completo: 1/1 aprovado, sem falhas, skips, cancelamentos ou TODO, exit code 0; TAP 2275,0824 ms e processo 2353,3535 ms. O cenário completo alcançou as asserções que não tinham sido executadas na campanha anterior, incluindo navegação, payload final normalizado (`iconKey: music`, `location: Arena A`) e bloqueio dos controles de identidade após a criação. `node --check app/tests/roleRoutingIntegration.test.cjs` e `git diff --check` também passaram, exit 0. Logs spec, TAP, stderr e metadados da execução estão em %TEMP%/arenago-ref03-t03v33-f7d7b0b6acbb497eaddb308e5b51270d. Esta revalidação dirigida é registrada separadamente e não é somada aos 154 testes da T03-V3.3.

A T03 permanece aberta: ainda faltam aplicação local da migration 0013, integração física posterior e build oficial. Não houve acesso ao PostgreSQL/Neon nem execução de build nesta rodada. A instabilidade histórica AUD-01/AUD-05 continua pendência independente, embora o caso tenha passado na T03-V3.3.

## T03-V5 — build oficial e encerramento técnico

O operador informou a aplicação manual e exclusiva da migration 0013 no PostgreSQL local dedicado `127.0.0.1:55432/arenago_roles_test`, role `arenago_roles_test`. O preflight confirmou identidade, owners, privilégios e histórico inicial 12/12; ao final, o journal ficou em 13/13 com hashes e timestamps correspondentes. Foram conferidos `events.icon_key varchar(32)` e `events.location varchar(240)`, ambos anuláveis e sem default, e a constraint `ck_events_icon` validada com os doze identificadores permitidos. O banco não continha eventos. Assim, a execução confirma a estrutura e o histórico da migration, mas não constitui prova física de upgrade de registros históricos existentes. Evidências fornecidas pelo operador: %TEMP%/arenago-ref03-t03v41-ko0uyj. Exit code geral 0. A migration não foi aplicada ao Neon.

A integração física `backend/test/integration/refinamento03-creation.integration.test.ts` foi executada manualmente após a migration: preflight exit 0 em 268,6 ms; campanha exit 0 em 4788,2 ms; TAP 4712,5072 ms; 8/8 aprovados, 0 falhas, skips, cancelamentos ou TODOs. Os oito resultados TAP correspondem ao grupo principal e sete cenários: identidade; metadata opcional e legado; constraint de ícone; catálogo, replay e auditoria; rejeições; estrutura e cardinalidade; atomicidade e rollback. Evidências fornecidas: %TEMP%/arenago-ref03-t03v42-zpkLVS. Essa suíte não comprova concorrência entre sessões nem cobre integralmente os triggers das tabelas públicas.

O build oficial foi executado pelo Codex no diretório `backend` com `npm.cmd run build`, por meio de `cmd.exe /d /s /c npm.cmd run build`. Exit code real 0; duração 11840,1 ms. Stdout: `> arenago-backend@0.1.0 build` e `> nest build`; stderr vazio. O manifesto antes do build registrou 594 arquivos e o manifesto depois também 594: 14 arquivos tiveram hashes diferentes após a regeneração oficial, sem arquivos adicionados ou removidos. Os manifestos CSV antes/depois e os logs completos estão em %TEMP%/arenago-ref03-t03v5-6bc94b617a084756ac9f43f259265299. A geração de `backend/dist` foi consequência autorizada do build; os artefatos permanecem ignorados pelo Git e não integram o cumulativo.

### Consolidação final sem sobreposição

| Validação | Resultado registrado | Proveniência e contabilização |
| --- | --- | --- |
| Backend unitário e HTTP | 236/236 aprovados | Execução manual do operador; não repetida nesta T03-V5. |
| Frontend completo dirigido T03-V3.3 | 153/154 aprovados | Cinco arquivos; exit 1. Mantém-se o resultado histórico original, sem substituí-lo pelo caso isolado. |
| Frontend ADMIN-05 após correção R4 | 1/1 aprovado | Revalidação isolada; registrada separadamente, não somada aos 154. |
| Typecheck de produção e testes, ESLint backend | Aprovados, exit 0 | T03-V3.3; não repetidos nesta T03-V5. |
| Sintaxe JavaScript/CJS | 12/12 aprovados | `node --check`, T03-V3.3. |
| Drizzle check | Aprovado, exit 0 | T03-V3.1; a migration 0013 não exigiu repetir essa verificação nesta campanha. |
| Migration local 0013 | Histórico 13/13; exit 0 | Execução manual do operador, PostgreSQL local vazio de eventos. |
| Integração PostgreSQL de criação | 8/8 aprovados; exit 0 | Execução manual do operador após aplicação da 0013. |
| Build oficial Nest | Exit 0 | Execução desta T03-V5; 11840,1 ms. |

Os resultados não são somados entre campanhas sobrepostas. A instabilidade AUD-01/AUD-05 passou na T03-V3.3, mas permanece uma pendência independente já observada na base e no checkout e não é declarada definitivamente resolvida.

### Estado funcional e limites

A T03 fica tecnicamente concluída após o build aprovado. O fluxo permite ícone opcional para o evento, localização física opcional normalizada, ícones de catálogo associados às experiências na etapa de estações e criação de novas experiências somente por `templateId` de catálogo disponível. Fotografias, uploads, URLs de imagem, armazenamento externo e dependências relacionadas a imagens foram removidos do escopo; essa decisão também se aplica ao futuro gerenciamento de eventos.

A migration é aditiva, sem backfill: eventos sem metadata mantêm valores nulos; experiências legadas sem template continuam legíveis e operacionais; templates arquivados não originam novas experiências, enquanto vínculos persistidos continuam disponíveis. As garantias de idempotência, replay, auditoria, autorização e rollback foram preservadas. Não houve mudanças em Staff ou Participante, nas fórmulas do BI nem na T02.

Limitações remanescentes: como o banco local estava vazio de eventos, não foi exercitado upgrade de linhas históricas com a migration 0013. A integração preparada também não prova concorrência entre sessões nem reproduz integralmente todos os triggers públicos. A pendência intermitente AUD-01/AUD-05 é independente. Não foi acessado PostgreSQL nesta tarefa; os resultados físicos acima são exclusivamente os informados pelo operador. Não foram executados novos testes nesta T03-V5, nem migrations adicionais, commit, push ou deploy. A T04 não foi iniciada.


## T04.1 — gerenciamento integrado preparado (ajustes 09–11)

Estado: implementação e regressões preparadas; validações automatizadas e homologação ainda pendentes. Base develop/68b9941f7fe586553b21f0775cec57b32d3147bc, staging vazio. Preflight confirmou cumulativo 1CEF155DD7DF461B951B29B87E8B485A6FD67BBE08EF0A5A732E96EC1E5B7B3F e os 594 artefatos com manifesto SHA-256 214C15E160FA2394A1CCFBC68ECF25C07E0F1811928B22FAECAB8B8925BD98A4. A T02 e T03 continuam encerradas nos marcos registrados acima; seus resultados não são repetidos ou somados.

### Arquitetura e contratos

AdminEventManagementInfoScreen encaminha a área schedule a AdminEventSettingsScreen e a área experiences a AdminStructureScreen; ambos continuam no navegador administrativo existente. AdminLiveScreen já recebe refreshControl e o entrega ao ScrollView. Foram reutilizados o seletor AdminEventTemplatePicker, CatalogIcon/catalogIcons, createStructureFlow, o mapa de intenções estruturais e o PATCH administrativo existente.

O PATCH /api/v1/admin/events/:eventId (update_event) aceita name opcional e, aditivamente, iconKey e location opcionais. Exige ao menos um campo editável. Campo omitido não integra SET nem altera seu valor; null remove a metadata; branco de localização normaliza a null; texto é normalizado e validado pelo DTO de até 240 caracteres Unicode. Ícones usam o enum existente dos doze identificadores. Clientes anteriores com somente name conservam metadata e o fingerprint anterior: não há defaults novos inseridos no payload normalizado. A auditoria before/after inclui somente campos solicitados. Nenhuma nova migration é necessária: usa as colunas da 0013.

A mutação mantém evento FOR UPDATE, autorização e segundo fator, reserva/validação de idempotência, READ COMMITTED, relógio único, auditoria e conclusão do recibo na mesma transação. Comparação com os campos atuais reconhece no-op sem UPDATE, updated_at ou auditoria; replay não repete efeitos. Alterações efetivas continuam bloqueadas pelos predicados existentes de histórico e término; não se ampliou permissão de edição. O no-op autorizado conserva a semântica anterior. Name, horário, fechamento e fila externa continuam com seus contratos específicos.

A tela de informações permite visualizar, escolher/remover ícone e editar/remover localização. As opções vêm de catalogIcons; a validação frontend reutiliza eventIdentity. Após falha de metadata, mantém rascunho. Resultados incertos mantêm chave e payload originais em memória por cliente, identidade/sessão e evento, inclusive ao reabrir a tela; apenas repetição explícita envia novamente. Recusa definitiva permite correção; troca de identidade não expõe a intenção antiga. Essa memória não é persistência durável após encerramento do processo. As proteções existentes de geração, foco e escopo evitam publicação de respostas antigas.

### Catálogo e atualização

Adicionar experiência agora abre exclusivamente o seletor existente. Foi removida a ação redundante paralela de seleção; a criação não oferece campo livre e usa templateId pelo coordenador já existente. A renomeação de experiências permanece disponível sob as regras anteriores, inclusive para legados. Não se sincronizam nomes com o catálogo. Templates arquivados são recusados pelo backend; já vinculados ficam bloqueados pelo seletor. Experiências e estações exibem CatalogIcon, com fallback existente para legado/chave desconhecida. As intenções antigas sem templateId continuam preservadas para conferência e não são convertidas ou reenviadas.

O RefreshControl permanece montado desde a primeira renderização no AdminLiveScreen. A chave variável do contêiner foi removida. createStructureFlow distingue loading inicial, refreshing por gesto e releitura pós-mutação. Um lock de leitura impede GETs duplicados e mutações durante refresh; busy bloqueia gestos durante escritas. Snapshot anterior, editor, seleção e intenções são preservados no refresh; falhas transitórias conservam dados e bloqueiam novas mutações até leitura bem-sucedida. 401/403 removem conteúdo protegido; 404 ou resposta inválida não mantêm recurso como confirmado. Geração e foco invalidam respostas antigas após blur/desmontagem/troca de escopo. O gesto permite recuperação sem recriar a tela; Tentar novamente permanece para leitura inicial indisponível. Não houve expansão do gesto a outras telas.

### Matriz de cobertura preparada (não executada)

| Requisito | Suíte e cenário |
| --- | --- |
| Ícone/localização, null, omissão, limites, contrato antigo e fingerprint | admin-configuration.test.ts: REF03 T04 metadata distingue omissão; três variantes de update; HTTP correspondente em admin-configuration-http.test.ts. |
| Locks, autorização, segundo fator, fase, histórico, no-op, auditoria, replay e rollback | admin-configuration.test.ts: novas variantes metadata, mais cenários transacionais anteriores preservados. |
| Persistência real, leitura, preservação por cliente antigo, auditoria, replay/no-op e rollback | refinamento03-creation.integration.test.ts: subteste REF03 T04 adicionado à mesma infraestrutura temporária e protegida. Não executado; a aprovação anterior 8/8 refere-se à versão T03. |
| Edição renderizada, seleção/remoção, payload, falha, reabertura e repetição com chave original | roleRoutingIntegration.test.cjs: REF03 T04 informações edita e remove metadata. |
| Gesto renderizado, contêiner estável, rascunho, fallback, recuperação e bloqueio em POST | roleRoutingIntegration.test.cjs: REF03 T04 estrutura mantém contêiner. |
| Rota ativa, catálogo exclusivo, templateId, vínculo duplicado e legado com estações/ícones | roleRoutingIntegration.test.cjs: REF03 T04 gestão cria somente por catálogo; regressões existentes do seletor reutilizadas para vazio, loading, erro, retry e autorização. |
| Deduplicação de leitura, snapshot, falha e resposta após perda de foco | adminEventStructure.test.cjs: REF03 T04 refresh deduplica; cenários anteriores de identidade, evento, replay e operações concorrentes preservados. |

As duas expectativas de botão Atualizar na estrutura foram adaptadas para gesto. A regressão de erro distingue 404 de falha transitória; não remove as verificações de recuperação. O teste anterior de navegação a partir de Adicionar experiência agora fecha o seletor antes de sair. Staff/Participante não foram alterados; AUD-01/AUD-05 continua pendência independente. Fotografias seguem fora do escopo.

### Arquivos e próxima validação

Produção nesta T04.1: app/screens/admin/AdminEventSettingsScreen.js, AdminStructureScreen.js, adminStructureFlow.js; app/services/adminEventsService.js; backend/src/events/admin-configuration.dto.ts, admin-configuration.mutation.ts e admin-configuration.service.ts. Testes: app/tests/adminEventStructure.test.cjs, roleRoutingIntegration.test.cjs; backend/test/unit/admin-configuration.test.ts, admin-configuration-http.test.ts; backend/test/integration/refinamento03-creation.integration.test.ts. Além deles, relatório e cumulativo. Não foram alterados schema, migrations, BI, Staff ou Participante nesta rodada.

Campanha futura com Luna Medium e autorização: frontend adminEventStructure, roleRoutingIntegration, adminEventTemplatePicker e adminEventSetup; backend admin-configuration unitário/HTTP e refinamento03-creation unitário, com concorrência 1, ambiente sintético sem dotenv real e os quatro TTLs. Executar typechecks de produção/testes e ESLint sem emissão nem incremental. A integração física ampliada requer autorização separada para o banco local dedicado, 0013 já aplicada e guardas integrais; reutiliza pool de uma conexão, clones temporários, read-only, transações reais e assinaturas públicas. Não comprova concorrência entre sessões nem todos os triggers públicos. Build e homologação devem ser autorizados em etapa posterior.

Nesta rodada houve somente inspeção estática e parsers sintáticos, sem testes, typecheck, lint, build, banco, migrations ou escrita Git. A aplicação direta, reconstrução e reversibilidade do cumulativo são conferidas em árvore temporária sobre a base; UTF-8 e whitespace do conteúdo são conferidos. O dist permanece fora do patch e seu manifesto inicial é preservado. A T04 não está concluída antes das validações efetivas.

## T04-R1 — adequação das regressões frontend

A T04-V1 executou 158 testes frontend: 155 passaram, três falharam, exit 1, 143,238 s. Evidências: %TEMP%/arenago-ref03-t04v1-eef3dc7ca3d74c3780edaabe01dd7baf. O cenário Staff AUD-01 + AUD-05 passou nessa execução; a intermitência anteriormente observada na base e no checkout permanece pendência independente.

O responsável informou a execução manual T04-V1.1 dos oito arquivos backend, em ambiente sintético: 248/248, zero falhas, skips, cancelamentos e TODO, exit 0, TAP 14825,5587 ms e processo 14912,7 ms; evidências %TEMP%/arenago-ref03-t04v11-JY7CKL. A tentativa anterior no Codex foi bloqueada por ENOMEM na inicialização do tsx. Typechecks de produção e testes, ESLint e 15 verificações node --check passaram na T04-V1. Não somar campanhas sobrepostas.

A primeira falha ocorria porque a leitura em andamento impede save: o cenário agora confirma que a escrita concorrente é recusada, conclui a leitura, executa uma única escrita e mantém a asserção de readiness false. A proteção de resposta antiga após perda de foco permanece em cenário separado; essa adaptação não comprova concorrência de escrita e leitura simultâneas, que o fluxo bloqueia. A guarda impede operações com snapshot em atualização; carregamento inicial também impede escrita por falta de dados. Nenhuma correção de produção foi feita.

No ADMIN-08.D a gestão passou a abrir o seletor pelo botão Adicionar experiência; o cenário confirma a rota e a instância administrativa antes de interagir. O wizard mantém seu botão próprio e as verificações de catálogo, templateId e navegação. No refresh renderizado, SettingsField troca TextInput por View somente leitura enquanto locked; o teste verifica Draft nessa View da tela ativa durante a leitura e novamente no TextInput após recuperação. A identidade do ScrollView, bloqueio da escrita, snapshot e demais verificações permanecem. Essas alterações de teste não foram executadas; as falhas ainda exigem revalidação.

Campanha recomendada com Luna Medium e autorização: executar integralmente app/tests/adminEventStructure.test.cjs e app/tests/roleRoutingIntegration.test.cjs, concorrência 1, ambiente sintético e captura spec/TAP. Avaliar especialmente o fluxo do seletor, preservação do rascunho, requisições duplicadas, respostas obsoletas e asserções após os pontos anteriormente não alcançados. A integração PostgreSQL e o build oficial da T04 continuam pendentes de autorização e execução próprias.

## T04-R2 — auditoria e correção das regressões administrativas

T04-V2: 135 testes, 132 aprovados e três falhas, exit 1; duração TAP 138963,3573 ms e processo 139067,3098 ms. O registro anterior que descreveu a última falha como contagem de leituras estava incorreto: linha 6834 contou POSTs globais, sem distinguir o endpoint ou o momento das chamadas; os logs não identificam os dois endpoints. Os três GETs por gesto são event, experiences e readiness, iniciados por refresh com Promise.allSettled; o teste chegou a comprovar apenas três GETs para dois gestos enquanto a resposta experiences estava pendente. A asserção de POST agora usa baseline e endpoint exato da estação, preservando o bloqueio de duplicidade. O fluxo ainda precisa de revalidação; não há evidência nesta falha de GET duplicado.

A gestão abre AdminEventManagementInfo com area experiences e renderiza AdminStructureScreen dentro dessa rota; não existe rota AdminEventStructure nesse navegador. Corrigida a asserção de rota e mantida a verificação da instância, interação com Adicionar experiência e as verificações posteriores do wizard e templateId. Não houve alteração de produção.

Comparação dos TAPs: V1 contém 158 casos, V2 135; as três suítes omitidas em V2 somam 23 casos, não 22. O resultado por arquivo de V1 relatado anteriormente estava incorreto: adminEventSetup tem 18 casos, não 17; os dois arquivos selecionados somavam 135, não 136. O cenário de readiness foi renomeado na R1; a comparação dos nomes não identifica outra remoção nos dois arquivos. A verificação anterior de sobreposição foi substituída pelo teste de bloqueio de escrita e teste separado de invalidação de foco; a proteção sob escrita/leitura simultânea deixou de ser coberta porque a guarda impede esse estado.

Os arquivos A-tap.log, A-stdout.log, A-stderr.log e A-result.json da T04-V1 e V2-tap.log, V2-stdout.log, V2-stderr.log e V2-result.json da T04-V2 permanecem em %TEMP%/arenago-ref03-t04v1-eef3dc7ca3d74c3780edaabe01dd7baf. A primeira tentativa V2 falhou ao carregar tsx e seus arquivos foram sobrescritos pela execução corrigida; esse registro inicial não está disponível integralmente. T04-V1 processo 143238,4322 ms e TAP 143109,3667 ms. Staff AUD-01/AUD-05 voltou a falhar na ocultação nominal e permanece pendência independente a investigar antes da publicação.

Não foram executados testes nesta R2. Revalidar os dois arquivos frontend integralmente com Luna Medium, concorrência 1, logs spec e TAP; preservar 248/248 backend informados pelo operador sem somar campanhas. A correção administrativa não é declarada aprovada antes da execução.

## T04-V4 — validação física, build e encerramento técnico

### Evidência da T04-V2.1

A campanha dos dois arquivos administrativos executou 135 testes: 134 aprovados, 1 reprovado, sem skips, cancelamentos ou TODO. Exit code 1; TAP 114819 ms e processo 114908 ms. Por arquivo: adminEventStructure 22/22; roleRoutingIntegration 112/113. A única falha foi AUD-01/AUD-05, ocultação nominal após perda de autorização. Todas as regressões administrativas passaram: ADMIN-08.D, navegação e seletor, rascunho renderizado, RefreshControl e identidade do ScrollView, deduplicação dos GETs, resposta após erro e mutação posterior. A contagem de POST foi restrita ao endpoint de estações e baseline anterior; a operação executou um POST. A origem histórica da contagem global duplicada anterior não é comprovável. Evidências completas: %TEMP%/arenago-ref03-t04v21-e508c15fb6174e92a9d2aee3ab43df73. A pendência Staff não foi alterada e exige REF03-STAFF-R1 antes da publicação.

A auditoria dos TAPs corrigiu o total reportado inicialmente: adminEventSetup executou 18 casos, não 17. Os três arquivos não incluídos nas campanhas V2/V2.1 totalizam 23; os dois arquivos dirigidos contêm 135. O cenário de readiness da T04-R1 foi renomeado e substitui o teste antigo que tentava mutar enquanto uma leitura impedia escrita. A comparação de nomes não encontrou outra remoção nos arquivos dirigidos. Os logs A da V1 e V2 da V2 foram preservados no diretório acima; uma invocação inicial V2 sem loader teve os arquivos sobrescritos e não possui evidência integral.

### T04-V3.2 — PostgreSQL local

O responsável executou manualmente preflight e integração em 127.0.0.1:55432/arenago_roles_test, role arenago_roles_test. Preflight exit 0 (320,1 ms); 13/13 migrations; integração exit 0 (5651,2 ms), TAP 5575,8717 ms, 9/9, sem falhas, skips, cancelamentos ou TODO. Evidências: %TEMP%/arenago-ref03-t04v32-zBnZ4F. A execução física compreendeu um grupo principal com oito subtestes. O cenário T04 "edição persiste metadata, omissão preserva, replay/no-op e falhas revertem" verificou persistência física de iconKey/location normalizados, preservação por omissão, remoção por null, replay e no-op sem nova escrita/auditoria, compatibilidade de cliente anterior, rename mantendo metadata e rollback físico em falha de auditoria/conclusão. Os demais cenários comprovaram leitura de metadata e eventos legados, constraint de ícone inválido, vínculo de catálogo, replay/auditoria, rejeições sem escrita parcial, estrutura legada, templates arquivados, múltiplas estações e escopo. Isso não demonstra concorrência entre sessões nem todos os triggers públicos. As tentativas V3 e V3.1 pararam antes do preflight por representação/interpretação dos manifestos, sem constituir falha funcional; evidências %TEMP%/arenago-ref03-t04v3-jfvX3x e %TEMP%/arenago-ref03-t04v31-jbVekT.

A comparação autenticada feita antes do build utilizou o CSV histórico T03-V5 (%TEMP%/arenago-ref03-t03v5-6bc94b617a084756ac9f43f259265299/dist-after.csv; SHA-256 214C15E160FA2394A1CCFBC68ECF25C07E0F1811928B22FAECAB8B8925BD98A4) e encontrou os mesmos 594 caminhos e hashes no dist anterior. O manifesto manual sem aspas/BOM/CRLF tinha SHA-256 804EF254B0D06571B3B899CF57D3A4D54B2822665F3BA139999EBD260A154A3D; as representações diferem, os registros individuais coincidem.

### Build oficial

Executado no diretório backend: `npm.cmd run build` (script `nest build`). Exit code 0, 8668,0043 ms; stdout contém somente os comandos oficiais, stderr vazio. Dist: 594 arquivos antes e depois; 8 modificados, 0 adicionados e 0 removidos. Manifesto CSV posterior, com cabeçalho path,sha256, UTF-8 BOM e CRLF: %TEMP%/arenago-ref03-t04v4-bc20596e7b1447109569802627adee32/dist-after.csv, SHA-256 CD66CEDF32DD03E7F11FEC58330C08B387F5926BCD333B9B2CC09479EDA82A65. Logs e manifesto anterior estão na mesma pasta. Dist permanece ignorado e fora do cumulativo.

### Encerramento T04

Os ajustes 09, 10 e 11 estão tecnicamente implementados. O ajuste 09 edita ícone/localização opcionais com omissão preservando valores, null removendo-os e clientes anteriores compatíveis. O ajuste 10 limita novas experiências ao catálogo, mostra ícones e preserva legados, renomeação e estações. O ajuste 11 integra pull-to-refresh persistente com leituras deduplicadas, bloqueio de escrita concorrente, formulário preservado e descarte por escopo/foco. Nenhuma migration adicional foi necessária além da migration 0013 da T03. Fotografias, uploads, URLs e armazenamento externo permanecem fora do escopo.

Validações consolidadas sem somar campanhas sobrepostas: backend unitário/HTTP 248/248 (execução manual do responsável); frontend T04-V1 155/158 (exit 1); frontend T04-V2 132/135 (exit 1); T04-V2.1 134/135 (exit 1); typechecks, ESLint e sintaxe JS/CJS aprovados; PostgreSQL local 9/9; build oficial exit 0. Aprovação administrativa frontend observada na V2.1, com uma falha independente de Staff. T04 está tecnicamente encerrada quanto aos ajustes administrativos e build, mas a publicação permanece bloqueada pela investigação REF03-STAFF-R1, que deve tratar o risco de exposição nominal após revogação de acesso.

Limitações: recuperação de metadata dura somente enquanto o processo do app permanece ativo; recuperação após encerramento não comprovada. A integração não cobre concorrência entre sessões ou todos os triggers públicos. Homologação Expo pendente. Migration 0013 ainda pendente no Neon. Histórico visual e ajustes restantes do BI individual continuam pendentes e fora da T04. Não iniciar essas tarefas automaticamente.

## REF03-STAFF-R1 — AUD-01/AUD-05: diagnóstico e regressões determinísticas

> Atualização de estado: as frases de pendência desta seção documentam o estado ao fim da preparação R1. A validação posterior e o encerramento técnico da pendência automatizada estão registrados na seção REF03-STAFF-V1 ao final deste relatório.

Estado registrado ao final da preparação R1: instrumentação e regressões preparadas; validação funcional e investigação de intermitência residual pendentes naquele momento. A validação posterior e seu estado conclusivo estão na seção REF03-STAFF-V1 ao final deste relatório. T02, T03 e T04 preservam seus fechamentos técnicos. A R1 não executou testes, lint, typecheck, build, banco ou escrita no Git.

### Preflight e histórico

Confirmados develop/68b9941f7fe586553b21f0775cec57b32d3147bc, staging vazio e .gitattributes não rastreado. O cumulativo inicial tinha SHA-256 F2DD0BAB85D1CD06683D94E1E65EE186AF0BF569E3B3C13ED4B44542ACC63F2F. Autenticado o CSV dist-after.csv da T04-V4, SHA-256 CD66CEDF32DD03E7F11FEC58330C08B387F5926BCD333B9B2CC09479EDA82A65; os 594 caminhos/hashes individuais coincidem com o dist, sem adicionados/removidos. Não houve acesso a ambiente .env real.

A falha foi observada na base e no checkout, sem causalidade demonstrada no A/B de harness/teste da T03-V2.1/V2.2. Passou na T03-V3.3 e T04-V1; falhou na T04-V2 e V2.1. Os logs recentes da V2.1 registram a falha na Parte B do AUD-01/AUD-05, na asserção de ocultação nominal após a resposta 404 de /stations. Não foram repetidas comparações nem campanhas nesta tarefa.

### Fluxo e contrato de segurança

StaffEventDashboard mantém createStaffDashboardStore, contexto userId/eventId/epoch/revision e snapshots. O painel consulta estações, experiências e resumo de entrada; a subtela StaffEntryControlRealScreen mantém createStaffEntryStore com contexto adicional sessionId e nomes vindos de GET /staff/events/:eventId/entry-control. Os nomes ficam em snapshot.data.waiting e pendingCall, exibidos por StaffEntrySections. O backend fornece autorização por evento; a role global e o contexto de identidade também condicionam o carregamento.

Em /stations, HTTP 401 é sessão inválida, 403/404 significam acesso indisponível conforme o contrato do painel. staffDashboardService.denied incrementa as gerações de todos os domínios, trava acesso, limpa stations, experiences, entry e queue e publica o snapshot. StaffEventsNavigator calcula accessLost e o fornece à subtela. StaffEntryControlRealScreen oculta imediatamente o conteúdo protegido nessa renderização; seus efeitos invalidam diálogos, busy e contexto do store, que apaga data. isEventCurrent consulta também isAccessLocked do store pai, bloqueando retorno antigo antes mesmo de nova publicação React. O store filho exige geração/contexto de leitura válidos para aceitar sucessos. A intenção dispatching persistida conserva somente os dados necessários à recuperação; não deve ser apagada com resultado incerto. As refs de diálogo/busy e callbacks antigos também deixam de autorizar operações. A desmontagem ou mudança de evento/identidade limpa o contexto. Respostas em closures de requisições pendentes não são dados confirmados nem podem repovoar os stores sem essas guardas.

Falha de rede ou timeout não equivale a recusa de autorização. O cliente só pode reagir à evidência recebida e processada: timeout não prova revogação remota. Recuperação exige nova leitura válida, respeitando barreiras existentes. Polling de 5s, eventos de 60s e hierarquia estável do RefreshControl permanecem preservados.

### Sequência causal identificada no teste

A Parte B armava uma promise pendente para /stations e em seguida executava await appPanelRevoke.pullRefresh(). StaffLiveScreen.refresh aguarda registration.run; o registro do painel devolve store.refreshPanel, que espera Promise.all das três leituras. A fixture só resolvia o 404 depois desse await. Logo, a leitura simulada ficava esperando uma liberação que o próprio teste havia colocado depois da sua conclusão. O único término intermediário vinha do timeout HTTP real (10000 ms). A duração de cerca de 11–12 segundos do cenário é compatível com essa espera, mas os logs não contêm uma trilha temporal de cada request para atribuir a ordem exata de todas as execuções históricas.

httpClient usa Promise.race e marca didTimeout; fetch resolvendo depois disso não entrega o 404 ao chamador já encerrado. O painel trata timeout como rede/stale, conserva dados sob autorização anteriormente válida e pode voltar a consultar por polling; se outra consulta ainda compartilhar a promise da fixture, o 404 tardio pode então ser observado por ela. O desfecho depende da ordem dos timers, dos renders e da navegação. A asserção antiga inferia reconhecimento do 404 apenas por ter resolvido a promise do transporte, mesmo quando a requisição original já havia expirado. O setTimeout(0) não era barreira de processamento da autorização.

Classificação registrada na entrega R1: defeito comprovado na ordem de sincronização da fixture. A inspeção não demonstrou violação de produção após reconhecimento efetivo de recusa. Naquele momento, ainda não se podia afirmar que as regressões determinísticas resolveriam a pendência. A execução posterior está descrita em REF03-STAFF-V1. Não se afirma que toda falha histórica teve exclusivamente essa causa; regressão que revele nomes após accessLocked reconhecido deve ser tratada como defeito funcional de autorização.

### Alterações e cobertura preparada

Nenhum arquivo de produção foi alterado. Em roleRoutingIntegration.test.cjs, o cenário original AUD-01/AUD-05 foi preservado, inclusive Parte A, callback antigo, asserção de segurança global e persistência dispatching. Na Parte B, timers de polling/timeout são controlados pelo mecanismo manual existente, sem avanços arbitrários. O gesto é iniciado sem aguardar a resposta pendente; uma promise de início confirma o envio. O teste abre o Controle de Entrada, confirma Ana na instância real dentro de StaffEventHome e mantém um GET nominal antigo pendente. Libera o 404 de estações e aguarda a promise do gesto; só então exige accessLocked no coordenador, limpeza dos dados no pai/filho e ocultação renderizada. Depois libera o sucesso nominal antigo e exige que ele não restaure o nome. Finalização libera e aguarda os voos controlados antes de desmontar.

Um observador opt-in das fábricas reais de stores foi acrescentado apenas ao harness local dessa suíte. Ele devolve os mesmos stores e não muda métodos, respostas ou temporização. O helper de busca exige StaffEventHome e uma única StaffEntryControlRealScreen montada. Outros perfis não usam o observador; nenhuma produção compartilhada, Staff ou Participante foi alterada.

httpClientTimeout.test.cjs ganhou dois cenários controlando a entrega de 404 antes/depois do timeout: código 404 é entregue se a resposta chegar em tempo; após timeout permanece um único erro de timeout, sem reclassificação tardia. staffEntryControl.test.cjs ganhou dois cenários (403/404) de nome inicialmente válido, recusa, limpeza, sucesso antigo descartado, nova leitura autorizada e contexto null durante uma resposta pendente. As suítes existentes staffDashboard, staffEntryControlScreen e roleRoutingIntegration já cobrem troca de evento/identidade, contexto, perda de foco, falhas transitórias, revalidação parcial e recuperação; são reutilizadas, não consideradas reexecutadas nesta rodada.

### Validação posterior com Luna Medium

Primeiro executar as regressões STAFF-R1 e o AUD-01/AUD-05 por nome completo, com concorrência 1, spec/TAP, stdout/stderr e limite externo de duração. Repetir o cenário AUD-01/AUD-05 cinco vezes em processos separados, registrando cada execução sem somá-las a campanhas funcionais. O principal critério é cumprir as barreiras de reconhecimento/limpeza/resposta tardia, não a mera ausência de falha em repetições.

Depois executar integralmente os arquivos abaixo uma vez, sem filtros e sem contar novamente os casos isolados: tests/httpClientTimeout.test.cjs, tests/staffEntryControl.test.cjs, tests/staffDashboard.test.cjs, tests/staffEntryControlScreen.test.cjs, tests/staffPolling.test.cjs, tests/refinamento02StaffRefresh.test.cjs e tests/roleRoutingIntegration.test.cjs. Usar app como cwd, node --test --test-concurrency=1, ambiente sintético e sem loader tsx. Rodar node --check nos três arquivos alterados e git diff --check. Nenhuma campanha backend/PostgreSQL ou build é necessária para esta correção de instrumentação. Se os checks de limpeza/renderização falharem com recusa reconhecida, interromper e investigar produção com Sol/Astra; não ajustar expectativas.

Limitações registradas na entrega R1: a correção ainda não havia sido executada, não eliminava logicamente outros defeitos de autorização e não constituía homologação nativa. As evidências históricas não permitem reconstruir retroativamente cada timeout/poll; os novos testes controlam explicitamente essas condições. O estado posterior da validação e do bloqueio específico está registrado a seguir. Resultados administrativos, limites de recuperação em memória, cobertura física, migration 0013 pendente no Neon e homologação Expo permanecem como registrados na T04.

## REF03-STAFF-V1 — validação determinística e regressão geral

**Estado:** a correção complementar Staff da R1 foi tecnicamente validada nos contratos automatizados descritos abaixo. A falha automatizada AUD-01/AUD-05 que permanecia sem esclarecimento foi encerrada no escopo dessas validações. Isso não declara ausência geral de vulnerabilidades nem substitui homologação nativa. Execução em 2026-12-08, após confirmação manual de GPT-6 Luna Medium.

### Preflight e ambiente

Confirmados branch `develop`, HEAD `68b9941f7fe586553b21f0775cec57b32d3147bc`, staging vazio e `.gitattributes` não rastreado preservado. O cumulativo tinha SHA-256 `83D56747E5BD26E6F685E6644F96A55C22D1387DB3627163F43C9C087C67B872` antes da validação e não foi alterado por ela. O manifesto autenticado T04-V4 manteve SHA-256 `CD66CEDF32DD03E7F11FEC58330C08B387F5926BCD333B9B2CC09479EDA82A65`; seus 594 caminhos e hashes foram comparados individualmente com `backend/dist`, todos correspondentes.

Os testes foram executados em Node v24.15.0, `NODE_ENV=test`, `TZ=UTC`, concorrência 1, sem loader `tsx`, acesso a banco ou serviços externos. A captura final utilizou um runner Node temporário com ambiente sintético. Tentativas anteriores do capturador temporário falharam antes de iniciar casos: a API `ProcessStartInfo.ArgumentList` não estava disponível no PowerShell usado; uma tentativa com ambiente de processo reduzido impediu a inicialização criptográfica do Node (`ncrypto::CSPRNG`); e a captura de stderr nativo pelo PowerShell não funcionou corretamente. Esses incidentes são do executor, não falhas dos testes. Nenhum deles descobriu ou executou casos, não entram nas contagens e foram substituídos pelo runner Node; os processos funcionais abaixo executaram os filtros e registraram TAP.

### Campanha A — regressões determinísticas

| Arquivo e cenário | Cobertura exercitada | Resultado | Duração do processo / TAP |
| --- | --- | --- | --- |
| `roleRoutingIntegration.test.cjs` — `AUD-01 + AUD-05: perda de autorização propaga entre painel e Controle de Entrada, fecha modal, invalida callbacks e preserva intenção persistida` | Nome inicialmente autorizado e visível; início controlado da leitura; recusa reconhecida pelo store; bloqueio e limpeza; ocultação na subtela real; resposta nominal antiga descartada; intenção `dispatching` preservada. | 1/1, exit 0 | 2548,1 / 2468,5 ms |
| `httpClientTimeout.test.cjs` — `REF03 STAFF-R1 404 antes do timeout é entregue ao chamador`; `REF03 STAFF-R1 404 após timeout não equivale a recusa reconhecida` | Distingue 404 efetivamente recebido antes do limite de resposta tardia descartada após timeout; a segunda não é reclassificada como recusa. | 2/2, exit 0 | 631,0 / 547,9 ms |
| `staffEntryControl.test.cjs` — `REF03 STAFF-R1 recusa 403 limpa nomes, invalida sucesso antigo e permite releitura autorizada`; equivalente para 404 | Para ambas as recusas: limpeza, invalidação de sucesso antigo, recuperação sob autorização válida e descarte após contexto nulo. | 2/2, exit 0 | 630,8 / 549,9 ms |

Total da campanha A: 5 testes, 5 aprovados, nenhuma falha, skip, cancelamento ou TODO; exit codes dos três processos iguais a 0. Os nomes acima foram conferidos nos relatórios TAP.

### Campanha B — cinco processos independentes

O cenário completo AUD-01/AUD-05 foi executado uma vez por processo, sem retries automáticos: cada processo descobriu e aprovou 1/1, exit 0, sem skips, cancelamentos ou TODOs.

| Processo | Duração do processo (ms) | Duração TAP (ms) |
| --- | ---: | ---: |
| 1 | 2411,6 | 2332,1 |
| 2 | 2423,2 | 2345,0 |
| 3 | 2449,4 | 2369,4 |
| 4 | 2512,8 | 2426,9 |
| 5 | 2421,0 | 2341,5 |

As cinco repetições são evidência complementar de estabilidade para esse cenário. Não provam isoladamente inexistência de condições de corrida ou vulnerabilidades e não são somadas à campanha A ou C.

### Campanha C — sete suítes Staff completas

Executadas integralmente, em um processo Node, com concorrência 1 e sem filtros:

- `app/tests/httpClientTimeout.test.cjs`
- `app/tests/staffEntryControl.test.cjs`
- `app/tests/staffDashboard.test.cjs`
- `app/tests/staffEntryControlScreen.test.cjs`
- `app/tests/staffPolling.test.cjs`
- `app/tests/refinamento02StaffRefresh.test.cjs`
- `app/tests/roleRoutingIntegration.test.cjs`

Resultado: 230 testes, 230 aprovados, nenhuma falha, skip, cancelamento ou TODO; exit code 0. Duração TAP: 130369,2 ms; processo: 130448,9 ms. O cenário AUD-01/AUD-05 aparece aprovado como `ok 94`. Não se somam os resultados sobrepostos de A, B e C.

### Evidências e verificações estáticas

Evidências completas (spec, TAP, stderr, comandos e resultados por processo): `%TEMP%\arenago-ref03-staff-v1-9900f133e2f745fbb4d85327b872c96d`. Resumo estruturado: `results.json`. Os três arquivos de teste alterados passaram `node --check` individualmente, exit 0 cada; `git diff --check` terminou com exit 0. O Git emitiu avisos de conversão LF/CRLF para alguns arquivos existentes, sem erro de whitespace.

### Conclusão e limites

As asserções aprovadas comprovam, nos cenários cobertos, divulgação nominal enquanto autorizado, reconhecimento de recusas 403/404, limpeza e ocultação após a recusa reconhecida, descarte de resposta nominal iniciada sob autorização anterior, distinção entre timeout e recusa e recuperação mediante nova leitura autorizada. A campanha geral preservou os fluxos Staff e outros perfis representados nas sete suítes, sem regressões observadas. A causa da inconsistência reproduzida na fixture era a dependência circular entre aguardar o pull-to-refresh e só depois liberar a resposta controlada; a correção da fixture passou as barreiras determinísticas.

Este resultado encerra a pendência específica AUD-01/AUD-05 no âmbito das validações automatizadas definidas. Não reconstitui a ordem de todas as falhas históricas, não demonstra ausência de falhas fora dos cenários executados e não é homologação Expo/Android/iOS. As demais condições de publicação da T04, inclusive homologação Expo e migration 0013 no Neon, permanecem fora desta validação.

## T05.1 — Histórico de eventos

Implementação visual preparada para validação. A aba `Histórico` em `AdminDemoNavigator` mantém `AdminRealHistoryScreen` e abre `AdminHistorySummary` pelo ID do evento. O resumo abre `AdminHistoryDetails` para público ou comentários, com retorno pela mesma pilha. São reutilizados `AdminLiveScreen`, `AdminButton`, `AdminNotice`, os indicadores do Histórico e os componentes de avaliação e público do Admin.

| Ajuste | Apresentação | Fonte oficial |
| --- | --- | --- |
| 01 | Duas linhas com duas colunas flexíveis. Participações e Participações únicas na primeira, Avaliações e Nota média na segunda. | `GET /api/v1/admin/events/history` |
| 02 | Participações únicas no resumo geral, junto aos indicadores existentes. | `overview.uniqueParticipants` de `GET /api/v1/admin/events/:eventId/summary` |
| 03 | Prévia com faixa etária e gênero. A ação Ver mais abre seis dimensões e mostra a base de respostas por dimensão disponível. | Prévia do resumo e `GET /api/v1/admin/events/:eventId/audience` |
| 04 | Até dois comentários na prévia. O terceiro indica que a ação Ver mais deve aparecer. Detalhes com carregamento inicial, páginas e nova tentativa. | Prévia do resumo e `GET /api/v1/admin/events/:eventId/comments?limit=20&cursor=…` |
| 13, Histórico | Tempo médio da entrada até a última experiência concluída, com quantidade de participações elegíveis. | `durationA.meanSeconds` e `durationA.population` do resumo |

Participações únicas reflete os usuários distintos entre todas as participações do evento, inclusive sem entrada confirmada, conforme a T02. O parser preserva zero e aceita campo omitido ou nulo como indisponível para respostas anteriores. O formatador `formatAdminDuration` apresenta zero em segundos, frações positivas menores que um segundo com indicação própria, minutos, horas e ausência de amostra. A fórmula, a população e a semântica do Indicador A permanecem as do backend.

O perfil completo apresenta faixa etária, gênero, escolaridade, jogos do questionário, conhecimento do mercado e interesse. O frontend usa categorias, rótulos, contagens, percentuais e denominadores enviados pelo servidor. Mantém estados por dimensão para falta de histórico, amostra insuficiente e versões incompatíveis. As limitações da divulgação agregada e de comentários livres registradas na T02 continuam aplicáveis.

As leituras adicionais só começam na rota de detalhes. O cliente valida o ID retornado, o formato da resposta e o cursor. O hook existente delimita a publicação por sessão, identidade, cliente, leitura, foco e geração. A tela de detalhes limpa o conteúdo ao perder foco e invalida respostas de voos anteriores. Uma falha transitória de página mantém os comentários visíveis e permite repetir o mesmo cursor. Recusas 401, 403 ou 404 descartam os dados apresentados. Um bloqueio síncrono impede requisições concorrentes da mesma página e o histórico de cursores impede ciclos antes de acrescentar novos itens.

Os comentários preservam a ordem de primeiro envio definida no backend, com desempate por ID interno. Cada cursor confirmado é aplicado uma vez. O contrato público contém texto, nota e data de submissão e não expõe ID da avaliação ou do autor. Assim, a prevenção de duplicatas entre páginas usa a travessia exclusiva do cursor oficial e a publicação única da página. Avaliações com campos visíveis idênticos continuam separadas. Cada página corresponde a um snapshot do servidor, conforme o limite já documentado na T02. Os endpoints existentes mantêm autorização administrativa e `Cache-Control: no-store`.

### Regressões preparadas

| Suíte | Cobertura |
| --- | --- |
| `app/tests/adminHistory.test.cjs` | Grade e valores oficiais, zero e ausência, prévia e navegação, seis dimensões e base, incompatibilidade, carregamento e retry, paginação e proteção contra concorrência e cursor repetido, recusa, vazio, troca de evento e foco, duração de segundos a horas. |
| `app/tests/adminNavigation.test.cjs` | Registro da rota real de detalhes na pilha Admin. |
| `app/tests/roleRoutingIntegration.test.cjs` | Fluxo do Histórico real até o perfil completo, consulta ao evento selecionado e retorno ao resumo, além da navegação original. |

Campanha proposta em `app`, após autorização e seleção manual de Luna Medium. Usar ambiente sintético com `NODE_ENV=test`, concorrência 1 e captura spec, TAP e stderr em execução única.

```powershell
node --test --test-concurrency=1 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=tap --test-reporter-destination="$env:TEMP/arenago-ref03-t051.tap.log" tests/adminHistory.test.cjs tests/adminNavigation.test.cjs
```

Executar também o caso de navegação real `ADMIN-10 a aba Histórico abre o resumo real na pilha Admin e retorna à aba` em `tests/roleRoutingIntegration.test.cjs`, com filtro por nome completo e captura própria. Conferir a descoberta dos casos e homologar o layout do Histórico no Expo, incluindo uma tela estreita e fonte ampliada. A verificação renderizada em Node cobre a estrutura da grade e os fluxos, enquanto o encaixe físico depende da homologação nativa.

A etapa reutiliza os contratos já preparados na T02. Nenhuma mudança de backend ou migration é necessária. A aprovação funcional da T05.1 permanece pendente da campanha dirigida. As evidências anteriores da T02, T03, T04 e STAFF-V1 permanecem válidas nos escopos registrados.

## T05-V2 — encerramento técnico e documental do Histórico

**Estado:** implementação e validação automatizada da T05 concluídas no escopo frontend. A homologação visual no Expo continua pendente e é condição para a publicação final. Nenhuma homologação nativa é declarada nesta seção. Atualização documental em 08/12/2026.

### Consolidação das campanhas T05-V1

As três campanhas foram executadas por GPT-6 Luna Medium após confirmação manual, em Node v24.15.0, `NODE_ENV=test`, `TZ=UTC`, concorrência 1 e ambiente sintético, sem loader `tsx`, serviços externos ou banco de dados. Cada campanha capturou saída `spec`, TAP, stdout, stderr, duração e exit code. Os resultados permanecem separados; não foram somadas campanhas.

| Campanha | Arquivo | Casos | Aprovados | Falhas | Skips | Cancelados | TODO | Exit code | Duração TAP / processo |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A — Histórico e navegação | `app/tests/adminHistory.test.cjs` | 18 | 18 | 0 | 0 | 0 | 0 | 0 | Incluída no processo da campanha A |
| A — Histórico e navegação | `app/tests/adminNavigation.test.cjs` | 6 | 6 | 0 | 0 | 0 | 0 | 0 | Incluída no processo da campanha A |
| A — Histórico e navegação | **Total** | **24** | **24** | **0** | **0** | **0** | **0** | **0** | **8185,2044 / 9121,411 ms** |
| B — ADMIN-10 filtrado | `app/tests/roleRoutingIntegration.test.cjs` | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 2596,5154 / 3048,6744 ms |
| C — consumidores compartilhados | `app/tests/adminBi.test.cjs` | 9 | 9 | 0 | 0 | 0 | 0 | 0 | Incluída no processo da campanha C |
| C — consumidores compartilhados | `app/tests/adminGeneralBi.test.cjs` | 18 | 18 | 0 | 0 | 0 | 0 | 0 | Incluída no processo da campanha C |
| C — consumidores compartilhados | `app/tests/adminRealEvents.test.cjs` | 21 | 21 | 0 | 0 | 0 | 0 | 0 | Incluída no processo da campanha C |
| C — consumidores compartilhados | **Total** | **48** | **48** | **0** | **0** | **0** | **0** | **0** | **14870,4167 / 15192,1507 ms** |

Na campanha B, o filtro descobriu exatamente o cenário `ADMIN-10 a aba Histórico abre o resumo real na pilha Admin e retorna à aba`. O fluxo validado foi Histórico → resumo do evento selecionado → detalhes do público → resumo → aba Histórico. A consulta do público usou o ID do evento selecionado e houve retorno pela pilha administrativa existente. O executor registrou o aviso de depreciação de `react-test-renderer`; ele não foi uma falha funcional. Não foi iniciada atualização ou substituição dessa dependência.

Evidências integrais, incluindo TAP, spec, stdout, stderr e metadados das três execuções: `%TEMP%\arenago-ref03-t05v1-d4f5e73127dc47628a30443aed6266d6`. A campanha A aprovou 24/24, a B 1/1 e a C 48/48. Não houve rodada corretiva T05-R1.

### Matriz de validação dos ajustes

| Ajuste | Evidência automatizada | Limite da comprovação |
| --- | --- | --- |
| 01 — Indicadores do Histórico | Teste renderizado confirmou grade 2×2, ordem dos quatro indicadores, valores vindos do resumo, zero, indisponibilidade e validação de dados inválidos. | Confirma estrutura em Node, não responsividade em dispositivo móvel. |
| 02 — Participações únicas no resumo | Teste confirmou apresentação de `uniqueParticipants` e a distinção entre totais e únicos. A definição inclui usuários com participação registrada mesmo sem entrada confirmada na Arena, conforme T02. | Os testes frontend não comprovam fórmulas SQL. A evidência de backend e PostgreSQL da T02 continua sendo a referência para a semântica e a população estatística. |
| 03 — Perfil do público | Testes confirmaram prévia de faixa etária e gênero, abertura do perfil completo, seis dimensões, dados e bases oficiais, incompatibilidade de versão, ausência de respostas, carregamento, erro, nova tentativa, troca de evento e perda de foco. | Categorias, rótulos, percentuais e denominadores são apresentados a partir da resposta oficial; o frontend não os recalcula. |
| 04 — Comentários | Testes confirmaram prévia de até dois comentários na ordem do servidor, detalhes paginados com `limit=20`, cursor, bloqueio de concorrência e ciclos, preservação da página anterior, repetição do cursor após falha, publicação única da página e descarte de resposta obsoleta. Recusa de autorização e perda de foco também foram exercitadas. | Duas avaliações com texto, nota e data visíveis idênticos permaneceram distintas quando recebidas em páginas diferentes. Cada página é uma leitura separada; não há garantia de snapshot temporal único entre páginas. |
| 13 — Tempo no Histórico | Teste confirmou o rótulo explícito, uso de `durationA.meanSeconds` e `durationA.population`, duração zero, segundos, minutos e horas, e diferença entre zero válido e ausência de amostra. | O ajuste 13 no BI individual continua pendente para a T06. Nenhuma fórmula ou população estatística foi alterada. |

As suítes de BI individual e consolidado exercitaram os consumidores compartilhados de `AdminAudience` e seus parsers, preservando os comportamentos anteriores quando o perfil completo não é solicitado. `adminRealEvents.test.cjs` confirmou paginação do Histórico e deduplicação de eventos pelo ID. Nenhuma mudança nas fórmulas ou indicadores do BI foi introduzida pela T05.

### Encerramento técnico e verificações

A T05 reutilizou contratos preparados na T02 e não introduziu alterações de backend, schema ou migrations. Não há build Nest nem integração física PostgreSQL específica necessária para esta etapa. Os consumidores compartilhados tiveram regressões diretamente relacionadas executadas nas campanhas registradas acima.

`node --check` aprovou 13/13 arquivos JS/CJS da T05.1. `git diff --check` terminou com exit code 0; foram emitidos avisos de conversão LF/CRLF em arquivos do working tree, sem diagnóstico de whitespace inválido. O relatório e o cumulativo são UTF-8. A campanha T05-V1 não alterou o cumulativo.

O manifesto histórico `dist-after.csv`, autenticado pelo SHA-256 `CD66CEDF32DD03E7F11FEC58330C08B387F5926BCD333B9B2CC09479EDA82A65`, foi comparado individualmente antes e depois: 594/594 caminhos e hashes de `backend/dist` correspondentes. `.gitattributes` permaneceu não rastreado e preservado; staging permaneceu vazio. A T05 não requer build backend, integração física PostgreSQL ou migration adicional.

Conclui-se a T05 no escopo de implementação e testes automatizados. A aprovação automatizada não equivale à homologação nativa nem à autorização para publicação. Permanecem pendentes no Expo: grade 2×2 em tela estreita, fonte ampliada, rótulos longos, ausência de transbordamento horizontal, legibilidade, navegação entre Histórico/resumo/detalhes, rolagem e paginação de comentários, apresentação das seis dimensões e do indicador de tempo.

### Próxima etapa funcional

Os seguintes ajustes do BI individual permanecem para a T06 e não foram iniciados nesta tarefa:

- Ajuste 12: Participações únicas no BI individual.
- Ajuste 13: apresentação explícita dos indicadores de tempo no BI individual.
- Ajuste 14: perfil simplificado e acesso ao perfil completo no BI individual.

As evidências anteriores de T02, T03, T04 e Staff permanecem preservadas em seus respectivos escopos. Esta consolidação não reabre nem altera essas etapas.

## T06.1 — Implementação do BI individual

A implementação frontend e a correção da leitura inicial foram revalidadas na T06-V1.2, conforme o encerramento técnico da T06-V2. A homologação nativa no Expo permanece pendente.

### Arquitetura e contratos

O painel `AdminRealEventScreen` abre `AdminEventManagementInfo` com a área `analytics` e o ID selecionado. Essa rota renderiza `AdminRealEventBiScreen`. `useAdminBi` coordena carregamento, erros, atualização manual, foco, retorno do aplicativo ao primeiro plano e polling de 30 segundos. `adminBiService` valida a identidade do evento e os agregados da leitura autenticada `GET /api/v1/admin/events/:eventId/bi`. A tela reutiliza `AdminLiveScreen`, `AdminNotice`, `AdminBiRanking`, `AdminBiRatings` e `AdminAudience`.

| Ajuste | Implementação | Fonte oficial |
| --- | --- | --- |
| 12 | Participações únicas ocupa o card antes dedicado a Entradas na Arena. Total de participações, conclusões e ausências mantêm posição e valores. Zero é exibido como zero. Campo omitido ou nulo aparece como indisponível. O parser do BI e os parsers do Histórico compartilham a validação de inteiro não negativo até o total. | `overview.uniqueParticipants` em `/bi`. Conta usuários distintos com participação registrada, incluindo quem ainda não confirmou entrada na Arena. `overview.arenaEntries` continua no contrato e na validação. |
| 13 | Tempo médio da entrada até a última experiência concluída e Tempo médio da entrada até a saída voluntária aparecem com bases elegíveis independentes. O formatador da T05 apresenta zero, frações positivas abaixo de um segundo, segundos, minutos e horas. Amostra vazia mantém a mensagem Sem população elegível e a base zero. | `durationA.meanSeconds`, `durationA.population`, `durationB.meanSeconds` e `durationB.population` em `/bi`. As fórmulas e populações continuam sob responsabilidade do backend. |
| 14 | A prévia mostra faixa etária e gênero. Ver mais abre `AdminEventBiAudience`. A tela completa apresenta as seis dimensões oficiais, com carregamento, motivos por dimensão, erro e nova tentativa. | `GET /api/v1/admin/events/:eventId/audience`, leitura autenticada sob demanda. Categorias, contagens, percentuais e denominadores vêm do servidor. |

A rota dedicada retorna ao BI pela pilha existente e recebe somente o ID do evento. O endpoint da T02 serve o perfil em qualquer fase admitida pelo BI, enquanto a exigência de evento encerrado é específica do resumo do Histórico. O leitor comum `getAdminEventAudience` em `adminAudienceService` atende às duas telas de detalhes e mantém as verificações de ID, dimensões, itens e denominadores. `AdminAudience` continua compartilhado e usa as mesmas opções de prévia e apresentação completa. O BI consolidado mantém seu formatador e suas leituras atuais. Os snapshots, versões de questionário e regras de divulgação continuam no backend. A prévia e o perfil completo são leituras distintas, sujeitas aos seus próprios snapshots.

O perfil reutiliza o modo de detalhes de `useAdminHistory`. O hook vincula a publicação à identidade, sessão, cliente, evento e geração, recusa chamadas concorrentes no contexto vigente, limpa ao perder foco e descarta respostas obsoletas após troca de contexto ou desmontagem. Uma recusa 401, 403 ou 404 limpa o conteúdo. Ao abrir o perfil, a tela do BI invalida seu snapshot e qualquer publicação pendente. O retorno inicia a releitura pelo mecanismo de foco existente e só publica dados após sucesso no contexto atual. A atualização periódica e manual, incluindo pull-to-refresh, e a retenção de dados em falhas transitórias durante atualização comum preservam o comportamento anterior.

Os contratos T02 são suficientes. Esta etapa dispensa mudanças em backend, schema, migrations e build backend. O controle de acesso e `Cache-Control: no-store` permanecem nos endpoints oficiais. A homologação Expo deve conferir legibilidade dos rótulos longos, quebra de linha com fonte ampliada, navegação e retorno ao evento, rolagem e estados do perfil em telas estreitas.

### Regressões preparadas

| Arquivo | Cobertura preparada ou reaproveitada |
| --- | --- |
| `app/tests/adminBi.test.cjs` | Cards renderizados com valores distintos, zero e compatibilidade. Rejeição de únicos inválidos. Durações e bases independentes com formatação compartilhada. Ranking e notas preservados. Descarte de atualização anterior ao perfil e releitura no retorno. Leitor do público com ID e denominadores inválidos. Perfil renderizado com seis dimensões, respostas ausentes, amostra insuficiente, incompatibilidade, falha, retry e recusa. Troca de evento e conta, perda de foco e desmontagem com resposta pendente. Cobertura do modo padrão de `AdminAudience` preservada diretamente no componente. |
| `app/tests/adminNavigation.test.cjs` | Registro da nova rota real e preservação das abas e da pilha existentes. |
| `app/tests/roleRoutingIntegration.test.cjs` | Fluxo renderizado do painel ao BI de evento aberto, prévia limitada, GET autenticado do público pelo ID selecionado e retorno ao mesmo BI com releitura. As buscas de conteúdo usam as instâncias das rotas ativas. |
| `app/tests/adminHistory.test.cjs`, `app/tests/adminGeneralBi.test.cjs`, `app/tests/adminRealEvents.test.cjs` | Regressões existentes para leitores, telas compartilhadas, formatação e destinos administrativos. Incluídas na futura campanha sem duplicar os cenários isolados de navegação. |

Após autorização e confirmação manual de Luna Medium, executar de `app` com ambiente sintético, `NODE_ENV=test`, `TZ=UTC` e as dependências locais existentes. Capturar stdout com spec, stderr e TAP em diretório temporário, com duração e código de saída por comando. O segundo comando deve descobrir dois casos, um do BI e um do Histórico.

```powershell
node --test --test-concurrency=1 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=tap --test-reporter-destination="$env:TEMP/arenago-ref03-t06-functional.tap.log" tests/adminBi.test.cjs tests/adminNavigation.test.cjs tests/adminHistory.test.cjs tests/adminGeneralBi.test.cjs tests/adminRealEvents.test.cjs
node --test --test-concurrency=1 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=tap --test-reporter-destination="$env:TEMP/arenago-ref03-t06-navigation.tap.log" '--test-name-pattern=^(?:REF03 T06\.1 BI individual abre o público do evento aberto e retorna com releitura do mesmo evento|ADMIN-10 a aba Histórico abre o resumo real na pilha Admin e retorna à aba)$' tests/roleRoutingIntegration.test.cjs
```

O cumulativo segue sobre `68b9941f7fe586553b21f0775cec57b32d3147bc`. Os comandos acima registram a preparação original da T06.1. A revalidação dirigida da correção está na T06-R2.1.

## T06-R2.1 — Ciclo de foco do BI individual

| Execução anterior à correção | Resultado | Exit code | Duração TAP / processo |
| --- | --- | ---: | --- |
| T06-V1, campanha A | 81/81 | 0 | 61607,4819 / 61864,468 ms |
| T06-V1.1, campanha B | 1/2. ADMIN-10 passou. O cenário do BI reprovou ao contar dois GETs iniciais. | 1 | 6400,453 / 6549,426 ms |
| T06-D1, cenário original instrumentado | 0/1 | 1 | 2824,225 / 2921,712 ms |
| T06-D1, cenários controlados D1–D5 | 5/5 | 0 | 1181,808 / 1271,650 ms |

A primeira tentativa da campanha B foi interrompida pelo redirecionamento de stderr no PowerShell e ficou sem resultado funcional determinado. A T06-V1.1 registrou a falha com o executor Node. A T06-R1 examinou a duplicidade e a T06-R1.1 preparou uma cópia parcial, ambas sem correção. A T06-R1.2 integrou a instrumentação temporária e a T06-D1 coletou as trilhas. Os cinco resultados controlados descrevem o diagnóstico anterior à correção.

- T06-V1. `%TEMP%\arenago-ref03-t06v1-8e88fd2e10774a81aca63ceeed604952`.
- T06-V1.1. `%TEMP%\arenago-ref03-t06v11-af9ab38856b0462280048ae9266c2f66`.
- T06-D1. `%TEMP%\arenago-ref03-t06-r12-68b9941\evidence-On8fGB`. Contém as trilhas JSONL, os resultados JSON e os logs spec, TAP e stderr. A execução completou sem sinal, timeout ou erro de spawn.

No cenário original, havia zero GETs de BI antes de abrir a tela (seq. 9). O efeito iniciou `request-1` sob foco válido na geração 1 (seq. 19–26). O listener recebeu `focus` enquanto a leitura estava pendente e avançou para a geração 2 (seq. 30–33). A guarda de concorrência impediu uma chamada simultânea (seq. 39). Quando a resposta chegou, foi descartada pela diferença de geração (seq. 44–47). O `finally` reagendou a leitura (seq. 50–56), e `request-2` foi aceito na geração 2 (seq. 58–62). Os dois GETs partiram da mesma instância, efeito, navegação, escopo, identidade, cliente e evento, sem `blur` recebido pelo BI entre eles. O registro de emissão do navegador é posterior ao listener.

As trilhas confirmam foco redundante e invalidação de geração no cenário original. D1 fez um GET em montagem focada, D2 reproduziu o foco durante a pendência e D3 reproduziu o foco depois da conclusão. D4 provocou mudança de referência em ambiente controlado. Essa hipótese, remontagem, polling e AppState ficaram descartados como causas da duplicidade observada. D5 demonstrou a releitura legítima após `blur` e `focus` e o descarte de resposta pendente de geração anterior. A contribuição específica do harness fica inconclusiva fora do React Navigation Core 7.22.1 usado na simulação. A reprodução nativa e a homologação Expo seguem pendentes.

A T06-R2 iniciou a solução e a primeira regressão. A T06-R2.1 finalizou ambas e completou a cobertura dirigida. Em `useAdminBi.js`, cada efeito acompanha se o ciclo de foco já foi iniciado. A montagem usa o foco efetivo e o listener aceita um novo ciclo quando o navegador confirma foco e o ciclo está aberto para início. Eventos repetidos no mesmo ciclo preservam a geração e o timer, com a leitura pendente ou concluída. `blur` e `discard` encerram o ciclo. O descarte ao abrir o perfil continua invalidando o snapshot e a publicação pendente, com releitura ao retornar. As guardas de sessão, identidade, evento, vigência do efeito e concorrência mantêm a lógica anterior. Cada contexto tem seu próprio bloqueio de leitura, e os fluxos manuais, o gesto de atualização, AppState e o polling de 30 segundos usam os caminhos existentes.

Três regressões dirigidas em `adminBi.test.cjs` cobrem foco redundante antes e depois da resposta, montagem sem foco com retorno legítimo e troca de evento com a leitura anterior pendente. A regressão do perfil também cobre foco repetido na volta e retorno após descarte sem notificação de `blur`. Foram preservados os casos preexistentes de foreground, polling, autorização, falha e recuperação. O cenário original em `roleRoutingIntegration.test.cjs` conserva as asserções de um GET inicial, perfil autenticado do evento correto, seis dimensões e retorno com uma nova leitura.

### Revalidação T06-V1.2 com GPT-6 Luna Medium

Após a autorização, executar com Node v24.15.0, usando os arquivos atuais do checkout. O executor preparado repete o mecanismo de captura `spawnSync` da T06-V1.1. Ele passa argumentos separados, usa `shell=false`, concorrência 1, ambiente sintético com `NODE_ENV=test`, `TZ=UTC` e URL Expo em loopback, e grava spec/stdout, TAP, stderr e resultados por processo em `%TEMP%\arenago-ref03-t06v12-*`.

```powershell
node (Join-Path $env:TEMP 'arenago-ref03-t06-r21-68b9941\run-v12.cjs')
$LASTEXITCODE
```

Campanha A executa `tests/adminBi.test.cjs` integralmente. Campanha B usa `tests/roleRoutingIntegration.test.cjs` com o filtro exato `^(?:REF03 T06\.1 BI individual abre o público do evento aberto e retorna com releitura do mesmo evento|ADMIN-10 a aba Histórico abre o resumo real na pilha Admin e retorna à aba)$`. Aprovar somente com exit 0, todos os descobertos aprovados sem skips, cancelamentos e TODOs, as três regressões novas e o cenário de descarte presentes na A e exatamente os dois cenários nomeados na B. A mudança está restrita ao hook do BI individual. As outras suítes da campanha A original ficam fora da revalidação dirigida.

Na preparação da T06-R2.1, a validação funcional ainda estava pendente. Ela foi executada e aprovada na T06-V1.2, registrada na seção T06-V2 abaixo. O pacote diagnóstico e suas evidências permanecem fora do cumulativo funcional.

## T06-V2 — Encerramento técnico e documental do BI individual

A T06 foi tecnicamente concluída no escopo de implementação e validação automatizada. A T06-V1.2 revalidou a correção do ciclo de foco do BI individual e confirmou os ajustes 12, 13 e 14, completando os 15 ajustes originais do REFINAMENTO-03 no escopo das campanhas específicas de cada ajuste. Isso não encerra o REFINAMENTO-03 como um todo. Os resultados abaixo são da mesma campanha e não se somam às campanhas históricas anteriores.

### Campanhas T06-V1.2

| Campanha | Escopo | Testes | Passaram | Falharam | Skipped / cancelados / TODO | Exit code | Duração do processo / TAP |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A | `app/tests/adminBi.test.cjs`, arquivo integral | 21 | 21 | 0 | 0 / 0 / 0 | 0 | 5.518,7661 / 5.421,5842 ms |
| B | Cenários filtrados de `app/tests/roleRoutingIntegration.test.cjs` | 2 | 2 | 0 | 0 / 0 / 0 | 0 | 3.698,2404 / 3.595,1585 ms |

A campanha A e os dois casos distintos da campanha B totalizaram 23/23 nesta execução, sem sobreposição entre elas. Foi usado Node v24.15.0, concorrência 1, `NODE_ENV=test`, `TZ=UTC`, URL sintética em loopback e executor `spawnSync` com `shell=false`. O responsável confirmou GPT-6 Luna Medium. Os dois arquivos stderr estão vazios. O runner gravou spec, TAP, stderr, exit code, sinal, duração e resultado por processo em `%TEMP%\arenago-ref03-t06v12-zpi3Re` (`results.json`, `A-admin-bi.*` e `B-navegacao.*`).

As quatro regressões de foco confirmadas no TAP da campanha A foram:

- Foco repetido durante a leitura inicial pendente e após sua conclusão: uma única leitura inicial, aceitação da resposta e nenhum GET adicional por foco redundante.
- Montagem sem foco, primeiro foco legítimo e retorno após `blur`: a leitura começa no primeiro foco e uma nova leitura ocorre no retorno legítimo.
- Troca de evento com a leitura anterior pendente: o novo evento é consultado, e a resposta antiga não substitui o contexto novo.
- Abertura do perfil completo durante atualização pendente: a resposta descartada não é exibida; o retorno revalida o BI, recupera após falha e não cria leitura por foco repetido. O teste também cobre descarte e retorno sem notificação de `blur`.

O cenário `REF03 T06.1 BI individual abre o público do evento aberto e retorna com releitura do mesmo evento` passou na campanha B. Foram alcançadas as asserções que haviam ficado após a falha anterior: um GET inicial, prévia simplificada, consulta autenticada do evento correto, seis dimensões oficiais, retorno ao mesmo BI e uma releitura legítima. O cenário ADMIN-10 da aba Histórico também passou. A aprovação automatizada não equivale à homologação nativa.

### Histórico das campanhas, sem agregação entre rodadas

| Execução | Resultado | Interpretação |
| --- | --- | --- |
| T06-V1, campanha A | 81/81, exit 0 | Aprovação anterior; preservada separadamente. |
| T06-V1, primeira tentativa da campanha B | Interrompida por redirecionamento de stderr no PowerShell | Sem resultado funcional determinado. |
| T06-V1.1, campanha B | 1/2, exit 1 | Falha original de duplicidade; ADMIN-10 passou. Não é apagada pelo resultado posterior. |
| T06-D1, cenário original instrumentado | 0/1, exit 1 | Reprodução diagnóstica anterior à correção, não aprovação funcional. |
| T06-D1, cenários controlados D1–D5 | 5/5, exit 0 | Evidência diagnóstica, não aprovação funcional. |
| T06-V1.2, campanha A | 21/21, exit 0 | Revalidação funcional do BI individual. |
| T06-V1.2, campanha B | 2/2, exit 0 | Revalidação do fluxo renderizado de BI e ADMIN-10. |

### Matriz final dos ajustes 12–14

| Ajuste | Resultado técnico consolidado | Limite da evidência |
| --- | --- | --- |
| 12 — Participações únicas | O BI individual usa `overview.uniqueParticipants`, distingue únicos, participações totais e entradas, aceita zero, representa indisponibilidade e mantém compatibilidade com respostas anteriores. O campo `arenaEntries` segue no contrato backend. | Fórmulas e agregações SQL são referenciadas às evidências backend/PostgreSQL da T02; não foram comprovadas por testes frontend desta T06. |
| 13 — Indicadores explícitos de tempo | Indicadores A e B têm rótulos próprios, médias e populações elegíveis independentes, formatação compartilhada com o Histórico e distinção entre zero, duração positiva e ausência de amostra. | As fórmulas e populações originais foram preservadas e permanecem respaldadas pela validação backend da T02; a T06 não altera nem revalida a SQL. |
| 14 — Perfil do público | Prévia de faixa etária e gênero, ação “Ver mais”, rota `AdminEventBiAudience`, consulta autenticada sob demanda, seis dimensões e denominadores oficiais, inclusive em evento aberto; retorno ao mesmo BI com proteções contra contexto trocado e resposta obsoleta. | A cobertura frontend confirma apresentação e navegação. A origem dos denominadores e as agregações são respaldadas pelos testes backend da T02, não inferidas pelos testes de interface. |

A consolidação preserva a aprovação anterior da T05 e dos consumidores compartilhados. A correção da duplicidade permaneceu restrita ao ciclo de foco do hook do BI individual: foco redundante não reinicia o ciclo nem invalida uma leitura, enquanto `blur`, descarte e retorno legítimo mantêm a invalidação e a releitura necessárias. A mudança referencial observada em D4 não foi a causa da duplicidade original e não motivou expansão da correção. Nenhuma fórmula, população ou contrato backend foi alterado pela correção. A T06 não requer migration nova nem build específico do backend.

### Limitações e próximos passos

Não houve reprodução no navegador nativo nem homologação Expo; essa homologação permanece pendente. Os testes finais integrados também não foram iniciados. A conclusão desta T06 não encerra o REFINAMENTO-03. Permanecem pendentes os testes finais integrados, revisão de prontidão para publicação, commit e push sob responsabilidade do usuário, aplicação da migration 0013 no Neon de desenvolvimento, deploy no Render, homologação Expo e encerramento documental geral.

A futura homologação Expo deve verificar: abertura do BI sem leitura redundante; navegação para o perfil completo; retorno ao mesmo evento com releitura legítima; atualização manual e periódica; retorno do aplicativo ao primeiro plano; legibilidade dos indicadores e populações elegíveis; tela estreita e fonte ampliada; e rolagem das seis dimensões.

Os pacotes temporários `%TEMP%\arenago-ref03-t06-r12-68b9941`, `%TEMP%\arenago-ref03-t06-r21-68b9941` e os diretórios de evidências anteriores foram preservados fora do repositório. Scripts diagnósticos e executores temporários não integram o cumulativo.

## T07.1 e T07.1-R1 — Campanha integrada e correções frontend

A T07.1 executada pelo Codex com confirmação manual de Luna Medium terminou com **1.577/1.628 aprovados e 51 falhas**, sem skips, cancelamentos ou TODOs. Exit code 1, TAP 320.624,5601 ms e processo 320.753,593 ms. O runner registrou sinal e erro de spawn nulos. Foram contemplados os 90 arquivos elegíveis, incluindo todo `roleRoutingIntegration.test.cjs`. A campanha foi sintética.

O comando oficial é `node --test tests/*.test.cjs`. Em `app`, o executor enumerou explicitamente os mesmos 90 caminhos, no Node v24.15.0, via `spawnSync` com `shell=false`. Passou `--test --test-concurrency=1 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=tap --test-reporter-destination=<log>` e os 90 caminhos como argumentos separados. Usou limite de 30 minutos, `NODE_ENV=test`, `TZ=UTC`, API sintética `http://127.0.0.1:1/api/v1` e uma lista de variáveis de sistema. O inventário exato, os argumentos e o ambiente estão em `command.json`.

Evidências em `%TEMP%\arenago-ref03-t07-1-0b5fa6ee446f44989ff156e31f841873`: `frontend-full.tap.log`, `frontend-full.spec.log`, `frontend-full.stdout.log` (idêntico ao spec), `frontend-full.stderr.log` (vazio), `result.json`, `preflight.json` e `failure-summary.json`. O spec contém avisos de depreciação do React Test Renderer, módulos sem tipo explícito e atualizações fora de `act`. Os 51 resultados são `testCodeFailure`, sem falhas separadas de carregamento, hooks de suíte ou grupos TAP. A T07.1 registrou Babel 23/23 JS, `node --check` 11/11 CJS, UTF-8 estrito em 34 caminhos frontend e `git diff --check` exit 0. O app não tem script próprio de lint ou typecheck.

| Escopo | Evidência da execução integrada |
| --- | --- |
| Admin | Roteamento, configuração, Histórico, perfil do público e BI foram exercitados. Os três cenários T06-R2 passaram (TAP 50–52), assim como abertura de perfil com descarte e releitura (55), retorno do resumo ADMIN-10 (1164) e retorno no BI T06.1 (1165). Seis casos ADMIN-03 foram interrompidos pelo harness. |
| Staff | AUD-01 + AUD-05 passou (1214). Passaram STAFF-R1 de transporte 404 (699–700) e negação 403/404 com limpeza e descarte (1341–1342). O inventário estático de arquivos Staff falhou. |
| Participante e compartilhado | Ingresso, Home, Arena, fila, ícones, polling, concorrência, recuperação, autorização e avisos foram exercitados. A matriz identifica as garantias interrompidas. |

Os números entre parênteses são IDs TAP da campanha, sem somar resultados históricos, incluindo T06-V1.2.

### Causas comprovadas e correções

| Grupo | Distribuição | Evidência, esperado e recebido | Classificação e correção |
| --- | --- | --- | --- |
| A | 47: adminEventSettings 6, autoQueueSync 20, participante02Catalogo 7, participante02aFilaVisual 14 | `TypeError: requireModule(...).createElement is not a function`. Pilha em `questionnaireHarness.cjs:80:110`, seguida de `nodes` (133–138). A T03 substituiu o stub de `LineIcon` por uma chamada incondicional a `createElement` para atender ao React Test Renderer. Os mocks de hooks desses consumidores não oferecem o método. Babel compila JSX no runtime automático antes da VM executar CommonJS. A exceção parte do substituto no fallback do ícone e antecede as verificações listadas na matriz. | Infraestrutura de teste. Manter `CatalogIcon` real. Encaminhar React e JSX runtime pelo resolvedor do consumidor, usar elemento React com as propriedades de `LineIcon` onde houver `createElement` e usar o stub existente com `iconName`, tamanho e cor na travessia de objetos. |
| B | 1: eventEntry | `TypeError: (0 , _react.useEffect) is not a function` em `HomeScreen.js:43:24` transformado pelo Babel, chamada em `eventEntry.test.cjs:773:16`. O mock só fornecia `useContext` e `useState`. A Home usa um efeito da R5.1 do REFINAMENTO-02 para limpar o estado do retry de pendências. A exceção precede as asserções de QR e navegação. | Mock de hooks incompleto, independente de A. Reutilizar `createHarness`, que executa efeitos e seus cleanups. Verificar texto e botão dentro do card de acesso à Arena e o registro exato de uma navegação para `EventEntry`. |
| C1 | 1: participante01Revisao04 | `ERR_ASSERTION` na linha 28. Esperado: primary #742DE8, pressed #6324CF, accent #A278FF, selected #241632, surface #161626, background #0B0B12. Recebido: os seis valores mais `destructive: #E58A9D` e `destructiveBorder: #A84E66`. O commit `87d9f10` introduziu essas cores locais de ação destrutiva no REFINAMENTO-01, presentes na base e usadas na Arena e no diálogo. | Expectativa incompatível com o contrato visual. Exigir os oito valores exatos e preservar a verificação de marca, aviso e perigo globais. |
| C2 | 1: participante01Revisao04 | `ERR_ASSERTION` na linha 91: a busca da estrela com cor accent esperava true e recebeu false com histórico. A estrela continua no tutorial de primeiro acesso. O histórico pendente tem tag warning pela R3 do REFINAMENTO-02; a R5.1 removeu o bloco permanente. A Home corresponde à base. | Expectativa incompatível com o contrato aprovado. Exigir estrela com accent no tutorial, tag warning com paleta e texto no card recente pendente, sem estrelas de nota nem bloco permanente nesse estado. Manter a paleta do botão nos dois estados. |
| D | 1: staffDemoState | `ERR_ASSERTION` na linha 273. Esperado: união exata de 17 caminhos demo e 8 reais. Recebido: os mesmos 25 mais `components/StaffRefreshContext.js` e `components/staffDisabledButton.js`, sem remoções. A lista vem de uma enumeração recursiva dos JS de Staff. O commit `30990db` adicionou os módulos, usados nas telas reais para registro de refresh e estilo dos botões desabilitados. | Inventário desatualizado. Incluir os dois caminhos na lista real e manter a igualdade exata e as guardas de isolamento demo. |

A comparação com `68b9941` é de conteúdo e histórico Git. Não houve novo teste na base para atribuir um resultado àquele checkout. Esta R1 altera somente `app/tests/helpers/questionnaireHarness.cjs`, `app/tests/eventEntry.test.cjs`, `app/tests/participante01Revisao04.test.cjs`, `app/tests/staffDemoState.test.cjs`, o relatório e o cumulativo. Ajustes 01–15, fluxo de foco do BI, regras de produção e asserções de autorização, idempotência e concorrência permanecem preservados. Nenhum caso foi removido ou ignorado.

### Matriz das 51 falhas

A primeira linha de cada caminho é a declaração original do caso. A segunda indica a chamada ou a asserção na pilha. O grupo referencia erro, classificação, esperado/recebido aplicáveis e correção da tabela acima. Pilhas completas no TAP e no spec.

| TAP | Arquivo:linha / ponto da pilha | Cenário | Grupo | Garantias interrompidas |
| ---: | --- | --- | --- | --- |
| 94 | adminEventSettings.test.cjs:48 / 51 | ADMIN-03 abre os três grupos em consulta, protege código/fuso e descarta edição | A | Proteção de código/fuso e descarte. |
| 95 | adminEventSettings.test.cjs:73 / 83 | ADMIN-03 salva nome uma vez e reconsulta, preservando dados oficiais em conflito | A | Escrita única, releitura oficial e conflito. |
| 96 | adminEventSettings.test.cjs:108 / 113 | ADMIN-03 bloqueia início vigente e confirma saída enquanto há edição não salva | A | Bloqueio de início e confirmação de saída. |
| 99 | adminEventSettings.test.cjs:157 / 183 | ADMIN-03 reconsulta horários após conflito e só confirma programação aceita pelo servidor | A | Reconciliação e confirmação dos horários oficiais. |
| 100 | adminEventSettings.test.cjs:195 / 209 | ADMIN-03 bloqueia dados após 401/403/404 e ignora confirmação de sessão encerrada | A | Limpeza 401/403/404 e descarte após encerramento de sessão. |
| 101 | adminEventSettings.test.cjs:221 / 225 | ADMIN-03 copia e mostra QR local com o conteúdo aceito pelo leitor Participante | A | Cópia e QR compatível com leitor. |
| 536 | autoQueueSync.test.cjs:442 / 528 | RealArenaScreen: exibe nota de atualização automática a cada 5 segundos e posição | A | Nota de atualização e posição. |
| 546 | autoQueueSync.test.cjs:1551 / 1706 | RealArenaScreen (P1 - Concorrência join vs syncSilent): consulta antiga pendente resolvida após ingresso na fila NÃO sobrescreve estado confirmado | A | Leitura antiga não sobrescreve ingresso confirmado. |
| 549 | autoQueueSync.test.cjs:2191 / 2196 | REF01 resultados oficiais entre leituras usam cores, fila de avisos e deduplicação sem exibir estação na conclusão | A | Cores, ordem e deduplicação; ausência de estação. |
| 550 | autoQueueSync.test.cjs:2219 / 2225 | REF01 ausência amarela só informa reentrada enquanto prova e fila vigente permanecem válidas | A | Reentrada só com prova e fila vigente. |
| 551 | autoQueueSync.test.cjs:2236 / 2240 | REFINAMENTO-01.R1: transições da fila não inventam conclusão, ausência, remoção ou reentrada | A | Sem resultados/reentrada fictícios. |
| 552 | autoQueueSync.test.cjs:2252 / 2258 | REFINAMENTO-01: saída da Arena usa modal e invalida confirmação cancelada ou sem foco | A | Cancelamento e perda de foco invalidam confirmação. |
| 553 | autoQueueSync.test.cjs:2276 / 2282 | REFINAMENTO-01: saída pede confirmação e descarta a escolha quando chega uma chamada | A | Nova chamada invalida escolha de saída. |
| 554 | autoQueueSync.test.cjs:2304 / 2309 | auditoria P1: join resolve, retorno antes da conclusão=false libera botões | A | Bloqueio e liberação dos botões na combinação de resultado/foco. |
| 555 | autoQueueSync.test.cjs:2304 / 2309 | auditoria P1: join resolve, retorno antes da conclusão=true libera botões | A | Bloqueio e liberação dos botões na combinação de resultado/foco. |
| 556 | autoQueueSync.test.cjs:2304 / 2309 | auditoria P1: join reject, retorno antes da conclusão=false libera botões | A | Bloqueio e liberação dos botões na combinação de resultado/foco. |
| 557 | autoQueueSync.test.cjs:2304 / 2309 | auditoria P1: join reject, retorno antes da conclusão=true libera botões | A | Bloqueio e liberação dos botões na combinação de resultado/foco. |
| 558 | autoQueueSync.test.cjs:2336 / 2341 | auditoria P1: finally antigo não libera uma operação da nova sessão | A | Finally obsoleto não libera nova operação. |
| 559 | autoQueueSync.test.cjs:2356 / 2362 | auditoria P1: join tardio não atualiza componente desmontado | A | Descarte do ingresso tardio após unmount. |
| 560 | autoQueueSync.test.cjs:2356 / 2365 | auditoria P1: finish tardio não atualiza componente desmontado | A | Descarte da finalização tardia após unmount. |
| 561 | autoQueueSync.test.cjs:2379 / 2384 | auditoria P1: finish resolve, retorno antes da conclusão=false libera ocupação | A | Ocupação e liberação da finalização na combinação de resultado/foco. |
| 562 | autoQueueSync.test.cjs:2379 / 2384 | auditoria P1: finish resolve, retorno antes da conclusão=true libera ocupação | A | Ocupação e liberação da finalização na combinação de resultado/foco. |
| 563 | autoQueueSync.test.cjs:2379 / 2384 | auditoria P1: finish reject, retorno antes da conclusão=false libera ocupação | A | Ocupação e liberação da finalização na combinação de resultado/foco. |
| 564 | autoQueueSync.test.cjs:2379 / 2384 | auditoria P1: finish reject, retorno antes da conclusão=true libera ocupação | A | Ocupação e liberação da finalização na combinação de resultado/foco. |
| 566 | autoQueueSync.test.cjs:2429 / 2452 | auditoria P2: suspensão em outra aba suprime chamada antiga ao retornar à Arena | A | Retorno suprime chamada antiga. |
| 569 | autoQueueSync.test.cjs:2482 / 2487 | auditoria P2: leitura bem-sucedida preserva erro de ação pertinente | A | Leitura bem-sucedida preserva erro de ação. |
| 637 | eventEntry.test.cjs:756 / 773 | ENTRY-QR-01: HomeScreen exibe texto atualizado com menção a QR Code e digitação manual | B | Texto QR/código, botão e navegação para EventEntry. |
| 826 | participante01Revisao04.test.cjs:27 / 28 | R04: paleta participante é isolada e preserva tokens globais e semânticos | C1 | Marca, aviso e perigo globais. |
| 831 | participante01Revisao04.test.cjs:83 / 91 | R04: tutorial e aviso de avaliação usam a estrela e a cor participante | C2 | Paleta do botão na Home com histórico. |
| 844 | participante02Catalogo.test.cjs:193 / 197 | P02-B retirada pendente bloqueia Sair da Arena e mantém ação contextual de recuperação | A | Saída bloqueada e recuperação. |
| 845 | participante02Catalogo.test.cjs:202 / 203 | P02 contador individual e espera aparecem sem listar estações | A | Espera sem listar estações. |
| 846 | participante02Catalogo.test.cjs:212 / 215 | P02 campo individual ausente é oculto e valores inválidos são rejeitados | A | Sem métricas fictícias ou inválidas. |
| 847 | participante02Catalogo.test.cjs:219 / 220 | P02 card compacto não lista estações | A | Card compacto sem estações. |
| 848 | participante02Catalogo.test.cjs:231 / 290 | P02-G1 após conclusão pelo Staff (fila some pelo polling) o aviso de ingresso não reaparece | A | Aviso de ingresso não reaparece e conclusão não é inventada. |
| 850 | participante02Catalogo.test.cjs:317 / 319 | P02 icone real do catalogo aparece na Arena e no atendimento da mesma experiencia | A | Ícone na lista e no atendimento correspondente. |
| 851 | participante02Catalogo.test.cjs:325 / 327 | P02 fallback real para icone ausente, desconhecido e chave herdada | A | Fallback dos três identificadores. |
| 880 | participante02aFilaVisual.test.cjs:106 / 107 | 02A-02 (§10 ativo sem fila): experiências, entrada e ações continuam disponíveis | A | Experiências, entrada e ações. |
| 881 | participante02aFilaVisual.test.cjs:132 / 133 | 02A-03 (§10 aguardando): card da fila com a posição do servidor em destaque | A | Posição oficial em destaque. |
| 882 | participante02aFilaVisual.test.cjs:156 / 157 | 02A-04 (§10 posição alterada): a nova posição recebida é apresentada | A | Posição atualizada. |
| 883 | participante02aFilaVisual.test.cjs:163 / 164 | 02A-05 (§10 chamado): estado de espera substituído pela chamada, sem posição | A | Chamada substitui espera e posição. |
| 884 | participante02aFilaVisual.test.cjs:182 / 183 | 02A-06 (§10 abertas e encerradas): indicadores coerentes com o servidor | A | Indicadores coerentes com servidor. |
| 885 | participante02aFilaVisual.test.cjs:197 / 198 | 02A-07 (§10 conexão instável): a posição exibida é identificada como a última confirmada | A | Posição identificada como última confirmada. |
| 886 | participante02aFilaVisual.test.cjs:207 / 208 | 02A-08 (§10 tentativa pendente): recuperação preservada e ações bloqueadas como antes | A | Recuperação e bloqueio das ações. |
| 887 | participante02aFilaVisual.test.cjs:219 / 220 | 02A-09 (§10 atualização manual e saída): ações ligadas aos mesmos handlers | A | Atualização e saída usam os handlers existentes. |
| 888 | participante02aFilaVisual.test.cjs:234 / 236 | 02A-10 (§10 nome longo e posição extensa): posição e nomes completos sem truncamento | A | Nome e posição completos. |
| 889 | participante02aFilaVisual.test.cjs:247 / 248 | 02A-11 (§6.2): estado real da fila substitui o aviso redundante de sucesso | A | Estado substitui aviso de sucesso redundante. |
| 890 | participante02aFilaVisual.test.cjs:256 / 261 | 02A-12 (§6.6/§6.7): sem contadores fictícios, sem emojis e só ícones existentes | A | Sem dados inventados ou emojis; ícones válidos. |
| 891 | participante02aFilaVisual.test.cjs:268 / 269 | 02A-R01: cabeçalho local, cards compactos e recuperação com menor ênfase | A | Cabeçalho, cards e recuperação discreta. |
| 892 | participante02aFilaVisual.test.cjs:281 / 283 | 02A-R01 visual: posição usa Texts irmãos com métricas independentes para um e múltiplos dígitos | A | Métricas para um ou vários dígitos. |
| 893 | participante02aFilaVisual.test.cjs:297 / 298 | 02A-R01 visual: superfícies violeta, ícones de jogo/fila e rolagem limitada ao viewport | A | Superfícies, ícones e rolagem. |
| 1338 | staffDemoState.test.cjs:263 / 273 | arquivos Staff são classificados como demonstração ou fluxo real | D | Comparação de inventário é a última asserção. |

### T07.1-V1 preparada para Luna Medium

| Justificativa | Arquivos inteiros em `app/tests/` (extensão `.test.cjs`) |
| --- | --- |
| Sete suítes com reprovações | `adminEventSettings`, `autoQueueSync`, `eventEntry`, `participante01Revisao04`, `participante02Catalogo`, `participante02aFilaVisual`, `staffDemoState` |
| `CatalogIcon` em outras árvores, incluindo as rotas com React Test Renderer | `adminExperienceCatalog`, `adminRealEvents`, `participante02aEventHeader`, `participationActionScreens`, `roleRoutingIntegration` |
| Home, recuperação e avaliação | `homeReturnEvaluation`, `participante01Home`, `refinamento02Rating` |

Após seleção manual de Luna Medium, executar com dependências locais de `app` e `qa/regression` e Node v24.15.0. O executor está fora do cumulativo. Passa argumentos separados, usa `shell=false`, concorrência 1, variáveis sintéticas e limite externo de 10 minutos. Salva TAP, spec/stdout, stderr, comando, duração, exit code, sinal e erro de spawn em `%TEMP%\arenago-ref03-t071-v1-*`. Zero casos, falhas, skips, cancelamentos ou TODOs impedem a aprovação. Se novas falhas aparecerem após os pontos inicialmente interrompidos, usar a nova evidência para diagnóstico.

```powershell
$runner = Join-Path $env:TEMP 'arenago-ref03-t071-r1-8e77a7b6d50543628dc46fe761c56f7c/run-t071-v1.cjs'
node $runner 'C:\DoJob\ProgramacaoMobile'
$LASTEXITCODE
```

A R1 executou somente inspeções e verificações estáticas. A T07.1 segue reprovada na última execução integrada. A revalidação funcional precisa confirmar as verificações interrompidas. A T07.2 e a homologação Expo seguem pendentes.

### Integridade da R1

Base `68b9941f7fe586553b21f0775cec57b32d3147bc`, branch `develop`, staging vazio. O SHA-256 de entrada foi confirmado como `09472661A38F323E514F65507D39E45B9B9495FB254B79AB61122F037A1F6956`. O cumulativo passa de 60 para 63 caminhos de conteúdo, com 58 seções preservadas byte a byte. O arquivo `.gitattributes` permanece não rastreado, com SHA-256 `F803B3FD475AB287C66A0CAA67F0487FB976C643E6A38E2CC6E3D8F09B960FF7`. Os 594 caminhos e hashes de `backend/dist` correspondem antes e depois ao manifesto autenticado `CD66CEDF32DD03E7F11FEC58330C08B387F5926BCD333B9B2CC09479EDA82A65`. O cumulativo exclui `dist`, `.gitattributes`, logs e executores temporários. O SHA final é informado fora do próprio patch.

Babel e `node --check` aprovaram os quatro CJS editados. A sintaxe do executor também passou em `node --check`. UTF-8 estrito conferido nos 63 caminhos e no patch. `git diff --check` retornou 0. Em cópia temporária da base com finais de linha do Git, `git apply --check --whitespace=error` e a aplicação direta passaram. Os 63 arquivos reconstruíram o working tree, com diferenças limitadas a CRLF/LF em 43 arquivos. A aplicação reversa com a mesma verificação de whitespace restaurou os hashes da base.

## T07.1-V3 — Encerramento técnico da validação frontend

A campanha integrada inicial preserva seu resultado histórico de 1.577/1.628, com 51 falhas, sem skips, cancelamentos ou TODOs, exit code 1. A R1 identificou quatro causas e ajustou somente testes e infraestrutura de testes. Os 47 erros `CatalogIcon/createElement` vinham do harness, uma falha vinha do mock Home sem `useEffect`, duas eram expectativas do Participante incompatíveis com tokens e estados já aprovados, e uma era o inventário Staff desatualizado. Nenhum código de produção foi alterado. A comparação com a base foi estática e não constitui execução dos testes naquela base.

A T07.1-V1 executou integralmente as 15 suítes selecionadas e passou 373/373, exit code 0, sem falhas, skips, cancelamentos ou TODOs. Duração do processo 239.269,5005 ms e TAP 239.093,4093 ms. A reconciliação individual dos 51 cenários foi concluída antes da campanha completa. Todos tiveram resultado aprovado no TAP da V1. O caso R04 do Participante passou após a alteração documentada de título, preservando a mesma finalidade e verificações.

A T07.1-V2 executou os 90 arquivos frontend da campanha inicial. O inventário e os argumentos de execução corresponderam aos 90 arquivos atuais; os 1.628 casos históricos foram preservados. Resultado 1.628/1.628, zero falhas, skips, cancelamentos e TODOs, exit code 0, sinal e erro de execução nulos. O stderr ficou vazio. Processo 404.018,9567 ms e TAP 403.902,5043 ms. Ambiente sintético com Node v24.15.0, concorrência 1, `NODE_ENV=test`, `TZ=UTC` e API apontada para loopback. Evidências em `%TEMP%\arenago-ref03-t071-v2-evidence`. As campanhas inicial, V1 e V2 são distintas e sobrepostas, não se somam.

O TAP V2 confirmou os 51 cenários anteriormente reprovados, AUD-01/AUD-05, os casos REF03 STAFF-R1, as três regressões T06-R2, descarte de leitura ao abrir perfil, retorno ao BI individual, ADMIN-10 e regressões frontend administrativas, Staff e Participante exercitadas nas 90 suítes. Isso comprova as asserções exercitadas. Não comprova integração PostgreSQL, execução backend, comportamento nativo do Expo ou homologação visual.

As verificações estáticas registradas na T07.1 e R1 cobriram sintaxe Babel e `node --check` dos arquivos alterados, UTF-8 estrito e `git diff --check`. O app não dispõe de scripts próprios de lint ou typecheck. T07.1-V3.1 autenticou esses registros e conferiu o cumulativo atualizado. A T07.1 está tecnicamente encerrada com a suíte frontend completa aprovada. T07.2 backend, T07.3 integração PostgreSQL, T07.4 build oficial e revisão de prontidão, T07.5 consolidação final, publicação e homologação Expo permanecem pendentes. O REFINAMENTO-03 não está integralmente validado.

## T07.2-R1 — Diagnóstico da campanha integrada backend e guardas de migrations

A tentativa do Codex terminou antes de descobrir casos. O tsx falhou com `uv_os_get_passwd returned ENOMEM`, exit code 1. O operador executou a campanha A manualmente com Node v24.15.0, `--import tsx`, concorrência 1, `tsconfig.test.json`, dotenv inexistente, os quatro TTLs e URLs sintéticas na porta 1. O inventário contém 102 arquivos elegíveis (101 TS e `staff-homolog-diagnostics.test.cjs`) e 56 integrações físicas reservadas. Os caminhos e argumentos efetivos estão em `inventory.json` e `command.json`.

A execução manual teve **1.592/1.624 aprovados e 32 reprovações**, sem skips, cancelamentos ou TODOs. Exit code 1, sinal e erro de spawn nulos, stdout e stderr vazios, processo de 173.049,9604 ms e TAP de 172.939,7491 ms. Um dos 32 resultados pertence a um subprocesso encerrado sem casos internos registrados. As campanhas anteriores continuam separadas. O TAP, spec, resultado, inventário e verificações de integridade estão em `%TEMP%\arenago-ref03-t072-a-manual-v2-JpWcA8`.

### Causas e correções

| Arquivo | Falhas | Evidência |
| --- | ---: | --- |
| `admin-event-operations-db-guard.test.ts` | 26 | O checkout com 13 entradas era rejeitado antes de criar o pool falso. Os nove resultados além dos 17 inicialmente apontados são 302–310, que exercitam falhas injetadas, scheduler desabilitado e liberações. |
| `push-migration.test.ts` | 2 | A mesma rejeição impedia as verificações positivas LF/CRLF e de hashes físicos do Drizzle nos três consumidores. |
| `queue-recent-results-index.test.ts` | 1 | A contagem fixa de 12 confundia o prefixo da 0012 com o tamanho do journal atual. |
| `staff-a4-homolog-fixture.test.ts` e `staff-homolog-fixture.test.ts` | 1 + 1 | As duas implementações de `expectedMigrations` ainda exigiam exatamente 12 entradas no checkout. |
| `experiences-http.test.ts` | 1 | Encerramento do processo filho sem asserção identificada. Causa indeterminada. |

A guarda Admin de operações e as duas fixtures Staff mantêm o **histórico físico exato 0001–0009**. A validação compartilhada em `backend/scripts/verify-historical-migration-checkout.cjs` reconhece os sufixos 0010–0013 só no checkout. Confere o journal histórico, os nove SQLs do prefixo e os sufixos por tag, posição, timestamp e SHA-256 canônico LF. A 0013 tem `idx=12`, versão 7, timestamp `1796385600003` e breakpoints habilitados. O SQL de hash LF `e23e226f7b113a4309f7ebea1bd5eb144d797d15086a9a164b34f0d1d7dd50c2` adiciona `events.icon_key`, `events.location` e `ck_events_icon`. O snapshot `0013_snapshot.json` de hash LF `e9462220d4b8cbc2b95fddcc75958b83139f012b8fb495eb4ecdfdc27691d540` encadeia com `0011_snapshot.json`, da migration 0012. A comparação dos snapshots identificou mudanças somente em `public.events`.

A guarda Admin confere que a lista 0001–0009 devolvida pelo Drizzle coincide com o verificador. As duas fixtures Staff o reutilizam em `expectedMigrations`. A normalização LF/CRLF serve para autenticar o checkout. Os hashes físicos são calculados sobre os bytes originais. Continuam vigentes identidade, role, privilégios e vínculos, tabelas, histórico aplicado, ausência de dados incompatíveis, autorização explícita, leitura, rollback, release, end, agregação de falhas e sanitização. O erro de checkout impede bootstrap antes de qualquer pool.

O teste da 0012 fixa os 12 registros históricos e seus SQLs canônicos, preserva a posição da 0012 e compara os snapshots para provar que só os dois índices previstos foram adicionados. As regressões acrescentadas cobrem conteúdo adulterado no prefixo e na 0013, migration futura desconhecida, quebra de encadeamento e histórico físico com checkout até 0013. As verificações de journal fora de ordem, LF/CRLF e rejeição de 0010 física também são preservadas. Os casos Staff existentes continuam usando clientes simulados.

Arquivos alterados nesta correção de infraestrutura: o verificador novo, `prepare-staff-homologation.cjs`, `prepare-staff-a4-homologation.cjs` e `admin-event-operations-db-guard.ts`. Os testes alterados são `admin-event-operations-db-guard.test.ts`, `push-migration.test.ts` e `queue-recent-results-index.test.ts`. Código de produção, schema, SQL, journal e snapshots preservados.

### Subprocesso HTTP

O TAP registra `experiences-http.test.ts:1:1`, `ERR_TEST_FAILURE`, 3.482,5382 ms, status Windows `3221226505 (0xC0000409)` e sinal nulo. O último caso antes dele pertence à suíte anterior, de validação interna E08.14. O spec só registra `test failed`, sem stack da aplicação e sem resultados dos 12 casos HTTP do arquivo. O teste, o módulo, o controller, o serviço e o módulo de banco coincidem com a base nos pontos inspecionados. O harness usa um servidor Nest local com serviços simulados, fecha o app no teardown e também verifica DI do módulo real e pool sem conexões. Os logs não identificam se a interrupção ocorreu no carregamento, inicialização, casos ou teardown. O código e o teste HTTP foram preservados.

Executar o arquivo completo isoladamente. Se a saída Windows reaparecer sem stack, correlacionar horário e processo com o evento local de falha do aplicativo para identificar código da exceção e módulo com falha. Se a fase ainda estiver indefinida, preparar instrumentação em cópia temporária nos imports, bootstrap, DI e teardown em etapa autorizada. O status sozinho não comprova defeito funcional, dependência nativa ou relação com o refinamento.

### Inventário nominal das 32 reprovações

Os IDs são do TAP original. A linha é a do frame de teste ou da localização do subprocesso. O erro comum do grupo Admin e dos positivos de push foi `Journal do checkout incompatível com o prefixo 0001–0009 e os sufixos aprovados 0010–0012`, em `checkoutMigrations`. TAP e spec preservam esperados, erros e pilhas individuais.

| TAP | Arquivo e linha | Cenário | Erro ou verificações interrompidas |
| ---: | --- | --- | --- |
| 276 | admin-event-operations-db-guard.test.ts:99 | ADMIN-08 guarda captura o baseline antes do bootstrap na transação somente leitura | Baseline, transação somente leitura e sequência de bootstrap/limpeza. |
| 277 | admin-event-operations-db-guard.test.ts:113 | ADMIN-08 guarda impede bootstrap com jogo ausente | Motivo específico da rejeição do baseline e sequência de rollback/liberação. |
| 278 | admin-event-operations-db-guard.test.ts:113 | ADMIN-08 guarda impede bootstrap com versão ausente | Motivo específico da rejeição do baseline e sequência de rollback/liberação. |
| 279 | admin-event-operations-db-guard.test.ts:113 | ADMIN-08 guarda impede bootstrap com índice inválido | Motivo específico da rejeição do baseline e sequência de rollback/liberação. |
| 280 | admin-event-operations-db-guard.test.ts:113 | ADMIN-08 guarda impede bootstrap com efeito persistente no INSERT ignorado | Motivo específico da rejeição do baseline e sequência de rollback/liberação. |
| 289 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita banco efetivo antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 290 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita porta efetiva antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 291 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita endereço efetivo antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 292 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita usuário efetivo antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 293 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita usuário da sessão antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 294 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita superusuário antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 295 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita membro de outra role antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 296 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita tabela ausente antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 297 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita migration 0009 ausente antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 298 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita sufixo 0010 fora da campanha antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 299 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita migration divergente antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 300 | admin-event-operations-db-guard.test.ts:158 | ADMIN-07 guarda rejeita dados preexistentes antes do bootstrap | Rejeição pelo motivo do cenário, rollback, release, end e bloqueio de bootstrap/limpeza. |
| 302 | admin-event-operations-db-guard.test.ts:176 | ADMIN-07 guarda sanitiza falha em connect e impede bootstrap e limpeza | Falha injetada não alcançada. Esperava end, recebeu undefined. Verificações posteriores de liberação e ausência de bootstrap/limpeza ficaram interrompidas. |
| 303 | admin-event-operations-db-guard.test.ts:176 | ADMIN-07 guarda sanitiza falha em identity e impede bootstrap e limpeza | Falha injetada não alcançada. Esperava end, recebeu undefined. Verificações posteriores de liberação e ausência de bootstrap/limpeza ficaram interrompidas. |
| 304 | admin-event-operations-db-guard.test.ts:176 | ADMIN-07 guarda sanitiza falha em ROLLBACK e impede bootstrap e limpeza | Falha injetada não alcançada. Esperava end, recebeu undefined. Verificações posteriores de liberação e ausência de bootstrap/limpeza ficaram interrompidas. |
| 305 | admin-event-operations-db-guard.test.ts:176 | ADMIN-07 guarda sanitiza falha em release e impede bootstrap e limpeza | Falha injetada não alcançada. Esperava end, recebeu undefined. Verificações posteriores de liberação e ausência de bootstrap/limpeza ficaram interrompidas. |
| 306 | admin-event-operations-db-guard.test.ts:176 | ADMIN-07 guarda sanitiza falha em end e impede bootstrap e limpeza | Falha injetada não alcançada. Esperava end, recebeu undefined. Verificações posteriores de liberação e ausência de bootstrap/limpeza ficaram interrompidas. |
| 307 | admin-event-operations-db-guard.test.ts:185 | ADMIN-07 guarda encerra a pré-verificação antes do bootstrap com scheduler omitido | Pré-verificação completa, liberações e bootstrap com scheduler desabilitado. |
| 308 | admin-event-operations-db-guard.test.ts:185 | ADMIN-07 guarda encerra a pré-verificação antes do bootstrap com scheduler false | Pré-verificação completa, liberações e bootstrap com scheduler desabilitado. |
| 309 | admin-event-operations-db-guard.test.ts:195 | ADMIN-07 guarda preserva falhas simult?neas em release, end e tenta todas as libera??es | Esperava AggregateError e recebeu Error da checagem inicial. Agregação, sanitização por erro e liberações não alcançadas. |
| 310 | admin-event-operations-db-guard.test.ts:195 | ADMIN-07 guarda preserva falhas simult?neas em identity, ROLLBACK, release, end e tenta todas as libera??es | Esperava AggregateError e recebeu Error da checagem inicial. Agregação, sanitização por erro e liberações não alcançadas. |
| 41 | experiences-http.test.ts:1 | test\unit\experiences-http.test.ts | Subprocesso 3221226505 (0xC0000409), ERR_TEST_FAILURE. Nenhum caso interno registrado. Causa indeterminada. |
| 1184 | push-migration.test.ts:33 | P02-C guardas aprovam sufixos em LF sem normalizar hashes fisicos | Aceitação do checkout e comparação dos hashes físicos com Drizzle nos três consumidores. |
| 1185 | push-migration.test.ts:33 | P02-C guardas aprovam sufixos em CRLF sem normalizar hashes fisicos | Aceitação do checkout e comparação dos hashes físicos com Drizzle nos três consumidores. |
| 1238 | queue-recent-results-index.test.ts:48 | REF01 migration 0012 preserva o prefixo do journal e acrescenta somente os dois índices ao snapshot | Esperava 12 entradas no journal e recebeu 13. Identidade final da 0012 e comparação exata dos snapshots não alcançadas. |
| 1309 | staff-a4-homolog-fixture.test.ts:46 | verificação de destino e migrations usa somente consultas e falha fechada | Journal incompatível. Comparação do histórico físico, identidade, role, controles e leitura fechada não alcançadas. |
| 1427 | staff-homolog-fixture.test.ts:26 | verificação de destino e migrations usa somente consultas e falha fechada | Journal incompatível. Comparação do histórico físico, identidade, role, controles e leitura fechada não alcançadas. |

### Revalidação dirigida T07.2-V1

Em PowerShell com Node v24.15.0, dependências locais e Luna Medium, executar cada grupo uma vez:

```powershell
$runner = Join-Path $env:TEMP 'arenago-ref03-t072-r1-aaacf318df2a4726bcdf2234add72416/run-t072-v1.cjs'
node $runner 'C:\DoJob\ProgramacaoMobile' guards
$LASTEXITCODE
node $runner 'C:\DoJob\ProgramacaoMobile' http
$LASTEXITCODE
```

O grupo `guards` inclui os arquivos completos `admin-event-operations-db-guard.test.ts`, `push-migration.test.ts`, `queue-recent-results-index.test.ts`, `staff-a4-homolog-fixture.test.ts`, `staff-homolog-fixture.test.ts` e `staff-homolog-diagnostics.test.cjs`. O grupo separado `http` contém `experiences-http.test.ts`. Os consumidores físicos da guarda (`admin-close-http`, `admin-external-queue-http` e `admin-experience-templates`) permanecem reservados à T07.3 e dependem de autorização e destinos compatíveis com suas guardas.

O executor usa `--import tsx`, `shell=false`, argumentos separados, concorrência 1, timeout de 10 minutos por grupo, variáveis sintéticas, quatro TTLs e dotenv inexistente. Cada invocação registra comando, TAP, spec, stdout, stderr, duração, exit code, signal, erro de subprocesso e contagens em `%TEMP%\arenago-ref03-t072-v1-*`. As verificações desta R1 são estáticas. A revalidação funcional e as campanhas oficiais B–E permanecem pendentes.

## T07.2-R2 - Correcao textual

A campanha manual T07.2-V1 teve guards 58/66, exit 1, processo 4172,5291 ms e TAP 4073,0061 ms; HTTP 12/12, exit 0, processo 3381,9499 ms e TAP 3289,2249 ms. Ambos sem skips, cancelamentos ou TODOs. Evidencias: %TEMP%/arenago-ref03-t072-v1-guards-2JraeQ e %TEMP%/arenago-ref03-t072-v1-http-ixKlP2. O encerramento HTTP anterior nao foi reproduzido; sua causa permanece indeterminada.

As 31 falhas originais de migrations foram aprovadas: Admin TAP anterior 276-280, 289-300 e 302-310; push 1184-1185; indice 1238; fixtures Staff 1309 e 1427. Os dois nomes Staff identicos pertencem a arquivos distintos.

Falhas atuais TAP 39-46: adulteracao das migrations 0009, 0010, 0011, 0012 e 0013; journal fora de ordem; migration desconhecida; e quebra do encadeamento do snapshot 0013. Os casos 0010, 0011, 0012 e journal fora de ordem passaram anteriormente; os outros quatro foram acrescentados na R1. O byte 3F no codigo e no TAP comprova corrupcao da mensagem da guarda. Restaurados o acento e os separadores na mensagem e no comentario introduzido na R1. Outros caracteres corrompidos ja estavam na base e foram preservados. Regras, regex e hashes permanecem iguais.

Revalidacao pendente: executar uma vez as seis suites completas pelo runner %TEMP%/arenago-ref03-t072-r1-aaacf318df2a4726bcdf2234add72416/run-t072-v1.cjs com argumentos raiz do repositorio e guards, Node v24.15.0. Nao repetir HTTP nesta etapa. Nenhum teste executado na R2.


### T07.2-V4 — Consolidação documental das campanhas A–E

**Aprovação técnica: 5/5 campanhas.** Reconciliação realizada diretamente sobre o ZIP de evidências fornecido pelo operador, sem repetir testes ou checagens. O encerramento documental depende da gravação desta seção e da validação do cumulativo no checkout local.

Fonte: `ArenaGO_T072_V4_evidencias_20261209_215944.zip` (SHA-256 `17C6915600DCE43669E190E49E225E22E3743BD1E954FF4D2CF0132BAD606B09`). Foram lidos os `command.json`, `inventory.json` quando presentes, `result.json`, TAP e spec das campanhas funcionais e stdout/stderr da campanha E. As campanhas B–D e a tentativa E bloqueada são registradas conforme os resultados fornecidos pelo operador; os respectivos logs brutos não integram o ZIP.

#### Campanhas funcionais

| Campanha | Testes | Pass | Fail | Exit | Processo (ms) | TAP (ms) | Evidência em %TEMP% |
|---|---:|---:|---:|---:|---:|---:|---|
| 01-inicial | 1624 | 1592 | 32 | 1 | 173049.9604 | 172939.7491 | `arenago-ref03-t072-a-manual-v2-JpWcA8` |
| 02-v1-guards | 66 | 58 | 8 | 1 | 4172.5291 | 4073.0061 | `arenago-ref03-t072-v1-guards-2JraeQ` |
| 03-v1-http | 12 | 12 | 0 | 0 | 3381.9499 | 3289.2249 | `arenago-ref03-t072-v1-http-ixKlP2` |
| 04-v11-guards | 66 | 66 | 0 | 0 | 3559.0364 | 3454.5847 | `arenago-ref03-t072-v1-guards-DdvAQT` |
| 05-v2-completo | 1640 | 1640 | 0 | 0 | 206266.3336 | 206166.2963 | `arenago-ref03-t072-v2-full-I4RihV` |

Todas as execuções acima têm zero skips, cancelamentos e TODOs. Node v24.15.0, concorrência 1, `--import tsx`, `TSX_TSCONFIG_PATH=tsconfig.test.json`, `NODE_ENV=test`, `TZ=UTC`, dotenv inexistente e URLs sintéticas em 127.0.0.1:1. A V2 completa foi executada entre 2026-12-10T00:30:00.978Z e 2026-12-10T00:33:27.245Z, exit 0, signal/error nulos, stderr vazio. A inicial registrou um subprocesso HTTP encerrado com 3221226505 (0xC0000409); a causa permanece indeterminada, não reproduzida no isolamento nem na V2.

#### Inventário nominal

Os dois command.json têm 110 argumentos, oito opções/valores do executor e os mesmos 102 caminhos de teste na mesma ordem. A lista extraída de args coincide exatamente com inventory.json/unit de cada campanha e com o inventário embutido nos respectivos result.json. 101 TS + 1 CJS; 102 únicos, sem filtros por nome, sem integrações físicas. Os dois inventários physical também são idênticos, 56 caminhos únicos reservados à T07.3; other vazio. O TAP tem 1572/1588 registros principais e 52/52 registros aninhados, distribuídos nos mesmos seis grupos pais (3, 13, 7, 6, 9 e 14). A comparação usou profundidade, título e ocorrência, preservou a ordem dos 1623 registros comuns e conferiu a hierarquia dos subtestes. Não se atribuem contagens individuais a arquivos sem fronteiras explícitas nos TAPs; a diferença por arquivo foi identificada pela reconciliação nominal, pelos stacks e pelas campanhas dirigidas.

Lista comum dos 102 arquivos (relativos a backend):

```text
test/unit/absent.test.ts
test/unit/access-code.test.ts
test/unit/admin-audience.test.ts
test/unit/admin-bi.test.ts
test/unit/admin-close-http.test.ts
test/unit/admin-close.test.ts
test/unit/admin-configuration-http.test.ts
test/unit/admin-configuration.test.ts
test/unit/admin-event-operations-db-guard.test.ts
test/unit/admin-experience-templates.test.ts
test/unit/admin-external-queue-http.test.ts
test/unit/admin-external-queue.test.ts
test/unit/admin-general-bi-http.test.ts
test/unit/admin-general-bi.test.ts
test/unit/admin-role-management-db-guard.test.ts
test/unit/admin-role-management-http.test.ts
test/unit/admin-role-management-service.test.ts
test/unit/admin-role-management.test.ts
test/unit/admin-schedule-http.test.ts
test/unit/admin-schedule.test.ts
test/unit/admin-two-factor.unit.test.ts
test/unit/auth-stable-session-http.test.ts
test/unit/auth.unit.test.ts
test/unit/bootstrap-password-reset-r1.test.ts
test/unit/call-next.test.ts
test/unit/complete.test.ts
test/unit/email-verification-http.test.ts
test/unit/email-verification-mailer.test.ts
test/unit/email-verification.test.ts
test/unit/evaluation-read-http.test.ts
test/unit/evaluation-read.test.ts
test/unit/evaluation-write-http.test.ts
test/unit/evaluation-write.test.ts
test/unit/event-availability.test.ts
test/unit/event-closure-scheduler.test.ts
test/unit/event-closure.test.ts
test/unit/event-entry-window.test.ts
test/unit/event-operational-capacity.test.ts
test/unit/experience-queue-control-http.test.ts
test/unit/experience-queue-control.test.ts
test/unit/experiences-http.test.ts
test/unit/experiences.test.ts
test/unit/external-queue.test.ts
test/unit/first-admin-bootstrap-db-guard.test.ts
test/unit/first-admin-bootstrap.test.ts
test/unit/fixture-lock-transaction.test.ts
test/unit/join-eligibility.test.ts
test/unit/join-idempotency.test.ts
test/unit/k03-cleanup.unit.test.ts
test/unit/mutation-session-http.test.ts
test/unit/participant-admission-db-guard.test.ts
test/unit/participant-admission-http.test.ts
test/unit/participant-admission-intents-http.test.ts
test/unit/participant-admission-intents.test.ts
test/unit/participant-admission-precision.test.ts
test/unit/participant-completed-experiences.test.ts
test/unit/participant-queue-http.test.ts
test/unit/participation-lifecycle-http.test.ts
test/unit/participation-lifecycle.test.ts
test/unit/participations-read-db-guard.unit.test.ts
test/unit/password-reset-http.test.ts
test/unit/password-reset.test.ts
test/unit/profile-games.unit.test.ts
test/unit/profile-statistics.unit.test.ts
test/unit/push-installations-http.test.ts
test/unit/push-installations-service.test.ts
test/unit/push-migration.test.ts
test/unit/push-notifications.test.ts
test/unit/queue-entry-di.test.ts
test/unit/queue-entry.test.ts
test/unit/queue-recent-results-index.test.ts
test/unit/queue-state.test.ts
test/unit/queue-withdrawal.test.ts
test/unit/refinamento03-creation.test.ts
test/unit/refinamento03-reads.test.ts
test/unit/schema.test.ts
test/unit/staff-a4-homolog-fixture.test.ts
test/unit/staff-call-publication.test.ts
test/unit/staff-called-removal-http.test.ts
test/unit/staff-called-removal.test.ts
test/unit/staff-entry-call.test.ts
test/unit/staff-entry-http.test.ts
test/unit/staff-entry.test.ts
test/unit/staff-history-http.test.ts
test/unit/staff-history.test.ts
test/unit/staff-homolog-diagnostics.test.cjs
test/unit/staff-homolog-fixture.test.ts
test/unit/staff-http.test.ts
test/unit/staff-idempotency-schema-preparation.test.ts
test/unit/staff-queries-http.test.ts
test/unit/staff-queries.test.ts
test/unit/staff-station-operational-http.test.ts
test/unit/staff-station-operational.test.ts
test/unit/station-availability-http.test.ts
test/unit/station-availability.test.ts
test/unit/test-db-guard.unit.test.ts
test/unit/totp-activation-crypto.test.ts
test/unit/totp-activation-http.test.ts
test/unit/totp-activation-service.test.ts
test/unit/totp-enrollment-http.test.ts
test/unit/totp-enrollment-service.test.ts
test/unit/trusted-proxy.test.ts
```

#### Diferença exata de 16 resultados

| Arquivo | Variação | Composição |
|---|---:|---|
| `admin-event-operations-db-guard.test.ts` | +1 | Novo caso de rejeição de checkout completo 0013 fora da campanha física |
| `push-migration.test.ts` | +4 | Adulteração 0009 e 0013, migration desconhecida e quebra de encadeamento |
| `experiences-http.test.ts` | +11 | 12 casos executados no lugar de 1 registro de falha do subprocesso |
| Outros arquivos | 0 | Nenhum outro título/ocorrência acrescentado ou removido |
| **Total** | **+16** | **1624 + 5 + 12 − 1 = 1640** |

Os cinco novos cenários da R1 foram aprovados na V2:

| TAP V2 | Cenário |
|---:|---|
| 299 | ADMIN-07 guarda rejeita checkout completo até 0013 fora da campanha antes do bootstrap |
| 1198 | P02-C guardas recusam conteudo alterado em 0009_experience_templates, mesmo com fim de linha valido |
| 1202 | P02-C guardas recusam conteudo alterado em 0013_event_presentation, mesmo com fim de linha valido |
| 1204 | REF03 guardas recusam migration desconhecida mesmo com journal contínuo e SQL presente |
| 1205 | REF03 guardas recusam quebra do encadeamento do snapshot 0013 |

Os doze casos HTTP constam como aprovados no isolamento e na V2; o registro inicial `test/unit/experiences-http.test.ts` (TAP 41, erro de subprocesso) não reaparece:

| TAP isolado | TAP V2 | Cenário |
|---:|---:|---|
| 1 | 869 | E08.3 HTTP 200 delega consulta E06 e serializa data UTC sem kind |
| 2 | 870 | E08.3 HTTP aceita lista vazia para titular autorizado |
| 3 | 871 | E08.3 HTTP exige sessão antes de consultar serviço |
| 4 | 872 | E08.3 HTTP ignora identidade forjada e não exige Staff ou Idempotency-Key |
| 5 | 873 | E08.3 HTTP valida UUID e normaliza eventId |
| 6 | 874 | E08.3 HTTP access_denied vira 404 neutro sem detalhes do evento |
| 7 | 875 | E08.3 HTTP erro inesperado vira 500 sem SQL ou dados privados |
| 8 | 876 | E08.3 HTTP seleciona exatamente os campos públicos em todos os níveis |
| 9 | 877 | E08.3 HTTP preserva contagens e disponibilidade do serviço sem recalcular ou mutar |
| 10 | 878 | P02-A HTTP serializa completedCount da experiência e de cada estação, inclusive zero, sem recalcular |
| 11 | 879 | E08.3 Nest resolve controller, serviço E06 e EventsService reais sob tsx |
| 12 | 880 | P02 HTTP preserva icone cadastrado e template ausente |

#### Revalidação nominal das 31 falhas de migrations

Todas as linhas abaixo estavam `not ok` na campanha inicial e estão `ok` na V1 (antes da R2), V1.1 e V2. As duas fixtures têm títulos iguais, desambiguados pela ordem e pelos stacks da inicial; V1.1 TAP 53 e 65 correspondem às duas ocorrências, respectivamente.

| Arquivo | TAP inicial | TAP V1.1 | TAP V2 | Cenário |
|---|---:|---:|---:|---|
| `admin-event-operations-db-guard.test.ts` | 276 | 1 | 276 | ADMIN-08 guarda captura o baseline antes do bootstrap na transação somente leitura |
| `admin-event-operations-db-guard.test.ts` | 277 | 2 | 277 | ADMIN-08 guarda impede bootstrap com jogo ausente |
| `admin-event-operations-db-guard.test.ts` | 278 | 3 | 278 | ADMIN-08 guarda impede bootstrap com versão ausente |
| `admin-event-operations-db-guard.test.ts` | 279 | 4 | 279 | ADMIN-08 guarda impede bootstrap com índice inválido |
| `admin-event-operations-db-guard.test.ts` | 280 | 5 | 280 | ADMIN-08 guarda impede bootstrap com efeito persistente no INSERT ignorado |
| `admin-event-operations-db-guard.test.ts` | 289 | 14 | 289 | ADMIN-07 guarda rejeita banco efetivo antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 290 | 15 | 290 | ADMIN-07 guarda rejeita porta efetiva antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 291 | 16 | 291 | ADMIN-07 guarda rejeita endereço efetivo antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 292 | 17 | 292 | ADMIN-07 guarda rejeita usuário efetivo antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 293 | 18 | 293 | ADMIN-07 guarda rejeita usuário da sessão antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 294 | 19 | 294 | ADMIN-07 guarda rejeita superusuário antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 295 | 20 | 295 | ADMIN-07 guarda rejeita membro de outra role antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 296 | 21 | 296 | ADMIN-07 guarda rejeita tabela ausente antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 297 | 22 | 297 | ADMIN-07 guarda rejeita migration 0009 ausente antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 298 | 23 | 298 | ADMIN-07 guarda rejeita sufixo 0010 fora da campanha antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 299 | 25 | 300 | ADMIN-07 guarda rejeita migration divergente antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 300 | 26 | 301 | ADMIN-07 guarda rejeita dados preexistentes antes do bootstrap |
| `admin-event-operations-db-guard.test.ts` | 302 | 28 | 303 | ADMIN-07 guarda sanitiza falha em connect e impede bootstrap e limpeza |
| `admin-event-operations-db-guard.test.ts` | 303 | 29 | 304 | ADMIN-07 guarda sanitiza falha em identity e impede bootstrap e limpeza |
| `admin-event-operations-db-guard.test.ts` | 304 | 30 | 305 | ADMIN-07 guarda sanitiza falha em ROLLBACK e impede bootstrap e limpeza |
| `admin-event-operations-db-guard.test.ts` | 305 | 31 | 306 | ADMIN-07 guarda sanitiza falha em release e impede bootstrap e limpeza |
| `admin-event-operations-db-guard.test.ts` | 306 | 32 | 307 | ADMIN-07 guarda sanitiza falha em end e impede bootstrap e limpeza |
| `admin-event-operations-db-guard.test.ts` | 307 | 33 | 308 | ADMIN-07 guarda encerra a pré-verificação antes do bootstrap com scheduler omitido |
| `admin-event-operations-db-guard.test.ts` | 308 | 34 | 309 | ADMIN-07 guarda encerra a pré-verificação antes do bootstrap com scheduler false |
| `admin-event-operations-db-guard.test.ts` | 309 | 35 | 310 | ADMIN-07 guarda preserva falhas simult?neas em release, end e tenta todas as libera??es |
| `admin-event-operations-db-guard.test.ts` | 310 | 36 | 311 | ADMIN-07 guarda preserva falhas simult?neas em identity, ROLLBACK, release, end e tenta todas as libera??es |
| `push-migration.test.ts` | 1184 | 37 | 1196 | P02-C guardas aprovam sufixos em LF sem normalizar hashes fisicos |
| `push-migration.test.ts` | 1185 | 38 | 1197 | P02-C guardas aprovam sufixos em CRLF sem normalizar hashes fisicos |
| `queue-recent-results-index.test.ts` | 1238 | 50 | 1254 | REF01 migration 0012 preserva o prefixo do journal e acrescenta somente os dois índices ao snapshot |
| `staff-a4-homolog-fixture.test.ts` | 1309 | 53 | 1325 | verificação de destino e migrations usa somente consultas e falha fechada |
| `staff-homolog-fixture.test.ts` | 1427 | 65 | 1443 | verificação de destino e migrations usa somente consultas e falha fechada |

#### Revalidação das oito falhas textuais

Na R1, a mensagem da guarda passou a conter `incompat?vel` em vez de `incompatível` e separadores corrompidos. Os testes negativos rejeitaram os cenários, mas falharam na asserção da mensagem. A inspeção dos bytes do código-fonte foi informada pelo operador na R2; TAP e spec do ZIP confirmam a divergência em execução. R2 restaurou a mensagem, sem mudar regex, lógica ou asserções segundo o registro do operador. Quatro casos já existiam na inicial (0010, 0011, 0012 e journal fora de ordem), quatro foram introduzidos na R1.

| TAP V1 (fail) | TAP V1.1 (pass) | TAP V2 (pass) | Cenário |
|---:|---:|---:|---|
| 39 | 39 | 1198 | P02-C guardas recusam conteudo alterado em 0009_experience_templates, mesmo com fim de linha valido |
| 40 | 40 | 1199 | P02-C guardas recusam conteudo alterado em 0010_admin_totp_enrollment, mesmo com fim de linha valido |
| 41 | 41 | 1200 | P02-C guardas recusam conteudo alterado em 0011_push_installations, mesmo com fim de linha valido |
| 42 | 42 | 1201 | P02-C guardas recusam conteudo alterado em 0012_queue_recent_results_index, mesmo com fim de linha valido |
| 43 | 43 | 1202 | P02-C guardas recusam conteudo alterado em 0013_event_presentation, mesmo com fim de linha valido |
| 44 | 44 | 1203 | P02-C guardas recusam journal fora de ordem apesar de hashes de SQL aprovados |
| 45 | 45 | 1204 | REF03 guardas recusam migration desconhecida mesmo com journal contínuo e SQL presente |
| 46 | 46 | 1205 | REF03 guardas recusam quebra do encadeamento do snapshot 0013 |

#### Cenários relevantes do REFINAMENTO-03

Os registros abaixo da V2 estão todos `ok`. A identificação é nominal, não uma nova inspeção das asserções ou prova de comportamento em banco físico.

| TAP V2 | Cenário |
|---:|---|
| 42 | ADMIN-10.1 civil birthdays, all boundaries, leap day and event timezone |
| 43 | ADMIN-10.1 positive populations disclose zero, unit and unanimous cells independently |
| 44 | ADMIN-10.1 aggregate and comment SQL stays parameterized, isolated and reduced |
| 45 | ADMIN-10.1 missing snapshots do not imply incompatibility or disclose empty populations |
| 46 | ADMIN-09 query isola evento, agrega fontes independentes e usa última conclusão e saída voluntária |
| 47 | ADMIN-09 contrato distingue médias nulas de zero e mantém cinco notas |
| 49 | ADMIN-09 usa primeiro snapshot efetivamente entrado, deduplica usuário e jogos, não usa perfil atual |
| 84 | REF03 T03 HTTP valida metadata e exige experiência de catálogo |
| 85 | REF03 comentários e público: rotas, no-store, escopo, cursores e permissões |
| 86 | ADMIN-10 rotas exatas, validação, sessão, TOTP e papéis |
| 147 | REF03 T04 HTTP PATCH metadata normaliza, remove explicitamente e preserva omissão |
| 172 | ADMIN-09 BI revalida Admin, sessão e TOTP antes dos agregados |
| 173 | ADMIN-09 BI inclui evento vazio, fase oficial e snapshot de leitura consistente |
| 174 | ADMIN-10 paginação precisa, payload reduzido e predicados parametrizados |
| 175 | ADMIN-10 resumo reaproveita métricas do BI e mantém privados campos alheios ao contrato |
| 253 | ADMIN-08.D contrato estrito conserva o fingerprint personalizado e distingue o modelo |
| 254 | ADMIN-08.D-R1 valida Unicode apenas na justificativa vinculada |
| 255 | ADMIN-08.D grava nome e vínculo com lock ordenado, auditoria e resultado atômicos |
| 256 | ADMIN-08.D replay vinculado dispensa consulta ao catálogo e valida a identidade persistida |
| 257 | ADMIN-08.D recusa vinculada reverte reserva: template_not_found |
| 258 | ADMIN-08.D recusa vinculada reverte reserva: template_archived |
| 259 | ADMIN-08.D recusa vinculada reverte reserva: template_already_linked |
| 260 | ADMIN-08.D recusa vinculada reverte reserva: configuration_locked |
| 261 | ADMIN-08.D recusa vinculada reverte reserva: event_ended |
| 262 | ADMIN-08.D recusa vinculada reverte reserva: session_expired |
| 263 | ADMIN-08.D recusa vinculada reverte reserva: auditoria |
| 264 | ADMIN-08.D-R1 revalida a sessão antes de devolver conflito do INSERT vinculado |
| 265 | REF03 T04 metadata distingue omissão, remoção, Unicode e fingerprint antigo |
| 266 | REF03 T04 update metadata: {"iconKey":"vr","location":"  Arena B  "} |
| 267 | REF03 T04 update metadata: {"iconKey":null,"location":null} |
| 268 | REF03 T04 update metadata: {"name":"Nome novo"} |
| 269 | REF03 T04 metadata no-op não altera updated_at nem audita; replay não escreve |
| 270 | REF03 T04 metadata rollback e proteção {"history":true} |
| 271 | REF03 T04 metadata rollback e proteção {"ended":true} |
| 272 | REF03 T04 metadata rollback e proteção {"admin":false} |
| 273 | REF03 T04 metadata rollback e proteção {"secondFactor":false} |
| 274 | REF03 T04 metadata rollback e proteção {"fail":"audit"} |
| 275 | REF03 T04 metadata rollback e proteção {"fail":"complete"} |
| 355 | ADMIN-11 HTTP protege relatório, descoberta e exportação com no-store |
| 356 | ADMIN-11 HTTP recusa filtros inválidos antes da consulta |
| 357 | ADMIN-11 HTTP no-store em events: MISSING_ACCESS_TOKEN |
| 358 | ADMIN-11 HTTP no-store em events: INVALID_ACCESS_TOKEN |
| 359 | ADMIN-11 HTTP no-store em events: ADMIN_REQUIRED |
| 360 | ADMIN-11 HTTP no-store em events: ADMIN_2FA_REQUIRED |
| 361 | ADMIN-11 HTTP no-store em events: SESSION_EXPIRED |
| 362 | ADMIN-11 HTTP no-store em report: MISSING_ACCESS_TOKEN |
| 363 | ADMIN-11 HTTP no-store em report: INVALID_ACCESS_TOKEN |
| 364 | ADMIN-11 HTTP no-store em report: ADMIN_REQUIRED |
| 365 | ADMIN-11 HTTP no-store em report: ADMIN_2FA_REQUIRED |
| 366 | ADMIN-11 HTTP no-store em report: SESSION_EXPIRED |
| 367 | ADMIN-11 HTTP no-store em export: MISSING_ACCESS_TOKEN |
| 368 | ADMIN-11 HTTP no-store em export: INVALID_ACCESS_TOKEN |
| 369 | ADMIN-11 HTTP no-store em export: ADMIN_REQUIRED |
| 370 | ADMIN-11 HTTP no-store em export: ADMIN_2FA_REQUIRED |
| 371 | ADMIN-11 HTTP no-store em export: SESSION_EXPIRED |
| 372 | ADMIN-11 HTTP exporta eventos e instante da nova leitura com os mesmos filtros |
| 373 | ADMIN-11 aplica período padrão e rejeita filtros ambíguos e UUIDs repetidos |
| 374 | ADMIN-11 filtros civis são parametrizados e respeitam a projeção oficial |
| 375 | ADMIN-11 bloqueia leitura antes das agregações: ACCOUNT_DEACTIVATED |
| 376 | ADMIN-11 bloqueia leitura antes das agregações: ADMIN_REQUIRED |
| 377 | ADMIN-11 bloqueia leitura antes das agregações: INVALID_SESSION |
| 378 | ADMIN-11 bloqueia leitura antes das agregações: SESSION_REVOKED |
| 379 | ADMIN-11 bloqueia leitura antes das agregações: SESSION_EXPIRED |
| 380 | ADMIN-11 bloqueia leitura antes das agregações: ADMIN_2FA_REQUIRED |
| 381 | ADMIN-11 rejeita UUID inelegível antes da consulta de métricas |
| 382 | ADMIN-11 recusa escopo acima do limite de events |
| 383 | ADMIN-11 recusa escopo acima do limite de ranking |
| 384 | ADMIN-11 preflight recusa identity e encerra o pool uma vez |
| 385 | ADMIN-11 preflight recusa hash e encerra o pool uma vez |
| 386 | ADMIN-11 CSV escapa células, fórmulas e nomes e mantém valores agregados |
| 387 | ADMIN-11 CSV protege prefixos de fórmula após controles e caracteres invisíveis |
| 388 | ADMIN-11 PDF possui páginas, xref e texto português sem operadores injetáveis |
| 389 | ADMIN-11 PDF e CSV incluem os mesmos indicadores de uma visão geral preenchida |
| 1310 | REF03 T03 metadata optional and controlled |
| 1311 | REF03 T03 catalog required without deleting legacy read |
| 1312 | REF03 contagem única é aditiva nos três contratos e agregada sem joins multiplicadores |
| 1313 | REF03 cursor preciso, determinístico, estrito e SQL restrito ao evento |
| 1314 | REF03 página usa lookahead, não expõe ID de avaliação e público vazio tem seis dimensões |
| 1315 | REF03 autoriza antes de consultar existência: admin_required |
| 1316 | REF03 autoriza antes de consultar existência: admin_2fa_required |
| 1317 | REF03 autoriza antes de consultar existência: session_revoked |
| 1318 | REF03 autoriza antes de consultar existência: account_inactive |
| 1319 | REF03 autoriza antes de consultar existência: session_expired |
| 1320 | REF03 evento inexistente não se confunde com comentários/público vazios |
| 1321 | REF03 público completo reutiliza snapshots e mantém incompatibilidade e denominadores |

Os títulos confirmam cobertura nominal de contagem única aditiva, autorização/isolamento, comentários e cursor, público e snapshots/denominadores, indicadores da última conclusão e saída voluntária, metadados opcionais e normalização, catálogo e legados, arquivamento/duplicidade, PATCH omissão/null, replay/no-op/rollback e BI geral. O detalhe de participantes sem entrada e as fórmulas exatas dependem das asserções dos testes; não se afirma ter inspecionado essas asserções apenas com os logs. A atomicidade aqui permanece limitada à cobertura unitária/simulada; integrações físicas ficam na T07.3.

#### Campanhas estáticas

| Campanha | Comando | Resultado | Processo (ms) | Exit | Fonte |
|---|---|---|---:|---:|---|
| B | `tsc --project tsconfig.json --noEmit --incremental false` | Aprovado | 13972 | 0 | Relato do operador V3 |
| C | `npm.cmd run typecheck:test` | Aprovado | 19079 | 0 | Relato do operador V3 |
| D | `npm.cmd run lint` | Aprovado (src/**/*.ts e test/**/*.ts) | 14086 | 0 | Relato do operador V3 |
| E, tentativa Codex | `npm.cmd run db:check` | Bloqueio anterior à checagem: uv_os_get_passwd returned ENOMEM | 1047 | 1 | Relato do operador V3 |
| E, manual | `npm.cmd run db:check` → `drizzle-kit check` | Aprovado, Everything's fine | 1771,2945 | 0 | command/result/stdout/stderr no ZIP |

Campanha E manual: `%TEMP%/arenago-ref03-t072-v3-e-manual-jVSXAn`. Início 2026-12-10T00:43:21.190Z; término 2026-12-10T00:43:22.961Z; stdout 216 bytes; stderr 0; signal/error nulos. Comando oficial e configuração local `backend/drizzle.config.ts`, ambiente sintético, sem execução de migrate/seed. 26 arquivos de migrations/metadados e configuração preservados segundo o resultado do executor. A verificação é estática, não comprova a aplicação física de migrations.

Limitação documental: caminhos reais e logs brutos das execuções B–D e da tentativa E bloqueada não foram fornecidos no ZIP. Os resultados acima são identificados como relatos, e não como evidências brutas inspecionadas. Nenhuma campanha foi repetida para preencher essa lacuna.

#### Integridade e situação final

Os result.json da V2 e E manual registram antes/depois 70 caminhos (21 idênticos, 49 LF/CRLF, zero exclusões), 594/594 artefatos dist, zero ausentes/extras/divergentes, índice real e working tree preservados. Hash do relatório anterior à consolidação: `F400FD323A8B2B3FD7B3FF5B977BD93F4A54727E8AEB2E6B5E74726FC333002B`. Cumulativo anterior: `E617FAF3DFDE7C91FA8E7BF2E0E87E306C66EA6D1369942006FAEA0833F4A572`. Manifesto: `CD66CEDF32DD03E7F11FEC58330C08B387F5926BCD333B9B2CC09479EDA82A65`.

Campanhas técnicas A–E aprovadas: frontend 1628/1628 (resultado consolidado anterior), backend unitário/HTTP 1640/1640 (TAP e spec diretamente lidos), 3268 resultados aprovados em duas campanhas completas distintas, sem somar campanhas dirigidas sobrepostas. Quatro verificações estáticas aprovadas. T07.2 apta ao encerramento documental após validação da gravação e do novo cumulativo, com as limitações acima registradas.

Pendências: T07.3 integrações físicas PostgreSQL; T07.4 build oficial e revisão de prontidão; T07.5 consolidação da T07; publicação e homologação Expo; encerramento geral. Nenhuma autorização para commit, push, deploy ou acesso remoto é inferida deste encerramento.

## T07.3.5 — Consolidação e encerramento documental das integrações físicas

**Estado:** T07.3 tecnicamente e documentalmente concluída para as seis suítes físicas selecionadas. Esta consolidação não aprova as 56 suítes de integração, não substitui a homologação Expo e não encerra o REFINAMENTO-03. T07.4 — build oficial e revisão de prontidão — permanece como próxima etapa. Nenhum teste, build ou acesso a banco foi executado nesta atualização documental.

### T07.3.1 — Diagnóstico e seleção das integrações

O inventário do checkout contém 56 arquivos de integração física. A classificação da campanha foi:

| Classe | Quantidade | Arquivos e justificativa |
|---|---:|---|
| A — aplicáveis à mudança | 6 | `refinamento03-reads.integration.test.ts`, `admin-event-history.integration.test.ts`, `admin-bi.integration.test.ts`, `admin-audience.integration.test.ts`, `admin-general-bi.integration.test.ts` e `refinamento03-creation.integration.test.ts`. Exercitam as leituras, agregações, comentários, público, snapshots e criação/configuração alterados na T02/T03/T04. |
| B — complementar condicionada | 1 | `participations-creation.integration.test.ts`. A criação e o snapshot de participação não mudaram; a cobertura ADMIN-10.1 já tinha sido aprovada em 9/9. Foi dispensada desta campanha por não ser necessária para validar as projeções e agregações alteradas. |
| C — incompatíveis com a guarda/histórico físico | 3 | `admin-close-http.integration.test.ts`, `admin-external-queue-http.integration.test.ts` e `admin-experience-templates.integration.test.ts`. As guardas destas campanhas exigem o prefixo físico histórico de nove migrations. O terceiro arquivo também contém expectativas anteriores ao contrato de catálogo obrigatório. A presença das 13 migrations no checkout não autoriza alterar o histórico físico exigido por essas campanhas. |
| D — fora do escopo necessário | 36 | `absent.integration.test.ts`, `admin-schedule-http.integration.test.ts`, `call-next.integration.test.ts`, `complete.integration.test.ts`, `email-verification.integration.test.ts`, `email-verification-http.integration.test.ts`, `evaluation-read.integration.test.ts`, `evaluation-write.integration.test.ts`, `event-availability.integration.test.ts`, `event-operational-capacity.integration.test.ts`, `events.integration.test.ts`, `experience-queue-control.integration.test.ts`, `external-entry-calls-schema.integration.test.ts`, `external-queue.integration.test.ts`, `first-admin-bootstrap.integration.test.ts`, `mutation-session.integration.test.ts`, `participant-admission-http.integration.test.ts`, `participant-admission-intents.integration.test.ts`, `participante03-history.integration.test.ts`, `participante03-reset.integration.test.ts`, `participant-queue-http.integration.test.ts`, `participation-lifecycle.integration.test.ts`, `participations-eligibility.integration.test.ts`, `participations-idempotency.integration.test.ts`, `participations-read.integration.test.ts`, `participations-transactional-eligibility.integration.test.ts`, `push-installations.integration.test.ts`, `queue-entry.integration.test.ts`, `queue-state.integration.test.ts`, `queue-withdrawal.integration.test.ts`, `staff03-external-call-projection.integration.test.ts`, `staff-http.integration.test.ts`, `staff-idempotency-schema-preparation.integration.test.ts`, `staff-queries-http.integration.test.ts`, `station-availability-http.integration.test.ts` e `totp-activation.integration.test.ts`. Não validam diretamente os novos campos/projeções nem as agregações desta etapa. Permanecem os testes de fluxos e contratos não alterados; a seleção evita ampliar operações físicas sem necessidade. `events` e `participant-admission-http` podem depender da estrutura atual de `events`; isso é tratado como condição de ordem de publicação abaixo, não como motivo para executar aqui suítes sem mudança funcional direta. |
| E — impedimentos adicionais | 10 | `admin-configuration.integration.test.ts` e `experiences-http.integration.test.ts` contêm contratos/fixtures anteriores; `experiences.integration.test.ts` também contém expectativa de projeção preexistente desatualizada. `admin-role-management.integration.test.ts` e `admin-two-factor-login.integration.test.ts` demandam estrutura/privilégios públicos distintos; `auth.integration.test.ts` e `database.integration.test.ts` têm limpeza incompleta; `event-closure.integration.test.ts` pode executar scheduler sobre registros preexistentes; `profile-games.integration.test.ts` altera dados de catálogo/seeds; `staff05-concurrency.integration.test.ts` usa outro banco e pode deixar chamadas externas imutáveis. Não foram incluídas por risco, incompatibilidade ou escopo, sem afrouxar guardas. |

As quatro suítes que requerem manutenção futura — `admin-configuration`, `admin-experience-templates`, `experiences-http` e `experiences` — não são declaradas aprovadas. Ao atualizá-las, devem permanecer as verificações de autorização, privacidade, concorrência, isolamento, idempotência e atomicidade. Nas duas primeiras, pedidos novos precisam cumprir o contrato `templateId`; preservar replay e histórico legado não significa reenviar criação livre nem apagar intenção incerta. Nas duas últimas, atualizar projeções conforme o contrato vigente, sem remover as garantias existentes. A dispensa de `participations-creation` se baseia na ausência de mudança no serviço/snapshot e na validação histórica ADMIN-10.1, não em resultado físico novo nesta campanha.

A verificação do checkout autenticou as 13 migrations atuais; isso é distinto da guarda deliberada de nove migrations aplicada a bancos históricos específicos. O checkout não foi usado para relaxar qualquer guarda nem para reinterpretar o conteúdo do banco dedicado.

### T07.3.2 — Preflight físico local

As falhas iniciais do executor foram tratadas em versões temporárias, sem alterar código, testes ou guardas do repositório: R1 corrigiu incompatibilidade com Windows PowerShell 5.1; R2 normalizou estritamente a representação do endereço IPv4; R3 auditou e corrigiu defeitos internos do executor e ampliou os diagnósticos. A validação sintética R3 aprovou 31/31 verificações. A versão final executou o preflight somente de leitura no PostgreSQL 18.6 local, destino `127.0.0.1:55432/arenago_roles_test`, role restrita `arenago_roles_test`: 52/52, exit code 0, duração 528,8279 ms. Evidência: `%TEMP%\arenago-ref03-t0732-postgres-preflight-fd02241a7e49400bbda4c7fa99827265\result.json`, SHA-256 `82B5EB5FF8127A02AE46A12EA26282BA597A09104D08314089B28D730B24BC76`.

O preflight confirmou identidade da instância, role e ownership; privilégios limitados; histórico e hashes de 13 migrations; 28 relações públicas; 239 colunas; 310 constraints; 84 índices válidos/prontos; 20 jogos e uma versão de questionário (21 registros) e 26 relações vazias. Não havia Admin histórico. A role podia conectar, usar tabelas temporárias e ler o journal necessário, sem ser superusuária nem poder criar banco/roles, replicar ou ignorar RLS. As verificações de transação somente leitura, rollback e fechamento passaram. Não se inferem condições além dos pontos de observação registrados.

### T07.3.3 — Integrações físicas selecionadas

Evidências originais: `%TEMP%\arenago-ref03-t0733-physical-a8985a5dd20047d69df61f835a97045f`. O executor sequenciou seis suítes em Node v24.15.0, concorrência 1, no destino local autorizado, com fixtures isoladas e pós-validação. Resultados TAP por arquivo:

| Arquivo | TAP | Exit code | Duração do processo | Skipped / cancelados / TODO |
|---|---:|---:|---:|---:|
| `refinamento03-reads.integration.test.ts` | 1/1 | 0 | 2.577 ms | 0 / 0 / 0 |
| `admin-event-history.integration.test.ts` | 1/1 | 0 | 1.869 ms | 0 / 0 / 0 |
| `admin-bi.integration.test.ts` | 1/1 | 0 | 1.022 ms | 0 / 0 / 0 |
| `admin-audience.integration.test.ts` | 1/1 | 0 | 952 ms | 0 / 0 / 0 |
| `admin-general-bi.integration.test.ts` | 1/1 | 0 | 2.258 ms | 0 / 0 / 0 |
| `refinamento03-creation.integration.test.ts` | 9/9, incluindo grupo pai e oito subtestes | 0 | 7.621 ms | 0 / 0 / 0 |
| **Total observado** | **14/14 resultados TAP** | **0 em cada processo** | **16.299 ms somados nos processos** | **0 / 0 / 0** |

Todos os processos terminaram sem signal, timeout ou erro de execução; stderr foi vazio. A campanha durou 31.295,8056 ms e o launcher 31.484,4255 ms. O launcher original, contudo, registrou `approval: BLOCKED`, `stopReason: suite_failed_or_unverified` e exit code 1 por um falso positivo no detector de credenciais. Esse estado formal não é apagado nem reescrito como aprovado. A reconciliação separada concluiu aprovação técnica dos seis resultados, com base nos TAPs e verificações observáveis; não houve nova execução física.

Os 13 preflights da campanha — um inicial e seis pares antes/depois — passaram 52/52 cada, totalizando **676/676 verificações**. O preflight inicial de referência da T07.3.2 não entra nesse total. Em todos os pares, os fingerprints das 28 relações, os 21 registros, as 13 migrations e as estruturas conferidas corresponderam ao baseline. A observação `after-06` iniciou 89 ms após o término da última suíte e foi o último pós-flight físico; nenhuma outra suíte ocorreu depois. Isso confirma igualdade nos pontos observados, não exclui alterações transitórias entre observações ou concorrência fora da janela verificada.

### T07.3.3-R1 — Reconciliação do bloqueio do detector

A reconciliação está em `%TEMP%\arenago-ref03-t0733-r1-reconciliation.json`, SHA-256 `31685FB866120DBE228D03FA70425D7DC5EB9DDB39164DADB39CC7F0B6E56CFA`. Ela preserva a decisão formal original `BLOCKED` e o exit code 1 do launcher, distinguindo-os dos exit codes 0 das seis suítes. O detector procurava a senha literal e sua forma URI-encoded em qualquer substring, inclusive descrições normais, causando quatro redações no texto estático do primeiro subteste de criação. A localização dos marcadores e a reprodução foram examinadas exclusivamente com valores sintéticos; nenhuma credencial foi consultada, registrada, inferida ou reconstruída.

O inventário de 93 arquivos do pacote de evidências foi rechecado individualmente contra os SHA-256 registrados: 93 presentes, zero ausentes e zero divergentes. As saídas anteriores à sanitização não estão disponíveis; por isso não há comprovação independente do conteúdo bruto que foi redigido. A causa é sustentada pela posição dos marcadores nas descrições estáticas e pelos testes sintéticos, não por identificação de senha. A avaliação técnica reconciliada não altera retroativamente `BLOCKED`.

### T07.3.4 — Auditoria final e dívidas de manutenção

A auditoria não identificou regressão funcional impeditiva que exija correção de produção ou repetição da integração física antes da publicação. Permanecem as quatro suítes históricas a atualizar descritas acima, e não como validações aprovadas. O trabalho futuro deverá preservar suas assertions de autorização, privacidade, concorrência, isolamento, idempotência e atomicidade. Não foram criados nem modificados testes nesta consolidação.

#### Correção da matriz dos 15 ajustes originais

Os itens 01–14 permanecem conforme o escopo original e as matrizes de implementação já registradas neste relatório. A matriz anterior da T07.3.4 identificou incorretamente o item 15 como preservação do BI consolidado; essa identificação fica corrigida por esta seção. O item 15 original autorizado pelo responsável era a limpeza do Neon para preservar exclusivamente UNDB4 e UNDB5:

| Item | Escopo original | Registro histórico fornecido pelo responsável |
|---:|---|---|
| 15 | Limpeza do Neon para manter somente os eventos UNDB4 e UNDB5 e remover os demais dados dependentes. | Realizada em 07/12/2026: nove eventos antes; sete eventos excluídos; 738 registros dependentes excluídos; UNDB4 e UNDB5 preservados; produção não alterada. |

Esse é um registro histórico da etapa de limpeza, não uma verificação executada nesta campanha. Não há evidência local independente ou hashes comprobatórios disponíveis nesta consolidação; os dados são atribuídos expressamente ao registro do responsável. O BI consolidado continua documentado em separado como requisito transversal de não regressão, sem ocupar o item 15. Nenhum acesso ao Neon foi realizado para esta tarefa.

### Limitações remanescentes

- As seis integrações usam tabelas temporárias; não reproduzem integralmente todos os triggers e FKs das tabelas públicas.
- O desenho de conexões/fixtures limita a concorrência entre sessões físicas; a campanha não comprova todas as interleavings possíveis.
- Não houve campanha HTTP física integral para os novos endpoints; autorização e segundo fator são cobertos por evidências unitárias, HTTP sintéticas e históricas, conforme seus escopos.
- Fingerprints provam igualdade dos dados nos momentos observados, não ausência absoluta de alteração transitória entre eles.
- A homologação visual e funcional no Expo continua pendente.
- As quatro suítes históricas (`admin-configuration`, `admin-experience-templates`, `experiences-http`, `experiences`) ainda requerem manutenção antes de serem usadas como prova atualizada.

### Condição obrigatória de publicação

Antes de implantar o novo backend em homologação, a migration `0013_event_presentation` deve estar corretamente aplicada e autenticada no ambiente autorizado. A confirmação deverá cobrir `events.icon_key`, `events.location`, a constraint `ck_events_icon` e o registro físico correspondente à migration 0013. O lookup de eventos e o ingresso também podem depender da estrutura atualizada. Esta tarefa não aplicou migrations, não acessou o PostgreSQL e não acessou Neon ou Render. A verificação pós-aplicação e os smoke checks dependem de autorização própria.

Com essas limitações e a condição de publicação explicitadas, o diagnóstico, preflight e campanha física selecionada da T07.3 estão tecnicamente reconciliados e documentalmente encerrados. A T07.4 — build oficial e revisão de prontidão — é a próxima etapa; não foi iniciada aqui.

## T07.4 — Build oficial e revisão de prontidão

**Estado:** build oficial aprovado e revisão de prontidão local concluída. Esta etapa não executou testes, migrations, acesso a banco, publicação ou homologação Expo.

### Build oficial

O comando executado foi `npm.cmd run build`, no diretório `backend`, com Node v24.15.0. A configuração inspecionada confirma que o script chama `nest build`, usa `main` como entry point e emite em `dist`; o Nest está configurado para limpar a saída (`deleteOutDir`). Os arquivos de teste são excluídos do build de produção. Não foram encadeados migrations, seeds ou serviços remotos, e dependências/configurações oficiais do build permaneceram inalteradas.

Evidências originais: `%TEMP%/arenago-ref03-t074-848ef7c1dc49441abafd4b95316ba7c5`. `result.json` registra início em `2026-12-10T04:40:22.057Z`, término em `2026-12-10T04:40:32.998Z`, duração de 10.939,5291 ms, exit code 0, signal nulo, sem timeout e sem erro; stdout contém a execução de `nest build` e stderr tem zero bytes. Houve uma tentativa inicial do executor que parou antes de iniciar o script por configuração temporária duplicada do npm. Essa tentativa não tem exit code confiável do processo filho e não é contabilizada como build. Após corrigir o executor, houve exatamente uma execução efetiva e aprovada do build oficial.

### Artefatos compilados

O manifesto histórico de T04-V4 foi autenticado e comparado caminho a caminho com os artefatos posteriores: 594 antes e 594 depois; 594/594 hashes iguais; zero modificados, adicionados ou removidos. O manifesto novo `dist-after.csv` está no diretório de evidências acima e tem SHA-256 `98A6BC742050DD67DE80FDB06EA1A6FE31AC0C03759CFE9AD71A9AAC84CD9D35`. Ele substitui o manifesto histórico como referência para etapas posteriores, sem apagar o manifesto histórico.

Foram inventariados 198 arquivos TypeScript de produção e 198 JavaScript correspondentes, com declarações e source maps esperados. Não houve JavaScript ausente ou órfão. A verificação `node --check` passou para 198/198 arquivos compilados; ela não carrega módulos nem substitui teste funcional. `dist/main.js` é o entry point compilado. Os módulos de Histórico administrativo, resumo e BI, BI individual, comentários paginados, público, criação de eventos e metadata, catálogo, gerenciamento, projeção de experiências/estações e entrada principal foram encontrados na saída. Não foram detectados testes, fixtures, executores ou evidências QA no `dist`.

O resultado de igualdade byte a byte dos 594 artefatos é uma comparação entre builds, não comprovação de execução funcional no Render. A verificação de preservação antes/depois registrou 1.027 arquivos protegidos, zero ausentes, adicionais ou divergentes; inclui fontes, testes, relatório, cumulativo, migrations, configurações, dependências e `.gitattributes`.

### Revisão de prontidão local

A revisão estática do cumulativo confirmou os contratos administrativos registrados nas seções anteriores, a exigência intencional de `templateId` para novas experiências, a continuidade de leitura das experiências legadas, a presença de autorização administrativa e segundo fator, e as proteções existentes de idempotência, auditoria e atomicidade. Não foram identificadas mudanças de produção em Staff ou Participante nesta entrega. A configuração frontend continua usando a URL configurável da API, com validação HTTPS para configuração de produção; não houve execução do Expo nesta etapa.

O checkout contém 13 migrations. As 12 anteriores foram preservadas; apenas `0013_event_presentation.sql` foi adicionada pelo REFINAMENTO-03. A migration é aditiva: acrescenta `events.icon_key` e `events.location` como colunas opcionais e a constraint `ck_events_icon`. O journal e o snapshot correspondente estão presentes; a revisão estática não indicou necessidade de outra migration. Nenhum banco foi consultado ou alterado nesta etapa. A aplicação/autenticação remota da migration 0013 continua pendente.

Não foi encontrada no checkout configuração que comprove se o Render faz deploy automático a partir de `develop`. Não se infere estado de auto-deploy, publicação remota ou execução funcional. Qualquer publicação futura deve confirmar a configuração real do Render e impedir que o backend novo seja ativado sobre schema antigo. As condições detalhadas constam em “Transição para publicação” na T07.5.

## T07.5 — Consolidação final dos testes integrados e encerramento da T07

**Estado:** T07 tecnicamente e documentalmente encerrada no escopo local. O REFINAMENTO-03 permanece **não publicado e não homologado no Expo**. Este encerramento não autoriza commit, push, migration, deploy ou acesso remoto.

### Consolidação das cinco etapas

| Etapa | Escopo e evidência consolidada | Resultado final | Limites relevantes |
|---|---|---:|---|
| T07.1 — frontend | Inventário de 90 arquivos; campanha completa após correções e reconciliação individual das 51 reprovações iniciais. A campanha inicial foi 1577/1628; V1 dirigida 373/373; V2 completa 1628/1628. As campanhas dirigidas são evidência intermediária e não são somadas à campanha completa. | **1628/1628** | A aprovação é da campanha frontend consolidada; não apaga o histórico inicial de falhas. |
| T07.2 — backend unitário/HTTP e estáticas | Inventário completo de 102 arquivos unitários/HTTP; campanhas e reconciliações estão registradas nas seções T07.2. Foram aprovados typecheck de produção, typecheck dos testes, ESLint e `drizzle-kit check`; a manutenção das guardas históricas de migration foi preservada. | **1640/1640** | Os logs brutos B–D não estavam no ZIP analisado; os resultados correspondentes permanecem identificados como relatos do operador, não como logs diretamente inspecionados nesta consolidação. Quatro suítes históricas seguem necessitando manutenção. |
| T07.3 — PostgreSQL físico | 56 arquivos inventariados/classificados; seis suítes selecionadas. Preflight de referência 52/52; 13 checkpoints da campanha com 52 verificações cada. A autenticação física local confirmou 13 migrations. | **14/14 resultados TAP** | Inclui o grupo pai da última suíte. O estado formal original `BLOCKED` do executor é preservado, com aprovação técnica reconciliada separadamente após comprovação do falso positivo do detector. A seleção não representa aprovação das 56 suítes. |
| T07.4 — build e prontidão | Build oficial Nest e revisão estática dos artefatos; evidências verificadas nesta etapa. | **Build exit 0; 198/198 node --check** | Não comprova execução no Render. Os 594 artefatos comparados permaneceram byte a byte iguais. |
| T07.5 — consolidação | Relatório e cumulativo atualizados; evidências, limites, sequência de publicação e integridade revalidados. | **Concluída documentalmente** | Não executa publicação, migration remota nem homologação. |

As três campanhas funcionais finais distintas totalizam **3.282 resultados aprovados**: 1.628 frontend + 1.640 backend unitário/HTTP + 14 resultados TAP físicos. Os 14 incluem o resultado do grupo pai da última suíte. Não são somadas as campanhas históricas sobrepostas, repetições dirigidas, verificações estáticas nem checkpoints de preflight/pós-flight. Os 13 checkpoints físicos totalizaram 676/676 verificações e são evidência de integridade, não resultados funcionais adicionais.

Na campanha física, 28 fingerprints de relações e 21 registros persistentes foram preservados nos pontos observados; o histórico físico de 13 migrations foi autenticado. Isso não amplia o alcance dos fingerprints para intervalos entre observações.

### Matriz consolidada dos 15 ajustes originais

| Nº | Ajuste original | Registro da entrega |
|---:|---|---|
| 01 | Grade 2x2 dos indicadores do Histórico | Implementado e coberto nas campanhas frontend. |
| 02 | Participações únicas no resumo | Implementado e validado nas campanhas backend e físicas selecionadas. |
| 03 | Perfil simplificado e completo no Histórico | Implementado; cobertura registrada nas etapas T05/T07. |
| 04 | Dois comentários e acesso aos demais | Implementado com paginação; validado nas campanhas selecionadas. |
| 05 | Ícone opcional do evento | Implementado por metadata aditiva; validado em frontend/backend. |
| 06 | Localização física opcional | Implementado por metadata aditiva; validado em frontend/backend. |
| 07 | Ícones das experiências na etapa de estações | Implementado e coberto na campanha frontend T03. |
| 08 | Criação exclusiva de experiências pelo catálogo | Implementado e validado por `templateId`, mantendo leituras legadas. |
| 09 | Edição de ícone e localização no gerenciamento | Implementado e validado nas campanhas T04/T07. |
| 10 | Catálogo exclusivo no gerenciamento, preservando legados e estações | Implementado e validado nas campanhas T04/T07. |
| 11 | Pull-to-refresh no gerenciamento da estrutura | Implementado, com correção de estabilidade Android validada nas etapas Staff/R4. |
| 12 | Participações únicas no BI individual | Implementado e validado nas etapas T06/T07. |
| 13 | Indicadores explícitos de duração | Implementado e validado nas etapas T06/T07. |
| 14 | Perfil simplificado e completo no BI individual | Implementado e validado nas etapas T06/T07. |
| 15 | Limpeza histórica do Neon, preservando UNDB4 e UNDB5 | Operação histórica informada pelo responsável como realizada em 07/12/2026. Não foi executada nem revalidada na T07.5. |

A preservação do BI consolidado é requisito transversal de não regressão, não substitui nem ocupa o ajuste original 15.

### Limitações e dívidas técnicas preservadas

- Quatro suítes históricas ainda requerem manutenção: `admin-configuration`, `admin-experience-templates`, `experiences-http` e `experiences`; não são declaradas aprovadas.
- A campanha física selecionou seis suítes, não executou indiscriminadamente os 56 arquivos.
- A cobertura física de concorrência entre sessões é limitada; tabelas temporárias reproduzem parcialmente triggers e FKs públicos.
- Não houve campanha HTTP física integral para os novos endpoints.
- Fingerprints demonstram igualdade apenas nos pontos observados.
- O detector de credenciais teve falso positivo documentado; as saídas anteriores à sanitização não estão disponíveis.
- Os logs brutos B–D da T07.2 não estavam disponíveis no ZIP analisado.
- A homologação visual e funcional no Expo permanece pendente.
- A migration 0013 ainda não foi autenticada no ambiente remoto autorizado.

Essas limitações são preservadas como dívidas conhecidas, sem reabrir tarefas encerradas na ausência de evidência de regressão impeditiva.

### Transição para publicação — próxima etapa T08

O REFINAMENTO-03 está implementado e validado no escopo local, mas ainda não publicado nem homologado no Expo. A próxima etapa planejada é T08 — Publicação e homologação; esta lista é plano, não autorização para executar qualquer operação:

1. Conferir o escopo exato que será incluído no commit.
2. Confirmar qual ambiente Neon está autorizado e qual destino o Render efetivamente utiliza.
3. Conferir a configuração real de auto-deploy do Render; o estado atual não foi comprovado.
4. Definir a ordem segura de commit, push, migration e deploy para impedir backend novo sobre schema antigo. A ordem depende da configuração de auto-deploy.
5. Aplicar e autenticar `0013_event_presentation` no ambiente autorizado antes de ativar o backend novo. Conferir as colunas `events.icon_key` e `events.location`, a constraint `ck_events_icon` e o registro físico da migration no journal.
6. Publicar o commit em `develop` e conferir diretamente no GitHub.
7. Implantar o commit correto no Render, depois de confirmar a condição de schema.
8. Executar smoke checks do backend publicado.
9. Realizar homologação funcional e visual pelo Expo.
10. Encerrar documentalmente o refinamento geral na T09.

Nenhuma dessas operações foi realizada na T07.5. Não houve acesso a PostgreSQL, Neon, Render ou GitHub.

### Integridade e encerramento

A consolidação foi feita somente neste relatório e no cumulativo. O cumulativo mantém a base `68b9941f7fe586553b21f0775cec57b32d3147bc` e representa 70 caminhos de conteúdo; `.gitattributes` permanece fora dele. Aplicação direta, reconstrução, reversibilidade, UTF-8 estrito, distinção entre igualdade binária e equivalência LF/CRLF, whitespace e correspondência com o working tree foram conferidos nesta etapa. Não há exclusões indevidas. O manifesto T07.4 autentica 594/594 arquivos atuais de `backend/dist`.

Assim, a T07 está tecnicamente e documentalmente encerrada dentro do escopo local. Publicação, migration no ambiente remoto, homologação Expo e encerramento geral continuam pendentes para T08/T09 e dependem de autorização própria.
