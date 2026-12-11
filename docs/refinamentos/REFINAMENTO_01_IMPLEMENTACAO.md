# REFINAMENTO-01 — Experiência do Participante

> **Estado consolidado em 10/12/2026:** refinamento implementado, encerrado e com homologação visual final R6 aprovada pelo responsável. O estado cronológico abaixo e seus resultados por campanha são preservados; pendências documentais de versionamento ali datadas não representam o estado atual da develop. Consulte [Panorama atual](../geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md) e [QA consolidado](../qa/QA_ARENAGO.md). Nenhum teste foi repetido nesta atualização.

## Encerramento formal

**REFINAMENTO-01 concluída.** O responsável confirmou na conversa a homologação visual final da R6 no Expo, aprovada sem novas solicitações de alteração. Essa confirmação sucede a homologação anterior ao ajuste do modal.

Os testes dirigidos R6 foram executados pelo Codex com autorização e passaram com 2 aprovados, 0 falhos e 0 ignorados, exit code 0, em 824,3904 ms. O comando e os resultados estão registrados na seção R6 abaixo. As campanhas anteriores permanecem contabilizadas individualmente.

A correção R6 foi versionada no commit `6afb25a4f63eaf16a1ba9f1ff1986bc05d00724e`, com a mensagem `fix(participante): remove estação do modal de experiência concluída`. A conferência local encontrou `develop` e `origin/develop` nesse mesmo SHA. A consulta `git ls-remote origin refs/heads/develop` confirmou também o SHA diretamente no remoto, com exit code 0. O `.gitattributes` permanece não rastreado e fora do commit.

Este registro de encerramento e sua atualização no patch cumulativo constituem a pendência documental de versionamento posterior ao commit R6. A aprovação visual final foi informada pelo responsável, com proveniência manual na conversa.

## R6 — conclusão sem linha de estação e homologação visual

O responsável confirmou a homologação visual no Expo Go com o backend publicado no Render e o banco Neon atualizado. Todas as alterações visuais foram aprovadas, com a solicitação pontual de remover a linha de estação do modal “Experiência concluída!”. Os modais de ausência e remoção receberam aprovação.

Segundo o relato do responsável, a migration `0012_queue_recent_results_index.sql` foi aplicada com sucesso na Neon e o commit `87d9f10` foi publicado no Render. Esses registros têm proveniência manual, fornecida na conversa. A homologação antecede a alteração R6.

A R6 define `detail: null` somente na apresentação do resultado `completed` em `app/utils/arenaQueuePresentation.js`. O modal mantém o ícone de sucesso, o título, a mensagem de conclusão com o nome dinâmico da experiência e o botão “Continuar explorando”. `stationLabel` continua no contrato e nos dados recebidos. As regressões diretamente afetadas exigem ausência da estação e presença dos demais elementos. As descrições anteriores sobre estação no pop-up documentam a implementação anterior à R6.

Validação dirigida executada em `app/`, com `NODE_ENV=test` e transporte simulado, sem carregar arquivos de ambiente reais:

```powershell
node --test --test-reporter=spec --test-name-pattern="REF01 conclusão omite estação|REF01 resultados oficiais entre leituras" tests/arenaResultFeedback.test.cjs tests/autoQueueSync.test.cjs
```

Validação automatizada R6 executada pelo Codex após seleção manual de Luna Medium e autorização do responsável. O comando foi executado em `app/` com `NODE_ENV=test`, sem URLs de banco disponíveis:

```powershell
node --test --test-reporter=spec --test-name-pattern="REF01 conclusão omite estação|REF01 resultados oficiais entre leituras" tests/arenaResultFeedback.test.cjs tests/autoQueueSync.test.cjs
```

Resultado TAP: 2 testes, 2 aprovados, 0 falhos, 0 cancelados, 0 ignorados, 0 TODO. Exit code 0. Duração reportada pelo Node: 824,3904 ms. Não foram repetidas campanhas anteriores.

## Consolidação das validações

A etapa PostgreSQL local está concluída. O responsável executou a migration e os testes físicos manualmente pelo PowerShell, fora do ambiente do Codex, e forneceu os resultados abaixo. O relatório registra esse relato como evidência manual. A consolidação não repetiu validações nem acessou o banco.

| Verificação | Resultado consolidado | Proveniência |
| --- | --- | --- |
| Frontend dirigido R5 | 95/95, zero falhas ou ignorados, exit code 0 | Log do Codex |
| Backend unitário dirigido | 88/88 | Resultado informado pelo responsável |
| PostgreSQL físico dirigido | 2/2, exit code 0 | Execução manual pelo responsável |
| Typecheck backend de testes R5 | Aprovado, exit code 0 | Log do Codex |
| Typecheck backend de produção, lint e build oficial Nest | Aprovados, exit code 0 em cada verificação | Logs anteriores do Codex, campanha R4 |

Na tentativa R5 do Codex, o inicializador de `tsx` falhou com `uv_os_get_passwd returned ENOMEM`, exit code 1, antes de iniciar qualquer caso dos seis arquivos backend. Os 88 casos aprovados vêm do relato do responsável. Os resultados R4 de frontend são históricos e não se somam aos 95 da R5. Os logs R5 e códigos de saída estão em `%LOCALAPPDATA%\Temp\arenago-refinamento01-r5-validation`. O patch usado na R5 tinha SHA-256 `5941704B372F12A0D06540EDF496FC15CE2C7EA0655B422FC558F72269CA0F22`.

### PostgreSQL local — execução manual

- **Ambiente:** PostgreSQL 18 em `127.0.0.1:55432`, banco `arenago_events_test`, role `arenago`.
- **Preflight:** 28 tabelas e 11 migrations aplicadas. Histórico e hashes conferidos. O responsável comprovou que a divergência de hash da 0010 vinha de finais de linha CRLF/LF. O histórico foi preservado tal como estava.
- **Migration:** o migrador oficial programático do Drizzle aplicou exclusivamente `0012_queue_recent_results_index.sql`, SHA-256 `ba756acc766973c514e5aea61294f1a22cdd0db8c7c7aaea9ded8ab0a796fd60`. O histórico passou de 11 para 12 migrations, preservando as 11 anteriores e as 28 tabelas.
- **Catálogo:** `ix_queue_entries_participation_closed` e `ix_idempotency_absence_receipt` apresentaram `indisvalid=true` e `indisready=true`, com definições físicas correspondentes ao SQL aprovado.
- **Integridade:** assinaturas SHA-256 dos registros antes da migration, depois da migration e depois dos testes confirmaram 28/28 tabelas preservadas, incluindo os 20 jogos e uma versão de questionário. Sem resíduos de fixtures. Histórico e índices reconfirmados após os testes.

| Teste físico | Resultado | Duração |
| --- | --- | ---: |
| Resultados preservam estação, ocorrências repetidas, escopo e ausência de escrita na leitura | Aprovado | 867,0581 ms |
| Ausência exige recibo correspondente e sucessora `waiting` vigente | Aprovado | 338,5398 ms |

TAP: 2 testes, 2 aprovados, 0 falhos, 0 cancelados, 0 ignorados, 0 TODO. Duração total de 1758,6327 ms. Exit code 0. A fonte dos dados manuais é o registro fornecido pelo responsável na conversa. A execução manual ocorreu integralmente no PostgreSQL local, sem acesso à Neon, deploy no Render ou alteração Git.

## Correções após a validação dirigida R4

Entrada: `EBF82D1C787FE2BAB36F218C57415975FCCC19D9FE0886032CC33BFA4516121A`, base `develop` / `47ac92f`. Os logs completos da campanha em `%LOCALAPPDATA%\Temp\arenago-refinamento01-r4-4634de2e13a54bfcb1366a3bb68a2f7a` foram consultados antes das alterações. Esta rodada modifica exclusivamente testes e este relatório, além do cumulativo. Código funcional, contratos, refinamentos e migration 0012 permanecem iguais ao patch de entrada.

| Falha / cobertura | Causa estática e correção preparada |
| --- | --- |
| `autoQueueSync`: concorrência, `recentResults` em undefined | O harness capturava os dois primeiros `useCallback`, agora `sameSession` e `observeResults`, em vez das leituras. A chamada sem argumento a `observeResults` gerava o erro; não era uma resposta incompleta da API. O mecanismo existente `loadModule(..., ['refresh', 'syncSilent'])` expõe as funções por nome, sem depender da ordem dos hooks. A fixture também declara `recentResults: []`. Todas as contagens de leituras e provas de exclusão mútua continuam presentes. |
| `autoQueueSync`: esperado called, recebido waiting | A mesma captura ordinal acionava `sameSession` em vez do refresh; nenhuma segunda leitura ocorria. O teste agora captura `refresh` por nome e completa waiting/called com `recentResults: []`. Mantém transição, estação, vibração única e ausência de repetição no polling e refresh seguinte. |
| `homeReturnEvaluation`: `spacing.layout` ausente | O mock local do tema fornecia apenas `colors.border`. Agora reutiliza `createParticipantThemeStub()`, com spacing, typography e cores. O fluxo real de adiar, refresh, foco e não reapresentação permanece integral. |
| Visual da fila: ícone queue | A expectativa pertencia ao visual anterior. O card aprovado usa posição em texto e ícone de catálogo da experiência, sem ícone queue redundante. A prova exige zero queue e exatamente um gamepad no card da fixture, preservando cores, viewport e demais verificações. |
| Cronologia: horários não extraídos | `textOf` percorre apenas `props.children`, sem renderizar componentes funcionais como `DetailRow`. O teste usa `nodes` para alcançar os Texts renderizados de cada linha e exige cada rótulo e seu horário exato; a data compartilhada continua exigida uma única vez. Não houve mudança na cronologia funcional. |
| Typecheck `participant-queue-http.test.ts` | `as const` tornava o array recentResults da fixture vazia readonly. A coleção recebe anotação `ParticipationQueueResult[]`, sem casts para silenciar erros nem mudança no contrato. Mantém os três snapshots e comparação integral da resposta HTTP. |
| Perfil: texto dos jogos | A suíte existente agora verifica a cor efetivamente renderizada em cada nome contra `colors.text.primary`, além de exigir que o token seja `#FFFFFF`. Verifica também que o título permanece no roxo `participantColors.accent`. |

As cinco falhas frontend e o diagnóstico de tipos são de harness/expectativas/fixtures; a inspeção não indicou alteração funcional necessária. `uv_os_get_passwd returned ENOMEM` ocorreu dentro de `tsx`, antes do início dos testes, e permanece registrado como bloqueio ambiental do runner, sem workaround no produto.

### Resultados comprovados da campanha R4 anterior

Executada pelo Codex com autorização explícita e seleção manual de Luna Medium confirmada pelo responsável. Não são resultados de uma execução após estas correções e não foram somadas campanhas sobrepostas.

| Verificação | Resultado | Exit code |
| --- | --- | --- |
| Frontend dirigido, 18 arquivos | 287 testes: 282 aprovados, 5 falhos, 0 ignorados, 0 cancelados | 1 |
| Backend dirigido, 6 arquivos | Zero testes iniciados: bloqueio ENOMEM no runner | 1 |
| Typecheck backend produção | Aprovado | 0 |
| Typecheck backend testes | Um diagnóstico TS2322 na fixture descrita acima | 2 |
| Lint backend | Aprovado sem diagnósticos | 0 |
| Build oficial Nest | Aprovado com configs temporárias separadas e `deleteOutDir=false`; 577 arquivos do dist original com hashes preservados | 0 |
| Typecheck frontend | Indisponível: app JS sem script/configuração de typecheck | Não executado |
| Whitespace | `git diff --check` aprovado, somente avisos de conversão LF/CRLF | 0 |

Evidências: `frontend-focused.log`, `backend-focused.log`, `backend-typecheck-production.log`, `backend-typecheck-tests.log`, `backend-lint.log`, `nest-build.log`, arquivos `.exit`, `dist-before.json`, `dist-after.json` e `validation-summary.json` no diretório externo acima. A tentativa inicial de build enfrentou problemas de invocação/configuração temporária; o exit code 0 corresponde à invocação oficial final registrada, sem somar tentativas como validações independentes.

Nesta rodada de correções não foram executados testes, typecheck, lint, build ou acesso a bancos. A revalidação posterior está registrada na consolidação. Foram realizadas somente inspeções de sintaxe, escopo, whitespace e integridade/reversibilidade do patch. Para nova campanha dirigida, usar os comandos abaixo incluindo `tests/profile.test.cjs`, `tests/participationHistoryService.integration.test.cjs`, `test/unit/evaluation-read.test.ts` e `test/unit/evaluation-read-http.test.ts`, ausentes na lista inicial do relatório. Não executar integrações PostgreSQL nesta campanha.

Inspeção desta correção: sintaxe dos cinco CJS alterados (`node --check`), parsing TypeScript da fixture HTTP, `git diff --check`, aplicação reversa em modo check e aplicação direta em cópia temporária da base, todos com exit code 0. Os arquivos reconstruídos correspondem ao working tree normalizando CRLF/LF. A comparação com o cumulativo de entrada confirmou 52 arquivos preservados; as diferenças limitam-se aos seis testes e a este relatório. A 0012 mantém SHA-256 `BA756ACC766973C514E5AEA61294F1A22CDD0DB8C7C7AAEA9DED8AB0A796FD60`. Evidência estática em `%LOCALAPPDATA%\Temp\arenago-ref01-r4-correction-8Ri106\inspection.json`. O `.gitattributes` externo permanece preservado e excluído do cumulativo.

## Correção P2 residual — fixtures de recibos Staff

Patch de entrada: `DBAD19827149038F1D8D5DF37CD78D0540ABE2A81CED79D9B3351B71074B9F67`. A regressão PostgreSQL alterava o conteúdo e a identidade de recibos já concluídos, contrariando o trigger `staff_idempotency_preparation_guard` da migration 0007. Cada cenário agora cria evento, participante, Staff, ausência, sucessora e operação independentes. A identidade do recibo é definida no INSERT `in_progress`; a única atualização é a transição para `completed` com o resultado daquele cenário. Nenhum recibo terminal é atualizado.

Permanecem as verificações: ausência de recibo; sucessora, flag de reentrada, atendimento, entrada anterior e ordem divergentes; ator, referência, operação e HTTP incompatíveis; recibo válido; e supressão da reentrada após nova chamada. As fixtures continuam usando `context()` e suas listas de IDs de eventos e usuários para a limpeza existente, que remove somente dados criados pela campanha. Triggers, constraints, guardas, código funcional e migration 0012 não foram modificados. A regressão foi aprovada na campanha física local do responsável.

### Diagnóstico estático — “Histórico indisponível” no Expo

A Home solicita `/participations/history?limit=1&completedOnly=true`, e a lista solicita o mesmo parâmetro. O DTO da base anterior `47ac92f` é um objeto Zod estrito que aceita somente `limit` e `cursor`; seu controller responde HTTP 400 para parâmetro desconhecido. A Home converte falhas dessa leitura em estado de erro de histórico, compatível com a mensagem relatada. Assim, **se o Render ainda executa a API anterior**, o app atualizado encontra exatamente essa incompatibilidade documentada. Sem consultar o Render ou observar a resposta HTTP do aparelho, não é possível comprovar a versão implantada nem afirmar que essa foi a causa efetiva. Nenhum código foi alterado por esse diagnóstico; a atualização coordenada da API continua necessária.

## Histórico apresentado e tags do Perfil

A lista de participações e o card Evento recente solicitam `completedOnly=true` no histórico autenticado. A extensão opcional filtra no PostgreSQL participações `finished` com ao menos um atendimento `completed`, vinculado à mesma participação e evento. A condição é aplicada antes de ordenar, aplicar cursor e buscar `limit + 1`, preservando paginação e selecionando a participação válida mais recente pela ordenação existente `joinedAt DESC, id DESC`. Uma página sem itens válidos representa estado vazio efetivo. O contrato padrão sem o parâmetro continua integral para consultas de participação ativa, avaliação e demais consumidores. Não há alteração de registros, encerramento, BI ou auditoria.

No Perfil, apenas o texto das tags de Jogos de Interesse usa `colors.text.primary`; título, bordas, fundo, formato e questionário permanecem como antes. Regressões preparadas cobrem o filtro antes do limite/cursor, contrato padrão e parâmetro da Home. Não foram executados testes nem acessados bancos nesta rodada. A extensão requer publicação coordenada da API e do app; versões anteriores da API rejeitam o parâmetro por validação estrita.

**Estado:** implementação visual e reincorporação autorizada dos três resultados do Staff com validações dirigidas consolidadas. A homologação visual anterior à R6 foi aprovada pelo responsável. A correção de escopo da R1 foi preservada, com a exceção posterior explicitamente autorizada para os resultados oficiais. Base `develop`, commit `47ac92fce5c0db30026408d2a022e98b26e790df`. Os totais funcionais 3/3 e 22/22 e o aceite da PARTICIPANTE-03 permanecem registrados no Panorama.

## Correções dirigidas da revisão Astra High — P2 e P3

Patch de entrada conferido: SHA-256 `AF6781869EB76D3670278564F293CF00B46132FF9A36AD532E06CC393AB7059D`. Esta rodada corrige somente os dois achados informados, preservando os três pop-ups, o Login, o card Evento recente e os demais refinamentos.

**P2 — localização do recibo de ausência.** O limite de 20 candidatos encerrados não limitava a busca correlacionada no histórico de operações do Staff. O `EXISTS` agora fica dentro de um segundo `CASE`: ele só é alcançado quando a linha é uma ausência consistente e existe sucessora vigente compatível. A sucessora continua exigindo a mesma participação/evento/experiência, estado `waiting`, ordem FIFO posterior e ingresso posterior ao encerramento. Isso evita depender da ordem de avaliação dos termos de um `AND` para dispensar o acesso aos recibos.

Foi acrescentado à migration 0012, antes de sua aplicação local, o índice parcial `ix_idempotency_absence_receipt` em `idempotency_operations(actor_user_id, result_reference) WHERE operation='absent_service_session' AND status='completed' AND http_status=200`. O UNIQUE existente em `(actor_user_id, operation, idempotency_key)` não localiza pelo atendimento e poderia examinar operações de outras sessões daquele Staff. O índice novo atende às duas igualdades correlacionadas de ator e atendimento, com o mesmo predicado literal da consulta, oferecendo acesso direto aos recibos candidatos daquela resolução. Nenhum campo JSON deixou de ser validado: `requeued`, identidade/status do atendimento, entrada anterior/motivo, sucessora/status/ordem FIFO continuam obrigatórios. Não foi acrescentado um `LIMIT 1` antes dessas verificações que pudesse ocultar o recibo correto.

O schema Drizzle e o snapshot 0011 refletem o índice adicional. O journal permanece com a mesma entrada 0012; somente o hash aprovado desse SQL foi atualizado nas três guardas de homologação. A migration contém dois `CREATE INDEX`, separados por `statement-breakpoint`, em UTF-8 sem BOM e LF. Migrations 0001–0011 não foram alteradas. O SHA-256 atual do SQL 0012 é `BA756ACC766973C514E5AEA61294F1A22CDD0DB8C7C7AAEA9DED8AB0A796FD60`. A aplicação local e as definições físicas foram conferidas pelo responsável. Plano e desempenho da consulta seguem sem medição específica.

Regressões preparadas para P2: estrutura do `CASE` que protege o `EXISTS`, preservação das comprovações oficiais, colunas/predicado do índice no schema e SQL, snapshot contendo somente os dois índices e hash das guardas. A prova PostgreSQL existente foi ampliada para recusar payload, ator, atendimento, operação e HTTP incompatíveis, conservar o recibo válido e omitir a frase após nova chamada. As guardas e a limpeza das fixtures continuam as existentes. Nenhum teste foi executado.

**P3 — referência temporal do agrupamento mensal.** O cabeçalho do mês e a comparação com o item anterior passam a usar `arenaEnteredAt ?? joinedAt`, a mesma referência fornecida ao card. Ordem do servidor, paginação e IDs permanecem intactos. A regressão existente agora usa ingresso em novembro e entrada na Arena em dezembro, verifica o grupo dezembro e a transição de volta a novembro na linha seguinte; inclui também o fallback de ingresso quando não há entrada na Arena. O teste permanece sem execução.

## Reincorporação autorizada dos resultados do Staff

O operador solicitou os três pop-ups como parte da REFINAMENTO-01 e autorizou excepcionalmente a extensão mínima do backend/contrato necessária para seus resultados oficiais. Foi reaproveitada a abordagem anterior de `recentResults`, com identificação da estação na conclusão, consulta limitada antes do enriquecimento e memória de avisos pertencente ao episódio de Arena. `eligibility.operationEnded` continua removido; nenhuma funcionalidade fora desses resultados foi acrescentada.

| Resultado | Apresentação e comprovação |
| --- | --- |
| Concluir atendimento | Verde, “Experiência concluída!”. Identifica experiência e estação e informa a conclusão. Exige entrada encerrada com motivo `completed` e atendimento `completed`, no mesmo instante persistido. |
| Marcar ausência | Amarelo, “Você perdeu sua vez!”. Identifica a experiência e informa que o participante não compareceu. Exige motivo `absent` e atendimento `absent`, com instantes correspondentes. |
| Remover da fila | Vermelho suave, “Você foi removido da fila”. Identifica a experiência e a ação da equipe. Exige `staff_queue_removed`; se houve atendimento, ele deve estar cancelado pelo mesmo motivo e instante. A remoção de quem ainda aguardava também é contemplada. |

`GET /participations/:participationId/queue` passa a incluir `recentResults` no mesmo snapshot `REPEATABLE READ READ ONLY` da fila vigente. A titularidade continua exigida pela autenticação e pelo filtro de conta/participação/evento. O resultado contém somente `queueEntryId`, `experienceId`, `experienceName`, `kind`, `stationLabel` e `requeuedEntryId`. A identidade estável é o ID da entrada encerrada, inclusive para remoções anteriores à chamada. Nomes e rótulos vêm das entidades persistidas correspondentes; não são snapshots imutáveis dos nomes no instante da operação.

A consulta retorna no máximo 20 candidatos recentes dessa participação, ordenados por encerramento e ID; somente depois desse limite faz os joins de experiência, atendimento e estação e confirma a consistência da resolução. A ordenação final crescente permite enfileirar os avisos na ordem dos resultados. Participações externas/terminais e eventos operacionalmente encerrados não recebem novos resultados nessa projeção. Desistências e encerramentos genéricos não geram ausência ou remoção.

A frase “Você voltou ao fim da fila” exige um recibo persistido de `absent_service_session`, concluído com HTTP 200, do ator que resolveu o atendimento. O recibo deve vincular atendimento, entrada anterior e nova entrada/ordem FIFO. A sucessora precisa ser a entrada vigente, em espera, da mesma participação, evento e experiência, posterior ao encerramento anterior. Sem o recibo ou sem essa sucessora, o ID de reentrada é nulo. O app também omite a frase durante conexão desatualizada ou após a nova chamada. Nenhuma causa é deduzida somente pelo desaparecimento ou substituição da entrada.

O frontend reutiliza `ParticipantDialog`, suas cores e o polling de cinco segundos já existente. Não acrescenta um GET de histórico por ciclo. A primeira leitura válida de resultados estabelece a referência e suprime o histórico já presente. Leituras posteriores enfileiram IDs novos e mantêm o aviso até ciência, sem repeti-lo a cada polling. Conta, sessão e participação delimitam a memória; respostas obsoletas continuam submetidas às guardas existentes. A troca de foco no mesmo componente oculta e retoma avisos pendentes; uma nova montagem da Arena estabelece outra referência inicial, evitando notificações históricas ao reabrir. As quatro confirmações sensíveis permanecem intactas.

O endpoint existente de experiências concluídas poderia sustentar isoladamente o aviso de conclusão. Nesta integração dos três resultados, foi escolhida uma única projeção junto da fila para evitar um terceiro GET e manter resultado e prova de reentrada no mesmo snapshot. Nenhuma operação de escrita do Staff ou do Participante foi modificada.

### Justificativa da migration 0012

Antes da criação do arquivo, foi apresentada a justificativa: o índice existente por participação cobre somente entradas ativas; os UNIQUEs iniciados por `id` e o índice FIFO por experiência não atendem à igualdade por participação com ordenação por encerramento. Repetir essa leitura sem um índice compatível deixaria a varredura de resultados encerrados sem o suporte identificado na revisão anterior.

A migration `0012_queue_recent_results_index.sql` cria `ix_queue_entries_participation_closed`, B-tree em `(participation_id, closed_at DESC, id DESC)`, parcial para `status='closed' AND close_reason IN ('completed','absent','staff_queue_removed')`. O predicado corresponde ao da consulta, exclui desistências e permite buscar os 20 candidatos antes dos joins. Após a correção P2, ela também cria o índice específico de recibo descrito acima. O schema Drizzle e o novo snapshot declaram os dois índices; o journal mantém uma única entrada 0012. Não há tabela nova, mudança de registros, permissões ou regras de negócio. O arquivo usa UTF-8 sem BOM e LF; os onze SQLs anteriores permanecem preservados.

As guardas de homologação e seus testes passam a reconhecer somente o sufixo 0012 de timestamp/hash exatos, mantendo as recusas de adulteração e o prefixo físico histórico 0001–0009. O teste histórico da 0011 mantém suas verificações de conteúdo e posição sem impedir o novo sufixo. O executor antigo da PARTICIPANTE-03 continua vinculado à versão daquela campanha e requer revisão específica antes de reutilização neste checkout. A aplicação local da migration 0012 foi concluída conforme o relato manual acima. Plano, custo e desempenho da consulta não foram avaliados separadamente.

## Histórico — REFINAMENTO-01.R1 e retirada do desvio de escopo

Antes das remoções, foi conferido o patch de entrada SHA-256 `D3A77DCA57C1E89D5B3C2DDE55A7ED674E1174364145786263DEDD5450C3C2E7`. Sua aplicação em cópia temporária da base reproduziu os 57 arquivos do cumulativo, comparados ao working tree normalizando somente CRLF/LF. A comparação passou e não identificou alterações adicionais de terceiros nesses caminhos. A cópia temporária foi removida. A origem foi estabelecida antes de restaurar ou excluir qualquer arquivo.

| Alteração retirada | Origem identificada |
| --- | --- |
| `recentResults`, consulta SQL, tipos e projeção HTTP | Etapa anterior dos pop-ups: foi implementada a extensão mínima de leitura então solicitada para identificar ocorrências persistidas. O consumidor e a memória de notificações do app foram acrescentados na mesma etapa. |
| `eligibility.operationEnded` | Etapa anterior que buscou distinguir entradas encerradas de término operacional usando dados adicionais no backend. O parser e a confirmação passaram a consumir esse campo. |
| Migration 0012, índice no schema, journal/snapshot e guardas | Correção anterior do achado de desempenho da consulta acrescentada para os resultados, com autorização excepcional para criar a migration. |
| Presença dessas alterações no cumulativo visual | Na consolidação visual anterior, essas extensões foram preservadas no patch, apesar de o escopo daquela rodada vedar alterações de backend e contratos. Na correção de escopo da R1 foram retiradas; a reincorporação atual tem a autorização específica descrita acima. |

Foram restaurados ao conteúdo da base os 18 arquivos modificados do backend: serviços, controllers, tipos, schema, journal, testes unitários/de integração e guardas/scripts de homologação. Também foram restaurados os dois serviços consumidores e seus dois testes no app (`arenaQueueService`, `eventAdmissionService`). A restauração foi feita no filesystem a partir de leitura da base, sem checkout, reset ou escrita no Git.

Foram excluídos somente arquivos criados por esta task e identificados no patch de entrada: `backend/drizzle/0012_queue_recent_results_index.sql`, `backend/drizzle/meta/0011_snapshot.json`, `backend/test/unit/queue-recent-results-index.test.ts` e `.gitattributes`. Este último continha exclusivamente a regra de LF para a migration removida. As migrations anteriores foram preservadas e nenhuma migration foi aplicada ou revertida em banco.

Naquela etapa o frontend deixou de consumir as duas extensões. Foram retirados a fila de notificações e os helpers exclusivos dos resultados, bem como os testes que exigiam o contrato removido. Os testes de polling, isolamento, idempotência, respostas tardias e confirmações visuais foram preservados. As regressões de entradas encerradas sem inferir o fim do evento e de transições de fila sem inventar resultados continuam válidas após a reincorporação autorizada.

## Refinamentos visuais preservados

A correção de escopo da R1 preservou a implementação visual existente. O ajuste pontual da Home solicitado posteriormente está incorporado à mesma task e descrito abaixo:

| Tela/área | Comportamento preservado |
| --- | --- |
| Welcome, login e cadastro | Login reutiliza o asset da Welcome com enquadramento inferior próprio e overlay graduado. Welcome e cadastro conservam os fundos. Login/cadastro usam conteúdo rolável alinhado ao topo e insets nativos do teclado no iOS, preservando autofill e foco. |
| Entrada, Home e espera externa | Fundo sólido nas telas operacionais, cards com bordas discretas e conteúdo acessível por rolagem. Fila externa mantém posição e chamada oficiais e as proteções do cancelamento. Scanner mantém sua moldura funcional. |
| Confirmação de entrada | Nome e disponibilidade próximos, modalidade compacta e programação destacada quando aberta, com datas/horários de maior peso que rótulos. O bloqueio `EVENT_REGISTRATION_CLOSED` mostra “Entradas encerradas”, programação original secundária e ação de voltar. A recuperação de ingresso anterior continua acessível. |
| Minha Arena | Evento e marca no cabeçalho, contador explícito do catálogo, identificação da experiência atual e cards organizados por nome, estado, espera e histórico individual. “Fila vazia” corresponde a zero pessoas aguardando. Saída separada das experiências. |
| Fila e chamada | Posição com destaque de 72 pontos, rótulo secundário e informações reais de atualização. A chamada mantém “Chegou sua vez!”, estação em destaque e instrução de apresentação à equipe. Sem estimativas inventadas. |
| Histórico e detalhes | Agrupamento mensal usa `arenaEnteredAt ?? joinedAt`, como a data do card, respeitando ordem/paginação do servidor e IDs distintos. Detalhes priorizam evento/data, métricas compactas, experiências, avaliação e cronologia. Datas do mesmo dia aparecem uma vez na cronologia; dias diferentes mantêm datas completas. Horário ausente é “Não registrado”. Atendimentos repetidos permanecem independentes. |
| Avaliação e edição | Estrelas horizontais compartilhadas, nota/comentário carregados, comentário multilinha, contador próximo e prazo oficial quando disponível, identificado no horário do dispositivo. Nota bloqueada quando só o primeiro comentário é permitido. “Salvar alterações” como ação principal; recarga secundária contextual. Campos não alterados, permissões D08 e intenções incertas preservados. |
| Ações sensíveis | Mesmo modal para sair da espera externa, fila interna, chamada e Arena. Opção segura antes da destrutiva, consequência específica, confirmação explícita, cores e bordas padronizadas. Mantidas as guardas de foco, identidade, geração, concorrência e operação duplicada. Sem dependência de `Alert.alert` nesses fluxos. |

`ParticipantDialog` permanece como componente compartilhado das confirmações sensíveis, usando `Modal`, safe area, conteúdo rolável, `Card`, `Button` e `LineIcon`. `StarRating` mantém as cinco estrelas horizontais na avaliação e no editor. Os tokens destrutivos permanecem locais à paleta do Participante.

A correção anterior de inicialização permanece: `HomeFlowScreen.js` importa `colors` de `../../theme`. O erro Android de `EventEmitter` informado anteriormente ainda depende de nova tentativa de inicialização no aparelho e da primeira stack caso persista. Nenhuma dependência foi instalada.

### Ajuste pontual — Evento recente na Home

O card mostra o nome do evento, a data real da participação em `DD/MM/AAAA` logo abaixo e a tag de status em seguida. A data reutiliza `recent.date`, já fornecida pelo helper existente a partir de `arenaEnteredAt` ou, quando ausente, `joinedAt`; não usa a programação do evento nem inventa uma data ausente. O rótulo de acessibilidade acompanha nome, data e status. Não há horário, ícone de calendário ou texto adicional de ingresso/entrada. O ícone principal, a seta, “Ver todos” e os destinos de navegação foram preservados. Mantêm-se o padding vertical de 12 pontos, os intervalos compactos, o alinhamento vertical central e a altura flexível para nomes longos. Os detalhes completos continuam disponíveis na participação; dados, helper, serviços e lógica permanecem intactos.

A expectativa visual existente em `app/tests/participante01Home.test.cjs` confere o formato e a posição da data entre nome e status, o rótulo acessível, a ausência de horário/calendário e a preservação de ícone, seta e “Ver todos”. O teste permanece sem execução. No Expo, conferir o card com nome curto/longo, data, status, alinhamento e navegação para os detalhes e para Eventos.

Durante a conferência desse ajuste, `.gitattributes` reapareceu como arquivo não rastreado, após estar ausente no status inicial, com a antiga regra de LF da migration 0012. Essa alteração externa permanece preservada e excluída do cumulativo da task. A migration só foi recriada na reincorporação autorizada descrita acima.

### Ajuste pontual — Welcome background no Login

Somente a variante `loginWelcome` recebe o novo tratamento. O escurecimento uniforme de 65% foi substituído por uma base preta de 12% e um gradiente adicional de até 38% na região do formulário, decaindo até zero na região inferior. A combinação dessas duas camadas chega a aproximadamente 45,4% no topo e permanece em 12% ao final. A proteção localizada da marca e a superfície do formulário foram preservadas; o link de cadastro recebe uma superfície escura local para manter sua leitura sobre a arte mais visível.

O enquadramento da imagem começa a 34% da altura do fundo, mantém `cover` e desloca o controle para ocupar o espaço inferior antes vazio. A moldura fica à direita, com largura responsiva limitada a 560 pontos para evitar ampliar excessivamente a arte em telas largas. O conteúdo do Login tem largura máxima de 480 pontos e fica centralizado horizontalmente, mantendo o fluxo vertical natural e a rolagem. Em telas compactas ou com teclado, a prioridade continua sendo o acesso aos campos e ações; não há reserva fixa de espaço decorativo.

O gradiente reutiliza as faixas nativas já empregadas no componente, sem instalar dependência. Não foram acrescentados listeners de teclado, transforms nos campos ou `KeyboardAvoidingView`. Insets automáticos do iOS, gestos de rolagem, autofill, foco e lógica de autenticação permanecem. A imagem original e `WelcomeScreen.js` não foram alterados; o novo enquadramento e o novo gradiente são exclusivos do Login.

A expectativa visual existente em `authVisualIntegration.test.cjs` foi atualizada para conferir as camadas, o enquadramento, a largura do conteúdo e o isolamento em relação à Welcome, preservando as verificações de teclado. Testes e homologação visual não foram executados. No Expo, conferir o controle visível na região inferior, contraste, nomes/fontes ampliados, orientação/telas estreitas e largas e abertura/fechamento do teclado, inclusive erros e segundo fator.

## Contratos e limitações atuais

- A extensão autorizada limita-se a `recentResults` na leitura da fila e aos dois índices que sustentam a projeção e a localização do recibo de ausência. Operações de escrita, admissão, disponibilidade, regras de negócio e autenticação permanecem preservadas.
- A API anterior, sem `recentResults`, continua sendo aceita pelo app: fila e experiências funcionam, com pop-ups indisponíveis até a atualização do backend. O responsável confirmou posteriormente a aplicação da 0012 na Neon e a publicação do backend no Render para homologação.
- A memória é local ao episódio do componente e não constitui caixa de notificações persistente. Reinício/nova montagem suprime a primeira lista histórica. Mais de 20 ocorrências entre leituras podem ultrapassar a janela recuperável; a consulta não promete recuperar todo intervalo offline. Deduplicação e ciência valem para o episódio corrente, com separação por conta, sessão e participação.
- O retorno ao fim da fila depende da prova explícita descrita acima. A ausência pode ser informada sem essa frase quando não houver recibo correspondente disponível ou espera vigente.
- Na confirmação de ingresso, o código oficial `EVENT_REGISTRATION_CLOSED` comprova indisponibilidade de entrada. Ele não permite distinguir o encerramento das entradas do encerramento do evento. A tela informa somente “Entradas encerradas”, sem deduzir término operacional pelo relógio do aparelho ou pela programação. A distinção precisa fica como melhoria futura dependente de contrato autorizado.
- O catálogo, contagens, horários, admissões, filas, atendimento e avaliações continuam sujeitos às informações e permissões oficiais preexistentes. As funcionalidades da base, inclusive dados históricos e reconciliação de intenções, foram preservadas.

## Inspeções estáticas e validações

Durante a implementação anterior à campanha R4 não foram executados testes, lint, typechecks, build, campanhas físicas ou homologação Expo. Os resultados da validação automatizada R4 subsequente estão registrados no início deste relatório. Não houve acesso a bancos, aplicação de migrations, Neon ou Render, envio de e-mails, deploy ou escrita no Git.

Inspeções estáticas realizadas, todas com exit code 0:

- Parsing Babel dos 36 arquivos JS/CJS, parsing sintático dos 12 arquivos TS e leitura de dois JSON do cumulativo. Inspeção de bindings nos arquivos de implementação do app, sem referências não declaradas. Isso não é um typecheck.
- Na reincorporação, a comparação com o patch de entrada `714F693DCF988DC031C22A044F81791D36517CF3E109013B47E667AA96697D46` confirmou a preservação dos 28 arquivos anteriores não envolvidos naquela integração, incluindo `HomeScreen.js`, o teste do card Evento recente e `ParticipantDialog.js`.
- No ajuste do Login, a comparação com o patch de entrada `1229145F91D5F0F5F3BD298975F18D4D5EA60DD4A88A90D55D927D71F6B823FD` confere os 47 arquivos fora desta alteração. Os únicos arquivos editados nesta rodada são `AuthBackground.js`, `LoginScreen.js`, `authVisualIntegration.test.cjs` e este relatório; a Welcome, o asset original e o backend permanecem preservados.
- No ajuste da data do card Evento recente, a comparação com o patch de entrada `B0C3800D0D9FAEDBF4CBCC49C4F8A0E86519092274FC03C0F87B45A4A0269291` confirmou a preservação dos outros 48 arquivos. Foram editados somente `HomeScreen.js`, `participante01Home.test.cjs` e este relatório, além da regeneração da evidência cumulativa.
- Nas correções P2/P3, o patch de entrada `AF6781869EB76D3670278564F293CF00B46132FF9A36AD532E06CC393AB7059D` foi reconstruído em cópia temporária da base para comparar os arquivos. Os 39 arquivos anteriores fora dos dois achados permanecem iguais, incluindo Home, Login e os três pop-ups. A única inclusão adicional de caminho é o schema Drizzle de idempotência para declarar o índice do recibo. Foram conferidos os onze SQLs anteriores, o prefixo do journal, os dois índices do snapshot, LF/ausência de BOM da 0012 e seus hashes aprovados nas três guardas.
- Conferência de escopo: `eligibility.operationEnded` continua ausente; não há alteração de serviços de mutação; migrations anteriores preservadas. O `.gitattributes` externo descrito acima permanece fora do patch.
- `git diff --check` e `git apply --reverse --check --whitespace=error-all`.
- `git apply --check --whitespace=error-all` e aplicação direta em cópia temporária da base, com `core.autocrlf=false`. Os 52 arquivos reconstruídos correspondem ao working tree normalizando apenas CRLF/LF. A cópia foi removida. Nenhuma aplicação do patch ocorreu no repositório.

Essas inspeções não representam execução das suítes nem aprovação visual. A branch permanece `develop` e o HEAD permanece na base informada.

A validação após as correções dos testes consta na consolidação. A execução R4 anterior está discriminada no início deste relatório. Foram preparadas provas de resultados/estação, cores, resultados entre leituras, primeira leitura, repetição, nova montagem, sessão/conta/participação, ausência com e sem prova vigente, compatibilidade com API anterior e rejeição de payloads inválidos. O backend tem testes dirigidos de escopo, snapshot read-only, limite/índice, contrato HTTP e metadados da migration. As duas novas provas PostgreSQL preparadas usam as fixtures e guardas locais existentes: resultados/estação/ocorrências e escopo; recibo e sucessora vigente da ausência. As duas provas foram aprovadas pelo responsável na execução manual local.

Comando dirigido preparado para uma futura etapa autorizada, no diretório `app/`:

```powershell
node --test --test-reporter=spec tests/authVisualIntegration.test.cjs tests/eventEntry.test.cjs tests/eventAdmissionService.test.cjs tests/homeFlow.test.cjs tests/homeReturnEvaluation.test.cjs tests/participante01Home.test.cjs tests/externalQueueVisualR01.test.cjs tests/autoQueueSync.test.cjs tests/arenaQueueService.integration.test.cjs tests/arenaResultFeedback.test.cjs tests/participante02aFilaVisual.test.cjs tests/participationActionScreens.test.cjs tests/participante05aDetalhesVisual.test.cjs tests/participante03Screens.test.cjs tests/participante03R1.test.cjs tests/refinamento01ParticipantUx.test.cjs tests/profile.test.cjs tests/participationHistoryService.integration.test.cjs
```

Para a futura validação unitária dirigida no diretório `backend/`, usar ambiente sintético isolado: `NODE_ENV=test`, dotenv apontado para arquivo inexistente, URLs em loopback porta 1 e os quatro TTLs de idempotência (`ADMIN`, `STAFF`, `PARTICIPANT_QUEUE` e `EVALUATION`) explicitamente definidos. Inspecionar os scripts e o ambiente antes de executar. Não executar o arquivo de integração PostgreSQL como parte desse comando.

```powershell
$env:TSX_TSCONFIG_PATH = 'tsconfig.test.json'
node --import=tsx --test --test-reporter=spec test/unit/queue-state.test.ts test/unit/participant-queue-http.test.ts test/unit/queue-recent-results-index.test.ts test/unit/push-migration.test.ts test/unit/evaluation-read.test.ts test/unit/evaluation-read-http.test.ts
```

## Roteiro de homologação visual aprovado pelo responsável, com aceite final da R6

1. Comparar Welcome, login e cadastro no iOS, Android e Web. Alternar campos, senha visível, erros e teclado; conferir autofill, foco e rolagem.
2. Conferir entrada direta, fila externa e bloqueio oficial de entradas. Verificar “Voltar”, programação original e recuperação de intenção anterior, sem afirmação de término do evento.
3. Conferir catálogo, fila vazia, posição, conexão oscilante e estação chamada. Sem resultado oficial, desaparecer/substituir uma entrada não pode produzir conclusão, ausência ou remoção.
4. Abrir cada confirmação sensível, cancelar e confirmar, inclusive com troca de aba/sessão e mudanças da chamada. Conferir safe areas, rolagem e voltar/Escape, sem ação obsoleta ou duplicada.
5. Conferir histórico paginado, participações distintas no mesmo evento, atendimentos repetidos, ordem dos detalhes, cronologia em um ou mais dias e fontes ampliadas.
6. Conferir editor com dados preexistentes, estrelas horizontais, comentário multilinha, prazo e contador. Alterar só a nota, adicionar primeiro comentário tardio e reabrir tentativa incerta após o prazo.
7. Com backend atualizado no ambiente autorizado pelo operador, concluir dois atendimentos da mesma experiência em estações diferentes; conferir nome, estação, verde, ordem e ausência de repetição durante polling. Marcar ausência com/sem reentrada e remover tanto quem aguarda quanto quem foi chamado. Conferir amarelo/vermelho suave, prova de retorno ao fim da fila e sua retirada após nova chamada/conexão desatualizada. Trocar aba, conta e participação; reabrir a Arena e confirmar que a primeira leitura não reapresenta histórico. Não confundir desistência ou encerramento com remoção.

## Arquivos do cumulativo final

| Área | Arquivos |
| --- | --- |
| Componentes e paleta | `app/components/ParticipationCard.js`, `app/components/ui/AuthBackground.js`, `ParticipantDialog.js`, `StarRating.js`, `app/theme/participantColors.js` |
| Autenticação | `app/screens/auth/LoginScreen.js`, `RegisterScreen.js` |
| Entrada e Home | `app/screens/event-entry/EventEntryScreen.js`, `EventConfirmationScreen.js`, `app/screens/home/HomeScreen.js`, `HomeFlowScreen.js` |
| Arena | `app/screens/arena/RealArenaScreen.js`, `app/utils/arenaQueuePresentation.js` |
| Leitura autorizada de resultados | `app/services/arenaQueueService.js`, `backend/src/events/queue-results.read.ts`, `queue-state.service.ts`, `queue-state.types.ts`, `participant-queue.controller.ts` |
| Histórico e avaliação | `app/screens/participation/ParticipationsRealScreen.js`, `ParticipationRealDetailsScreen.js`, `EvaluationScreen.js`, `RealEvaluationScreen.js`, `RealEvaluationEditScreen.js` |
| Testes e harnesses | `app/tests/authVisualIntegration.test.cjs`, `autoQueueSync.test.cjs`, `eventEntry.test.cjs`, `homeFlow.test.cjs`, `homeReturnEvaluation.test.cjs`, `participante01Home.test.cjs`, `participante02aFilaVisual.test.cjs`, `participante03R1.test.cjs`, `participante03Screens.test.cjs`, `participationActionScreens.test.cjs`, `refinamento01ParticipantUx.test.cjs`, `helpers/externalQueueR01Harness.cjs`, `helpers/questionnaireHarness.cjs` |
| Documentação | `docs/refinamentos/REFINAMENTO_01_IMPLEMENTACAO.md` |
| Regressões dos resultados | `app/tests/arenaResultFeedback.test.cjs`, `arenaQueueService.integration.test.cjs`, `autoQueueSync.test.cjs`, `backend/test/unit/queue-state.test.ts`, `participant-queue-http.test.ts`, `backend/test/integration/queue-state.integration.test.ts` |
| Índices e metadados | `backend/drizzle/0012_queue_recent_results_index.sql`, `backend/drizzle/meta/_journal.json`, `0011_snapshot.json`, `backend/src/database/schema/participations.schema.ts`, `idempotency.schema.ts`, `backend/test/unit/queue-recent-results-index.test.ts` |
| Compatibilidade das guardas | `backend/test/integration/admin-event-operations-db-guard.ts`, `backend/scripts/prepare-staff-homologation.cjs`, `prepare-staff-a4-homologation.cjs`, `backend/test/unit/push-migration.test.ts` |

Evidência única em `qa-evidence/REFINAMENTO_01-changes.diff`, incluindo este relatório sobre a base indicada. SHA-256 informado na entrega. A validação PostgreSQL local e a homologação visual final da R6 estão concluídas, conforme relato do responsável. Task encerrada com pendência exclusiva de versionamento desta consolidação documental.
