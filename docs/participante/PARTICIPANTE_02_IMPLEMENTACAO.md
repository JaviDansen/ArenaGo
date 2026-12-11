# ArenaGO â€” PARTICIPANTE-02 â€” RelatÃ³rio de implementaÃ§Ã£o

> **Estado vigente:** ajuste de contagem pessoal na secao 10.17 aguardando validacao; resultados das campanhas anteriores permanecem historicos.

**ResponsÃ¡vel:** Heliom (Frontend e Backend) Â· **CoordenaÃ§Ã£o:** responsÃ¡vel principal do ArenaGO
**Branch:** `feature/heliom-participante-ux` Â· **Agent:** Claude Code (Claude Opus 5.5)
**RelatÃ³rio Ãºnico da task** e patch cumulativo Ãºnico em `qa-evidence/PARTICIPANTE_02-changes.diff`.

## 1. Rodada 1 â€” Bloco A + correÃ§Ã£o do aviso obsoleto (03/12/2026)

**Estado:** planejamento registrado antes de alterar cÃ³digo (Â§1â€“Â§4); implementaÃ§Ã£o concluÃ­da (Â§5â€“Â§6); **validaÃ§Ã£o automatizada interna executada em 03/12 com autorizaÃ§Ã£o do Heliom** (Â§7.2). IntegraÃ§Ã£o PostgreSQL e homologaÃ§Ã£o fÃ­sica pendentes. Blocos B e C **nÃ£o iniciados**, por decisÃ£o do responsÃ¡vel.

**AtualizaÃ§Ã£o 04/12/2026:** auditoria independente sobre `52f62a0`: Bloco A aprovado na revisÃ£o estÃ¡tica, **GO condicionado para validaÃ§Ã£o**. Complementos pedidos preparados no Â§8: cobertura PostgreSQL (2 testes novos, **nÃ£o executados**) e procedimento da campanha. Campanha PostgreSQL e conferÃªncia no aparelho pendentes.

### 1.1 AutorizaÃ§Ã£o e limites desta rodada

Parecer do responsÃ¡vel apÃ³s auditoria independente pelo GitHub (03/12): **GO condicionado para o Bloco A**, apÃ³s atualizaÃ§Ã£o da base e conferÃªncia do diagnÃ³stico. TambÃ©m inclui a correÃ§Ã£o do aviso obsoleto e seu teste comportamental. Nesta rodada nÃ£o hÃ¡:
- inÃ­cio dos Blocos B e C;
- migration (o nÃºmero `0010` fica reservado provisoriamente para o push, condicionado Ã  coordenaÃ§Ã£o de schema, journal e snapshots);
- acesso a banco, instalaÃ§Ã£o de dependÃªncias ou alteraÃ§Ã£o dos serviÃ§os crÃ­ticos da STAFF-PUSH-BRIDGE;
- novas campanhas de teste sem autorizaÃ§Ã£o: os testes sÃ£o preparados, mas nÃ£o executados.

Staging, commit e push ficam com o Heliom, pelo VSCode.

### 1.2 Baseline efetiva e procedimento Git

| Item | Valor |
|---|---|
| Baseline desta rodada | **`86d58afa7343de9c43187f8bc1f2f2588f6a323f`** (`origin/develop` em 03/12) |
| Branch remota do Heliom antes do push | `af76cd3b9737d3334ba49892774f1d76c9f9ff69`, 5 commits atrÃ¡s da baseline e sem commits exclusivos |
| Procedimento executado | `git fetch origin`; as duas alteraÃ§Ãµes locais antigas e sem commit (`docs/PARTICIPANTE_02A_â€¦` e `docs/PARTICIPANTE_05A_â€¦`, seÃ§Ãµes de validaÃ§Ã£o de 27/11 jÃ¡ superadas) foram preservadas em `git stash` nomeado (`heliom-local-docs-02A-05A-validacao-27-11`) e em patch fora do repositÃ³rio; depois, `git merge --ff-only origin/develop` (`aa5110a` â†’ `86d58af`). Sem merge com commit, rebase, reset ou force push. |
| Estado apÃ³s o procedimento | Working tree limpo, `HEAD = 86d58af`, 5 Ã  frente do upstream remoto (atÃ© o push do Heliom) |
| Lockfiles | `app/`, `backend/` e `qa/regression/` idÃªnticos entre `af76cd3` e `86d58af` |

O delta `af76cd3..86d58af` (frente Admin: ADMIN-09/10/10.1) **nÃ£o altera** nenhum arquivo do Bloco A: `experiences.*`, `arenaQueueService.js`, `RealArenaScreen.js`, `arenaQueuePresentation.js` e os testes do catÃ¡logo e da Arena. Em `app/tests/helpers/questionnaireHarness.cjs`, acrescenta apenas um stub de `AppState` usado pelo Admin.

### 1.3 ConferÃªncia do diagnÃ³stico e da campanha do Â§9

O diagnÃ³stico tÃ©cnico da seÃ§Ã£o 13.4 estÃ¡ transcrito integralmente no **Anexo A** e foi entregue em arquivo ao responsÃ¡vel. A campanha do Anexo A Â§9 foi executada em **`af76cd3`** (nÃ£o em `86d58af`), numa cÃ³pia exportada com `git archive`, com os `node_modules` do clone (mesmos lockfiles). Ambiente: Node `v22.23.5` (o backend declara `>=24.15.0`). Resultados:

| VerificaÃ§Ã£o | Comando | Exit | Resultado |
|---|---|---:|---|
| App | `node --test --test-reporter=tap tests/*.test.cjs` | 0 | 1365/1365 |
| Backend unitÃ¡rio | `tsx --test --test-reporter=tap test/unit/*.test.ts` (ambiente sintÃ©tico da bridge, sem banco) | 0 | 1401/1401 |
| QA | `npm test` em `qa/regression` | 0 | 52/52 |
| Typecheck de produÃ§Ã£o, lint, build | `tsc -p tsconfig.json --noEmit --incremental false`; `npm run lint`; `npm run build` | 0 | OK |
| Typecheck de testes | `npm run typecheck:test` | 2 | TS2883 atribuÃ­do ao link simbÃ³lico de `node_modules`; `tsc -p tsconfig.test.json --preserveSymlinks` â†’ exit 0 |
| Bridge (6 suÃ­tes) | `call-next`, `staff-call-publication`, `staff-entry-call`, `staff-http`, `staff-entry-http`, `mutation-session-http` | 0 | 148/148 |

Esses nÃºmeros sÃ£o **linha de base em `af76cd3`**. Como o delta atÃ© `86d58af` nÃ£o toca os arquivos do Bloco A, a tendÃªncia Ã© que a linha de base se mantenha, mas **nÃ£o hÃ¡ nova execuÃ§Ã£o em `86d58af`**. A validaÃ§Ã£o desta rodada depende de autorizaÃ§Ã£o (Â§7).

### 1.4 ReverificaÃ§Ã£o dos contratos do Bloco A em `86d58af`

- `GET /events/:eventId/experiences` (`experiences.controller.ts`) mapeia explicitamente `eventId`, `observedAt`, `acceptingNewQueueEntries` e, por experiÃªncia, `id`, `name`, `acceptingNewQueueEntries`, `waitingCount` e `stations[{id,label,available}]`. Um campo nÃ£o mapeado nÃ£o chega ao App.
- `ExperiencesService.getEventExperiences`: titularidade (`participations.status = 'active'`), relÃ³gio, disponibilidade e consulta Ãºnica do catÃ¡logo no mesmo snapshot `REPEATABLE READ READ ONLY`; CTE `waiting_counts`; `access_denied` â†’ 404 genÃ©rico.
- `service_sessions` tem `experience_id` e `station_id` `NOT NULL`, FK composta `(station_id, experience_id) â†’ stations(id, experience_id)`, status `pending|completed|absent|canceled`, unicidade por `queue_entry_id` e Ã­ndice `ix_service_sessions_experience_status_called`.
- `app/services/arenaQueueService.js`: `parseArenaExperiences` descarta `stations` e `observedAt`; `parseArenaQueue` valida `serviceSession.station.id`, mas nÃ£o o devolve.
- `app/screens/arena/RealArenaScreen.js`: `syncSilent` nÃ£o limpa `notice`, e o aviso Ã© exibido quando nÃ£o hÃ¡ entrada corrente (G1, confirmado pela auditoria do responsÃ¡vel).

## 2. Plano aprovado para o Bloco A

1. **Backend:** CTE `completed_by_station` na consulta existente (sessÃµes `completed` das experiÃªncias do evento, agrupadas por `station_id`, antes do join); `completedCount` por estaÃ§Ã£o; total da experiÃªncia = soma das estaÃ§Ãµes (exato pela FK composta e pelo `station_id NOT NULL`). Mesma validaÃ§Ã£o de inteiro seguro de `waitingCount`. Sem rota, tabela, Ã­ndice ou migration novos; sem consulta adicional.
2. **HTTP:** `completedCount` mapeado explicitamente para a experiÃªncia e para cada estaÃ§Ã£o.
3. **Parser (App):** preserva `observedAt`, `stations[]` (`id`, `label`, `available`, `completedCount`) e `completedCount` da experiÃªncia; IDs de estaÃ§Ã£o Ãºnicos no catÃ¡logo. Campo ausente â†’ `null` (mÃ©trica oculta, nunca zero); campo invÃ¡lido â†’ erro. Soma das estaÃ§Ãµes divergente do total â†’ mÃ©tricas daquela experiÃªncia ocultas. `parseArenaQueue` passa a devolver `stationId`.
4. **UI:** no card de cada experiÃªncia, ao lado de "N pessoas aguardando", a mÃ©trica "N atendimentos concluÃ­dos" (somente com dado real) e a lista compacta de estaÃ§Ãµes ("EstaÃ§Ã£o A Â· DisponÃ­vel Â· 5 concluÃ­dos"). IndisponÃ­vel em tom secundÃ¡rio; `available` nunca vira "livre" ou "ocupada". Com uma entrada corrente (card compacto), a lista vira um resumo de uma linha. Sem botÃ£o por estaÃ§Ã£o. Paleta, Ã­cones e hierarquia aprovados preservados; elementos novos como funÃ§Ãµes de apresentaÃ§Ã£o sem hooks, sem alterar a ordem dos `useState`.
5. **G1:** `setNotice(null)` no ramo de sucesso de `syncSilent`, como em `refresh`, com teste comportamental.

## 3. Pontos registrados para o Bloco B (nÃ£o implementados)

- **Ponto complementar do responsÃ¡vel:** quando o ingresso termina `unconfirmed`, `arenaQueueService` devolve `after ?? before`, e a `RealArenaScreen` aplica `result.state` e marca `syncStale = false`. Ã‰ preciso distinguir o estado oficialmente relido do fallback anterior.
- Retirada voluntÃ¡ria da fila interna (C-15) pelo endpoint existente, sem reconstruir o backend.

## 4. PendÃªncias fora desta rodada

Bloco C completo (push e alertas unificados), decisÃµes D-05 a D-13 do Anexo A, integraÃ§Ã£o PostgreSQL autorizada do agregado, homologaÃ§Ã£o fÃ­sica.

## 5. ImplementaÃ§Ã£o da rodada 1

### 5.1 Backend â€” `GET /events/:eventId/experiences` (aditivo)

- `experiences.types.ts`: `completedCount: number` em `ExperienceState` e em `ExperienceStationState`, com a semÃ¢ntica documentada (sessÃµes `completed`; nÃ£o sÃ£o pessoas nem conquistas do titular).
- `experiences.service.ts`: nova CTE `completed_by_station` na **mesma** consulta do catÃ¡logo (`service_sessions` com `status = 'completed'` das experiÃªncias do evento, `GROUP BY ss.station_id`) e `LEFT JOIN` por estaÃ§Ã£o. Coluna `stationCompletedCount` (`NULL` quando a experiÃªncia nÃ£o tem estaÃ§Ã£o; `'0'` para estaÃ§Ã£o sem conclusÃµes). Total da experiÃªncia = soma das estaÃ§Ãµes. A validaÃ§Ã£o de inteiro seguro (`safeCount`) Ã© a mesma de `waitingCount` e cobre tambÃ©m a soma; valor invÃ¡lido aborta a transaÃ§Ã£o, como antes. Titularidade, 404 genÃ©rico, snapshot `REPEATABLE READ READ ONLY`, ordem, `waitingCount` e `acceptingNewQueueEntries` inalterados. Sem consulta adicional, rota, tabela, Ã­ndice ou migration.
- `experiences.controller.ts`: mapeamento explÃ­cito de `completedCount` na experiÃªncia e em cada estaÃ§Ã£o; nenhum outro campo novo Ã© exposto.

### 5.2 App â€” parser, apresentaÃ§Ã£o e Minha Arena

- `services/arenaQueueService.js`:
  - `parseArenaExperiences` preserva `observedAt` (ISO vÃ¡lido; ausente â†’ `null`), `stations[]` (`id` UUID Ãºnico em todo o catÃ¡logo, `label` nÃ£o vazio, `available` booleano, `completedCount`) e `completedCount` da experiÃªncia. Contagem ausente â†’ `null`, nunca zero; contagem presente e invÃ¡lida â†’ erro, como os demais campos.
  - Totais sÃ³ sÃ£o exibidos quando coerentes (experiÃªncia = soma das estaÃ§Ãµes, todas com contagem). Caso contrÃ¡rio, as mÃ©tricas daquela experiÃªncia ficam ocultas e as demais nÃ£o sÃ£o afetadas.
  - `parseArenaQueue` devolve tambÃ©m `stationId` da chamada prÃ³pria.
- `utils/arenaQueuePresentation.js`: `formatCompletedCount` ("8 atendimentos concluÃ­dos"), `formatStationAvailability` ("DisponÃ­vel"/"IndisponÃ­vel"), `formatStationLine` ("EstaÃ§Ã£o A Â· DisponÃ­vel Â· 5 concluÃ­dos") e `formatStationSummary` ("2 estaÃ§Ãµes Â· 1 disponÃ­vel").
- `screens/arena/RealArenaScreen.js`:
  - Abaixo de "N pessoas aguardando", a linha "N atendimentos concluÃ­dos" (Ã­cone `check` existente), somente com dado real.
  - Novo `ArenaExperienceStations`, funÃ§Ã£o de apresentaÃ§Ã£o **sem hooks** no mesmo arquivo. O harness de testes sÃ³ transpila o arquivo da tela, por isso nada de mÃ³dulo JSX separado. Ele lista as estaÃ§Ãµes com o marcador jÃ¡ existente (`statusDot`, verde = disponÃ­vel, cinza = indisponÃ­vel) e, com uma entrada corrente (card compacto), mostra sÃ³ o resumo de uma linha. O texto da estaÃ§Ã£o indisponÃ­vel mantÃ©m o cinza secundÃ¡rio de leitura: a prÃ©-visualizaÃ§Ã£o mostrou que `text.disabled` ficava ilegÃ­vel no fundo escuro, o mesmo problema de "texto auxiliar apagado" tratado na VISUAL-01.
  - Sem botÃ£o por estaÃ§Ã£o: o ingresso segue Ãºnico por experiÃªncia. Sem "livre"/"ocupada"; nenhum dado de terceiros.
  - Ordem e quantidade dos `useState` inalteradas.
- **G1:** `setNotice(null)` no ramo de sucesso de `syncSilent`, como `refresh` jÃ¡ faz. O aviso de ingresso nÃ£o reaparece quando a fila some por conclusÃ£o, ausÃªncia ou remoÃ§Ã£o.

### 5.3 DecisÃµes aplicadas nesta rodada

D-02 (sessÃµes `completed`; rÃ³tulo "atendimentos concluÃ­dos") e D-03 (ausente â†’ oculto; incoerente â†’ oculto) conforme as direÃ§Ãµes aprovadas. **`observedAt` Ã© preservado no parser, mas nÃ£o exibido** (D-04 continua em aberto; nÃ£o foi criado texto novo de atualizaÃ§Ã£o). Identidade visual preservada: mesmas cores, Ã­cones e tipografia, sem novos cards nem redesenho.

## 6. Arquivos alterados (base `86d58af`)

| Arquivo | Tipo |
|---|---|
| `backend/src/events/experiences.types.ts` | alterado |
| `backend/src/events/experiences.service.ts` | alterado |
| `backend/src/events/experiences.controller.ts` | alterado |
| `backend/test/unit/experiences.test.ts` | alterado (fixture com contagem por estaÃ§Ã£o; parÃ¢metros da SQL; 5 testes novos `P02-A`) |
| `backend/test/unit/experiences-http.test.ts` | alterado (fixture com `completedCount`; 1 teste novo `P02-A`) |
| `backend/test/integration/experiences.integration.test.ts` | alterado (chaves e contagens do cenÃ¡rio existente; 1 teste novo `P02-A`, **nÃ£o executado**) |
| `app/services/arenaQueueService.js` | alterado |
| `app/utils/arenaQueuePresentation.js` | alterado |
| `app/screens/arena/RealArenaScreen.js` | alterado |
| `app/tests/participante02Catalogo.test.cjs` | novo (parser, textos, renderizaÃ§Ã£o e G1 comportamental) |
| `docs/participante/PARTICIPANTE_02_IMPLEMENTACAO.md` | novo (este relatÃ³rio) |
| `qa-evidence/PARTICIPANTE_02-changes.diff` | novo (patch cumulativo; nÃ£o se inclui) |

Nenhuma alteraÃ§Ã£o em migrations, schema, journal, `app.json`, manifestos ou lockfiles, autenticaÃ§Ã£o, HTTP compartilhado, serviÃ§os Staff/Admin ou arquivos crÃ­ticos da bridge. Os testes `participante02aFilaVisual` (inclusive o 02A-12, "sem contadores fictÃ­cios") nÃ£o foram alterados: sem contagem do servidor, nenhuma mÃ©trica Ã© exibida.

## 7. ValidaÃ§Ã£o

### 7.1 InspeÃ§Ã£o estÃ¡tica

| VerificaÃ§Ã£o | Resultado |
|---|---|
| Parse sintÃ¡tico (`@babel/parser`; `typescript` + `decorators-legacy` nos `.ts`, `jsx` nos `.js`) dos 10 arquivos de cÃ³digo e teste alterados | 10/10 OK |
| `git diff --check` | sem erros |
| Patch: `git apply --check -R` na working tree; `git apply` numa cÃ³pia limpa de `86d58af` (`git archive`), com comparaÃ§Ã£o byte a byte | OK nos dois sentidos; arquivos idÃªnticos |

### 7.2 Campanha interna â€” 03/12/2026 (autorizada pelo Heliom; executada pelo Agent, nÃ£o por Luna Medium)

**Ambiente:** macOS 12, Node `v22.23.5`/npm `10.9.9` (o backend declara `>=24.15.0`). CÃ³pia limpa de `86d58af` (`git archive`) + este patch, idÃªntica arquivo a arquivo Ã  working tree; `node_modules` do clone por link simbÃ³lico (lockfiles inalterados; nada instalado). Backend com ambiente sintÃ©tico sem banco: `NODE_ENV=test`, `DOTENV_CONFIG_PATH=/dev/null`, `DOTENV_CONFIG_OVERRIDE=false`, `DATABASE_URL`, `DATABASE_DIRECT_URL` e `EVENTS_TEST_DATABASE_URL` = `postgresql://127.0.0.1:55439/arenago_unit_no_connection` (sem listener), quatro `*_IDEMPOTENCY_TTL_SECONDS=60`. Nenhuma conexÃ£o PostgreSQL, migration, seed ou rede externa.

| SuÃ­te / verificaÃ§Ã£o | Comando | Exit | Resultado |
|---|---|---:|---|
| CatÃ¡logo (unitÃ¡rio) | `tsx --test --test-reporter=tap test/unit/experiences.test.ts` | 0 | **11/11** (6 existentes + 5 `P02-A`) |
| CatÃ¡logo (HTTP) | `tsx --test --test-reporter=tap test/unit/experiences-http.test.ts` | 0 | **11/11** (10 + 1 `P02-A`) |
| Backend unitÃ¡rio completo | `tsx --test --test-reporter=tap test/unit/*.test.ts` | 0 | **1428/1428**, 0 falhas, ignorados ou cancelados |
| Typecheck de produÃ§Ã£o | `tsc --project tsconfig.json --noEmit --incremental false` | 0 | OK |
| Typecheck de testes | `tsc --project tsconfig.test.json --preserveSymlinks` | 0 | OK (`--preserveSymlinks` sÃ³ por causa do link de `node_modules`; ver Anexo A Â§9) |
| Lint | `npm run lint` | 1 | **1 erro anterior, fora desta task:** `test/integration/participations-creation.integration.test.ts:150` (`preserve-caught-error`), introduzido pelo commit `757eb77` (ADMIN-10.1) e presente em `86d58af`. Nenhum arquivo desta task acusou erro. NÃ£o corrigido para preservar o trabalho do Admin; comunicar Ã  frente Admin. |
| Build local | `npm run build` | 0 | OK (`dist/` sÃ³ na cÃ³pia) |
| App â€” teste novo | `node --test --test-reporter=tap tests/participante02Catalogo.test.cjs` | 0 | **11/11** (parser, textos, renderizaÃ§Ã£o e G1) |
| App completo | `node --test --test-reporter=tap tests/*.test.cjs` | 0 | **1395/1395**, 0 falhas, ignorados ou cancelados (inclui os 11 novos; reexecutado sobre o cÃ³digo final) |
| QA independente | `npm test` em `qa/regression` | 0 | **52/52** |

**Origem do erro de lint (evidÃªncia de que jÃ¡ existia na baseline).** ESLint rodado sÃ³ no arquivo `backend/test/integration/participations-creation.integration.test.ts`, em cÃ³pias limpas (`git archive`) de trÃªs commits:

| Commit | Resultado |
|---|---|
| `757eb77^` (pai do ADMIN-10.1) | exit 0, sem erro |
| `757eb777` (ADMIN-10.1) | exit 1: `` 150:27 error There is no `cause` attached to the symptom error being thrown  preserve-caught-error `` |
| `86d58af` (baseline desta rodada) | exit 1: o mesmo erro, na mesma linha |

`git blame` atribui as linhas 148â€“152 (`rollbackLocker`, `throw new AggregateError(...)` dentro do `catch (rollbackError)`) a `757eb777`. Esta rodada nÃ£o altera o arquivo (`git diff 86d58af` sobre ele: vazio).

**PrÃ©-visualizaÃ§Ã£o visual (evidÃªncia complementar, nÃ£o substitui o aparelho).** A `RealArenaScreen` real foi renderizada com `react-native-web` (bundle `esbuild` local; sÃ³ serviÃ§os de rede e autenticaÃ§Ã£o simulados) e capturada no Chrome headless em 390 px, em trÃªs cenÃ¡rios: sem fila, com totais e estaÃ§Ãµes; na fila, com o card compacto e o resumo "2 estaÃ§Ãµes Â· 1 disponÃ­vel"; backend sem contagem, com a mÃ©trica oculta. A captura foi entregue ao responsÃ¡vel em arquivo separado, fora do repositÃ³rio. Ela confirma paleta, cards, selos, Ã­cones e hierarquia aprovados, sem redesenho.

**NÃ£o executados:** integraÃ§Ã£o PostgreSQL do agregado (exige autorizaÃ§Ã£o especÃ­fica e banco dedicado), homologaÃ§Ã£o em aparelho fÃ­sico.

### 7.3 EvidÃªncia

`qa-evidence/PARTICIPANTE_02-changes.diff`: delta desde `86d58afa7343de9c43187f8bc1f2f2588f6a323f`, com arquivos alterados e novos (incluindo este relatÃ³rio) e sem o prÃ³prio patch. Gerado sem staging (`git diff` + `git diff --no-index` para os arquivos novos).

### 7.4 Parecer da rodada

**Bloco A â€” implementado e aprovado na validaÃ§Ã£o automatizada interna (Â§7.2).** Pendentes para o aceite do bloco: integraÃ§Ã£o PostgreSQL autorizada do agregado (`experiences*.integration.test.ts`) e conferÃªncia no aparelho. Blocos B e C nÃ£o iniciados.

## 8. Rodada 1 â€” complementos pedidos na auditoria independente (04/12/2026)

### 8.1 Parecer recebido e limites

A auditoria independente foi feita diretamente sobre `52f62a0d0c6276cf814a81888f28644900a0660f`. Ela aprovou na revisÃ£o estÃ¡tica o Bloco A, a consulta dos contadores, o parser, a serializaÃ§Ã£o HTTP e a G1, e confirmou que o erro de lint vem do commit administrativo `757eb777`. Esse arquivo **nÃ£o foi alterado**. Parecer: **GO condicionado para a validaÃ§Ã£o do Bloco A**.

Nesta rodada houve sÃ³ complementaÃ§Ã£o da cobertura e preparaÃ§Ã£o da campanha. NÃ£o houve inÃ­cio dos Blocos B ou C, acesso a banco, migration, instalaÃ§Ã£o de dependÃªncias, merge, nova campanha de testes nem mudanÃ§a visual (a apresentaÃ§Ã£o compacta das estaÃ§Ãµes aguarda a conferÃªncia no aparelho). Nenhuma lÃ³gica de produÃ§Ã£o foi alterada: o Ãºnico arquivo de cÃ³digo modificado Ã© a suÃ­te de integraÃ§Ã£o.

### 8.2 Cobertura PostgreSQL â€” relaÃ§Ã£o com as evidÃªncias existentes

| CenÃ¡rio pedido | EvidÃªncia existente | RelaÃ§Ã£o com o contador | DecisÃ£o |
|---|---|---|---|
| ConclusÃ£o efetiva, replay idempotente, contador nÃ£o aumenta de novo | `complete.integration.test.ts`, **"E07.5 retry sequencial/concorrente retorna uma Ãºnica conclusÃ£o"**: corrida real com bloqueio (`held`/`race`), o segundo pedido recebe `replay` idÃªntico, e `assertCompleted` confere uma Ãºnica intenÃ§Ã£o `completed` e a sessÃ£o `completed` | **Indireta.** Prova que sÃ³ existe uma linha `completed` em `service_sessions`, a mesma que a CTE `completed_by_station` conta. **NÃ£o lÃª** o catÃ¡logo nem `completedCount` | Coberto sÃ³ em parte â†’ **teste novo** |
| Idem, nova chave na mesma sessÃ£o | `complete.integration.test.ts`, **"E07.5 chaves diferentes concorrentes nÃ£o sobrescrevem resoluÃ§Ã£o vencedora"** e **"E07.5 completed/absent/canceled nunca sÃ£o concluÃ­dos por uma nova intenÃ§Ã£o"** | Indireta: o segundo pedido recebe `service_not_pending`, sem efeito | Incorporado ao teste novo |
| ConclusÃ£o durante o snapshot do catÃ¡logo | `experiences.integration.test.ts`, **"E06 snapshot conserva disponibilidade, estaÃ§Ãµes e fila apesar de commit entre as leituras"** | **Nenhuma.** O commit concorrente muda estaÃ§Ã£o, Staff, fila e `queue_accepting_entries`, mas nenhuma `service_session` | NÃ£o coberto â†’ **teste novo** |
| Contagem por status, estaÃ§Ã£o, outro evento | `experiences.integration.test.ts`, **"P02-A concluÃ­dos contam sessÃµes completed por estaÃ§Ã£oâ€¦"** (rodada 1) | Direta, mas com sessÃµes criadas por fixture SQL | Mantido; complementado pelos testes novos com operaÃ§Ãµes reais |

### 8.3 CenÃ¡rios preparados (nÃ£o executados)

Arquivo: `backend/test/integration/experiences.integration.test.ts`. Os testes usam os serviÃ§os reais `CallNextService` (E07.4) e `CompleteService` (E07.5), instanciados com o mesmo pool do serviÃ§o. As entradas de fila usam a fixture existente `addEntry`. Nenhuma operaÃ§Ã£o Staff foi reconstruÃ­da.

**P02-A conclusÃ£o real pela E07.5 soma uma vez; replay idempotente e nova chave nÃ£o aumentam o contador**
1. Uma pessoa aguardando â†’ catÃ¡logo `waiting 1, completed 0`.
2. `callNext` real â†’ sessÃ£o `pending` â†’ catÃ¡logo `waiting 0, completed 0` (chamada nÃ£o Ã© atendimento concluÃ­do).
3. `complete` real â†’ `completed` â†’ catÃ¡logo `completed 1` na experiÃªncia e na estaÃ§Ã£o; 1 intenÃ§Ã£o `complete_service_session` para a chave.
4. Estado persistido salvo; replay sequencial e dois replays simultÃ¢neos da mesma intenÃ§Ã£o â†’ `{ ...primeiro, kind: "replay" }`.
5. Nova chave na mesma sessÃ£o â†’ `service_not_pending`, sem intenÃ§Ã£o gravada.
6. Estado persistido idÃªntico, 1 intenÃ§Ã£o para a chave original, e duas leituras seguidas do catÃ¡logo continuam com `completed 1`.

**P02-A conclusÃ£o confirmada durante o snapshot do catÃ¡logo: leitura corrente consistente, seguinte inclui**
1. Uma conclusÃ£o real anterior, uma chamada `pending` real e uma pessoa aguardando â†’ `waiting 1, completed 1`.
2. Mesmo gancho do teste E06 de snapshot: `evaluateEventAvailabilityById` Ã© interceptado. Ele roda **depois** da consulta de titularidade, que fixa o snapshot `REPEATABLE READ`, e **antes** da consulta do catÃ¡logo. Nesse intervalo, o `complete` real conclui a chamada pendente em outra conexÃ£o. O teste confere no banco que a sessÃ£o jÃ¡ estÃ¡ `completed` antes de seguir.
3. Leitura corrente: o estado anterior inteiro (`completed 1` na estaÃ§Ã£o e no total, `waiting 1`, estaÃ§Ã£o disponÃ­vel, ingresso aberto). Nada da mudanÃ§a aparece pela metade.
4. Leituras seguintes: `completed 2` na estaÃ§Ã£o e no total, `waiting 1`, a conclusÃ£o contada uma Ãºnica vez.

Em toda leitura, o helper `counters` tambÃ©m confere a invariante **total da experiÃªncia = soma das estaÃ§Ãµes**.

### 8.4 Ajustes de suporte na mesma suÃ­te

- **Preflight:** alÃ©m de host, porta e banco, as trÃªs URLs precisam ser **idÃªnticas** e sem parÃ¢metros de consulta ou fragmento, como nas suÃ­tes E07 e E08.3. Um `before` confirma `current_database() = 'arenago_events_test'` antes da primeira fixture.
- **Limpeza:** as operaÃ§Ãµes reais gravam `idempotency_operations` (chamada e conclusÃ£o). `fk_idempotency_actor` (migration `0005`) referencia `users` sem cascata. Sem a exclusÃ£o dessas linhas, o `DELETE FROM users` falharia e toda a limpeza transacional seria revertida. Foi acrescentado `DELETE FROM idempotency_operations WHERE actor_user_id = ANY(<usuÃ¡rios das fixtures>)`, na mesma transaÃ§Ã£o e antes de apagar os usuÃ¡rios. A limpeza continua restrita aos UUIDs gerados pela suÃ­te.
- A suÃ­te importava `config/environment` antes, por meio de `ExperiencesService`. Os novos imports nÃ£o acrescentam leitura de configuraÃ§Ã£o nem efeitos.

### 8.5 VerificaÃ§Ã£o estÃ¡tica desta rodada (sem banco)

| VerificaÃ§Ã£o | Resultado |
|---|---|
| `tsc -p tsconfig.test.json --noEmit --incremental false` (clone, sem link simbÃ³lico) | exit 0 |
| `eslint test/integration/experiences.integration.test.ts` | exit 0 |
| `git diff --check` | sem erros |
| Compatibilidade de `experiences-http.integration.test.ts` (E08.3) com o `completedCount` novo | CompatÃ­vel: a suÃ­te confere campos especÃ­ficos, sem comparar o conjunto de chaves. NÃ£o foi alterada |

Testes de integraÃ§Ã£o **nÃ£o executados**. Nenhuma suÃ­te unitÃ¡ria foi reexecutada nesta rodada: os arquivos unitÃ¡rios e de produÃ§Ã£o nÃ£o mudaram desde a campanha interna do Â§7.2.

**DiferenÃ§as de ambiente registradas (Â§7.2):** a campanha interna usou Node `v22.23.5`, inferior ao `>=24.15.0` declarado pelo backend, e o typecheck de testes da cÃ³pia exportada usou `--preserveSymlinks`, por causa do link simbÃ³lico de `node_modules`. Os dois pontos ficam documentados. A validaÃ§Ã£o formal serÃ¡ feita no ambiente compatÃ­vel, conforme o AGENTS.md.

### 8.6 Procedimento recomendado para a campanha PostgreSQL do Bloco A

Depende de **autorizaÃ§Ã£o explÃ­cita** do responsÃ¡vel. A base dedicada da STAFF-05 **nÃ£o** Ã© substituta, e a guarda da suÃ­te aceita sÃ³ `127.0.0.1:55432/arenago_events_test`. Ambiente: Node `>=24.15.0`, `backend/` do commit auditado com estes complementos, dependÃªncias jÃ¡ instaladas (`npm ci` nÃ£o faz parte da campanha).

**Passo 0 â€” destino.** Usar uma instÃ¢ncia **local, dedicada e descartÃ¡vel** em `127.0.0.1:55432`. Antes de conectar, identificar de forma independente o processo que escuta a porta (`Get-NetTCPConnection -LocalPort 55432 -State Listen` â†’ `OwningProcess` â†’ `Get-Process`; com container, `docker port <container> 5432/tcp` deve devolver exatamente `127.0.0.1:55432`). TÃºnel ou proxy invalida a campanha.

**Passo 1 â€” ambiente da sessÃ£o (PowerShell).**

```powershell
$env:NODE_ENV = 'test'
$env:DOTENV_CONFIG_PATH = node -p "require('node:os').devNull"
$env:JWT_SECRET = [guid]::NewGuid().ToString('N')
$env:JWT_TEMP_SECRET = [guid]::NewGuid().ToString('N')
$env:STAFF_IDEMPOTENCY_TTL_SECONDS = '60'
$env:ADMIN_IDEMPOTENCY_TTL_SECONDS = '60'
$env:PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS = '60'
$env:EVALUATION_IDEMPOTENCY_TTL_SECONDS = '60'
$env:DATABASE_URL = 'postgresql://USUARIO:' + $env:POSTGRES_PASSWORD + '@127.0.0.1:55432/arenago_events_test'
$env:DATABASE_DIRECT_URL = $env:DATABASE_URL
$env:EVENTS_TEST_DATABASE_URL = $env:DATABASE_URL
Remove-Item Env:POSTGRES_PASSWORD
```

NÃ£o imprimir as URLs (contÃªm credencial).

**Passo 2 â€” preflight somente leitura** (identidade, igualdade das trÃªs URLs, banco real, migrations existentes). Interrompe a campanha se qualquer item falhar.

```powershell
$preflight = @'
const { Client } = require('pg');
const journal = require('./drizzle/meta/_journal.json').entries.map(e => String(e.when)).sort();
(async () => {
  const names = ['DATABASE_URL', 'DATABASE_DIRECT_URL', 'EVENTS_TEST_DATABASE_URL'];
  const value = process.env.DATABASE_URL;
  if (process.env.NODE_ENV !== 'test' || !value || !names.every(n => process.env[n] === value)) throw Error('ambiente/URLs');
  const url = new URL(value);
  if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.port !== '55432'
      || url.pathname !== '/arenago_events_test' || !url.username || url.search || url.hash) throw Error('destino');
  const client = new Client({ connectionString: value, ssl: false, connectionTimeoutMillis: 2000 });
  await client.connect();
  try {
    await client.query('SET default_transaction_read_only = on');
    const { rows: [db] } = await client.query(`SELECT current_database() AS name, inet_server_port() AS port,
      to_regclass('public.service_sessions') IS NOT NULL AND to_regclass('public.idempotency_operations') IS NOT NULL
        AND to_regclass('public.stations') IS NOT NULL AS schema_ok`);
    if (db.name !== 'arenago_events_test' || !db.schema_ok) throw Error('banco/schema');
    const { rows } = await client.query('SELECT created_at::text AS w FROM drizzle.__drizzle_migrations ORDER BY 1');
    const applied = rows.map(r => r.w).sort();
    if (JSON.stringify(applied) !== JSON.stringify(journal)) throw Error(`migrations: ${applied.length} aplicadas, ${journal.length} no journal`);
    console.log(`Destino confirmado; ${applied.length} migrations iguais ao journal (0001â€“0008).`);
  } finally { await client.end(); }
})().catch(e => { console.error('Preflight rejeitado:', e.message); process.exitCode = 1; });
'@
$preflight | node -
if ($LASTEXITCODE -ne 0) { throw 'Interrompa a campanha.' }
```

A campanha **nÃ£o executa migrations**. Se a instÃ¢ncia for nova e vazia, aplicar as migrations versionadas (`npm run db:migrate`, sem seed) exige **autorizaÃ§Ã£o separada**, como no procedimento do ADMIN-03, e o preflight Ã© repetido depois. Um histÃ³rico com mais de 8 migrations (por exemplo, `0009`/`0010` de outra frente) tambÃ©m interrompe a campanha atÃ© a coordenaÃ§Ã£o (D-11).

**Passo 3 â€” snapshot dos registros preexistentes** (somente leitura; guardar a saÃ­da como `antes`).

```powershell
$fingerprint = @'
const { Client } = require('pg');
const tables = { users: 'id', events: 'id', experiences: 'id', stations: 'id', participations: 'id', queue_entries: 'id',
  service_sessions: 'id', user_roles: 'id', idempotency_operations: 'id', questionnaire_versions: 'id',
  participation_profile_snapshots: 'participation_id' };
(async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: false });
  await client.connect();
  try {
    await client.query('SET default_transaction_read_only = on');
    const out = {};
    for (const [t, k] of Object.entries(tables)) {
      const { rows: [r] } = await client.query(`SELECT count(*)::int AS n, md5(coalesce(string_agg(${k}::text, ',' ORDER BY ${k}), '')) AS h FROM ${t}`);
      out[t] = `${r.n}:${r.h}`;
    }
    console.log(JSON.stringify(out));
  } finally { await client.end(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
'@
$antes = $fingerprint | node -
if ($LASTEXITCODE -ne 0) { throw 'Snapshot inicial falhou.' }
```

**Passo 4 â€” execuÃ§Ã£o focada.**

```powershell
& .\node_modules\.bin\tsx.cmd --tsconfig tsconfig.test.json --test --test-concurrency=1 --test-reporter=tap test/integration/experiences.integration.test.ts
# esperado: 12/12 (9 E06 + 3 P02-A), exit 0
& .\node_modules\.bin\tsx.cmd --tsconfig tsconfig.test.json --test --test-concurrency=1 --test-reporter=tap test/integration/experiences-http.integration.test.ts
# recomendado (regressÃ£o do mapeamento HTTP, inalterado): 23/23, exit 0
```

Opcional, se o responsÃ¡vel quiser revalidar a evidÃªncia citada no Â§8.2: `test/integration/complete.integration.test.ts` (18 testes E07.5).

**Passo 5 â€” conferÃªncia da limpeza e dos registros preexistentes.**

```powershell
$depois = $fingerprint | node -
if ($LASTEXITCODE -ne 0 -or $depois -ne $antes) { throw 'Registros divergentes apÃ³s a campanha: preservar a instÃ¢ncia e diagnosticar antes de qualquer limpeza.' }
```

Ressalva: a E08.3 sobe o `AppModule`, que pode inserir os jogos canÃ´nicos e o questionÃ¡rio inicial quando a instÃ¢ncia ainda nÃ£o os tem (ver ADMIN-06). Para comparar sem essa interferÃªncia, tirar o `depois` logo apÃ³s `experiences.integration.test.ts` e outro apÃ³s a E08.3. Uma diferenÃ§a restrita a `questionnaire_versions` na segunda comparaÃ§Ã£o Ã© registrada, nunca limpa.

Fingerprints iguais provam ao mesmo tempo que nenhum registro preexistente (inclusive Admins histÃ³ricos) foi alterado ou removido e que as fixtures foram totalmente limpas. Em caso de divergÃªncia, **nÃ£o** fazer limpeza manual abrangente: registrar a diferenÃ§a e decidir com o responsÃ¡vel.

**Passo 6 â€” encerramento.** Remover as variÃ¡veis da sessÃ£o (`Remove-Item Env:DATABASE_URL, Env:DATABASE_DIRECT_URL, Env:EVENTS_TEST_DATABASE_URL, Env:JWT_SECRET, Env:JWT_TEMP_SECRET`) e, se a instÃ¢ncia foi criada sÃ³ para a campanha, encerrÃ¡-la. Registrar neste relatÃ³rio os comandos, exits e contagens (aprovados, falhos, ignorados).

### 8.7 DecisÃµes registradas para os prÃ³ximos blocos (nÃ£o implementadas)

| DecisÃ£o | Registro |
|---|---|
| D-02, D-03 | Aprovadas (aplicadas na rodada 1) |
| D-04 | DireÃ§Ã£o aprovada: com dados desatualizados, mostrar o horÃ¡rio da Ãºltima observaÃ§Ã£o confirmada (`observedAt` jÃ¡ preservado no parser) |
| D-05 | "Sair desta fila" aprovada, com confirmaÃ§Ã£o contextual. **CorreÃ§Ã£o da reconciliaÃ§Ã£o:** o desaparecimento da entrada corrente **nÃ£o** prova a retirada, porque pode ter ocorrido conclusÃ£o, ausÃªncia ou remoÃ§Ã£o concorrente. SÃ³ afirmar "vocÃª saiu da fila" com resultado oficial do endpoint (`withdrawn`). Sem essa prova, usar feedback neutro ("Sua fila foi atualizada"), sem atribuir causa |
| D-06 | AmpliaÃ§Ã£o da desistÃªncia externa fica para a PARTICIPANTE-03 |
| D-07 | DireÃ§Ã£o recomendada: Expo Push com seguranÃ§a reforÃ§ada e `PUSH_PROVIDER` padrÃ£o `none`, condicionada Ã  compatibilidade e Ã  infraestrutura |
| D-08 | Melhor esforÃ§o pÃ³s-commit aprovado como direÃ§Ã£o. **A exclusÃ£o da consulta de receipts nÃ£o estÃ¡ aprovada.** Antes do Bloco C, apresentar uma estratÃ©gia proporcional para receipts e tokens invÃ¡lidos |
| D-09 | Pedido de permissÃ£o contextual, sem bloquear o fluxo principal |
| D-10 | VÃ­nculo por sessÃ£o aprovado como direÃ§Ã£o, mas sessÃ£o ativa nÃ£o garante instalaÃ§Ã£o ativa. Antes de implementar, definir constraints, concorrÃªncia, titularidade, transferÃªncia de tokens e operaÃ§Ãµes tardias |
| D-11 | Migrations e numeraÃ§Ã£o dependem de coordenaÃ§Ã£o com Admin e STAFF-06 |
| D-12 | AlteraÃ§Ãµes compartilhadas serÃ£o comunicadas previamente |
| D-13 | AGENTS.md preservado |

### 8.8 Arquivos modificados nesta rodada

| Arquivo | AlteraÃ§Ã£o |
|---|---|
| `backend/test/integration/experiences.integration.test.ts` | preflight reforÃ§ado, `current_database()`, limpeza de intenÃ§Ãµes das fixtures, 2 testes novos `P02-A` (nÃ£o executados) |
| `docs/participante/PARTICIPANTE_02_IMPLEMENTACAO.md` | estado e esta seÃ§Ã£o 8 |
| `qa-evidence/PARTICIPANTE_02-changes.diff` | regenerado: mesma baseline `86d58af`, mesmos 11 caminhos, agora com os complementos |

### 8.9 Parecer desta rodada

Complementos da auditoria preparados, com verificaÃ§Ã£o estÃ¡tica limpa. O Bloco A continua **aprovado na revisÃ£o estÃ¡tica**, com **GO condicionado Ã  campanha PostgreSQL** (Â§8.6, sob autorizaÃ§Ã£o) e Ã  **conferÃªncia no aparelho**. Blocos B e C nÃ£o iniciados.

---

## Anexo A â€” DiagnÃ³stico tÃ©cnico inicial (seÃ§Ã£o 13.4), entregue em 03/12/2026


**Data:** 03/12/2026
**ResponsÃ¡vel pela task:** Heliom (Frontend e Backend)
**Agent:** Claude Code (Claude Opus 5.5), no clone macOS do Heliom
**Natureza desta entrega:** diagnÃ³stico e plano. Nenhuma alteraÃ§Ã£o em cÃ³digo, testes, configuraÃ§Ã£o ou documentos do repositÃ³rio; nenhuma instalaÃ§Ã£o; nenhum acesso a banco, Neon, Expo/EAS ou serviÃ§o externo. **AtualizaÃ§Ã£o de 03/12:** o Heliom autorizou testes internos; a campanha da base `af76cd3` foi executada numa cÃ³pia temporÃ¡ria, fora do repositÃ³rio (Â§9).

**Como foi feito:** `git fetch` (atualiza sÃ³ as referÃªncias remotas), exportaÃ§Ã£o somente leitura da Ã¡rvore de `af76cd3` para uma pasta temporÃ¡ria (`git archive`) e leitura do cÃ³digo real. A pasta de trabalho do Heliom nÃ£o foi tocada. Os dois arquivos da bridge recebidos sÃ£o idÃªnticos aos do repositÃ³rio apÃ³s normalizaÃ§Ã£o CRLFâ†’LF; o SHA-256 LF do patch confere com o handoff (`e4bb23dc8311f3b9c0a7b95960aeeab35dbc43ee2c715f2e48002c50738a562e`).

Caminhos e linhas abaixo referem-se a `af76cd3`.

---

### 1. Branch, HEAD, upstream, situaÃ§Ã£o local e baseline

| Item | Estado verificado |
|---|---|
| Branch local | `feature/heliom-participante-ux`, upstream `origin/feature/heliom-participante-ux` |
| HEAD local | `aa5110a` â€” **42 commits atrÃ¡s**, 0 Ã  frente (apÃ³s o fetch de 03/12) |
| Working tree local | 2 docs alterados sem commit: `docs/PARTICIPANTE_02A_â€¦_IMPLEMENTACAO.md` e `docs/PARTICIPANTE_05A_â€¦_IMPLEMENTACAO.md` (seÃ§Ãµes "Campanha de validaÃ§Ã£o" de 27/11, jÃ¡ superadas pelo remoto). Sem stash. |
| Upstream remoto | `af76cd3` â€” confere com o handoff |
| Fast-forward | PossÃ­vel (`aa5110a` Ã© ancestral de `af76cd3`), **mas `git pull --ff-only` serÃ¡ recusado**: o doc 02A tambÃ©m mudou no remoto. Ã‰ preciso descartar ou guardar essas duas alteraÃ§Ãµes locais antes. O Agent nÃ£o faz isso sem autorizaÃ§Ã£o (seria descartar trabalho local). |
| `origin/develop` | **AvanÃ§ou para `86d58af`** (merge da frente Admin: ADMIN-09/10/10.1, 30 arquivos, +1.408/âˆ’34). A afirmaÃ§Ã£o "develop = feature em `af76cd3`" jÃ¡ nÃ£o vale em 03/12. O delta nÃ£o toca nenhum arquivo previsto nesta task. Toca `participations.service.ts` (+6/âˆ’3) e `event-closure.projection.ts` (+3), que esta task nÃ£o edita. |
| `origin/feature/admin-analytics` | `7fab1b6` (03/12, ADMIN-08): **cria a migration `0009_experience_templates`** e altera `arena-structure.schema.ts` (coluna `experiences.experience_template_id`, com `icon_key` no template). Ainda nÃ£o estÃ¡ na `develop`. |
| `origin/feature/staff-06-homologacao` | `a8f5950` (03/12): sem migration; altera telas/serviÃ§os Staff e Admin. Registra `app/eas.json` ausente e o build instalÃ¡vel como **BLOQUEADO** (REM-01). |
| **Baseline efetiva proposta** | **`af76cd3`**, como no handoff. O delta da `develop` Ã© examinado antes do merge final, sem incorporaÃ§Ã£o agora. |

ObservaÃ§Ãµes de governanÃ§a (nÃ£o corrigidas, porque sÃ£o arquivos compartilhados):
- Em `af76cd3`, o `AGENTS.md` da raiz contÃ©m o **pedido** de atualizaÃ§Ã£o da polÃ­tica ("Atualizar exclusivamente o arquivo `AGENTS.md`â€¦", com Â§8 "ExecuÃ§Ã£o desta atualizaÃ§Ã£o"), e nÃ£o a polÃ­tica resultante. As regras continuam legÃ­veis (Luna Medium valida; Git proibido ao agente; PostgreSQL sÃ³ com autorizaÃ§Ã£o por campanha), mas convÃ©m o responsÃ¡vel confirmar se esse Ã© o texto pretendido.
- `app/CLAUDE.md` contÃ©m sÃ³ `@AGENTS.md`, mas `app/AGENTS.md` nÃ£o existe. Este Agent segue o `AGENTS.md` da raiz e o handoff.

---

### 2. Matriz por bloco: jÃ¡ existe / consumo parcial / falta / apenas validar

#### Bloco A â€” catÃ¡logo, estaÃ§Ãµes e contadores

| Item | Estado | EvidÃªncia |
|---|---|---|
| `GET /events/:eventId/experiences` com `observedAt`, `acceptingNewQueueEntries`, `waitingCount`, `stations[{id,label,available}]` | **JÃ¡ existe** | `experiences.service.ts:57-73` (SQL, snapshot `REPEATABLE READ READ ONLY` em `:110`); `experiences.controller.ts:25-27` |
| Mapeamento explÃ­cito no controller | **JÃ¡ existe**: campo novo Ã© descartado se nÃ£o for mapeado | `experiences.controller.ts:25-27` |
| `completedCount` por experiÃªncia e por estaÃ§Ã£o | **Falta implementar** | NÃ£o existe em `experiences.types.ts`, no service nem no controller |
| Ãndice para o agregado | **Apenas validar** | `ix_service_sessions_experience_status_called (experience_id, status, called_at)` em `participations.schema.ts:98-121` |
| Parser do catÃ¡logo no App | **Consumo parcial**: descarta `stations[]` e `observedAt` | `app/services/arenaQueueService.js:6-23` |
| ID da estaÃ§Ã£o na chamada prÃ³pria | **Consumo parcial**: valida `station.id` (`:38`), mas retorna sÃ³ `stationLabel` e `serviceSessionId` | `arenaQueueService.js:42-46` |
| ExibiÃ§Ã£o de estaÃ§Ãµes e totais na Minha Arena | **Falta implementar**. A 02A registrou "sem contadores" por falta de dados (doc 02A Â§6.6). Esta task substitui essa decisÃ£o. | `RealArenaScreen.js:567-612` |
| Estados carregando, erro, desatualizado e vazio | **JÃ¡ existe**: apenas validar com os campos novos | `RealArenaScreen.js:451-478, 562-566` |

#### Bloco B â€” filas, chamadas e atendimentos

| Item | Estado | EvidÃªncia |
|---|---|---|
| AdmissÃ£o e reconciliaÃ§Ã£o (PARTICIPANTE-01) | **JÃ¡ existe**: preservar | `ParticipationContext.js:26-38, 83-91` |
| Espera externa: posiÃ§Ã£o, chamada e polling de 5 s | **JÃ¡ existe**: validar | `HomeFlowScreen.js:18-125` (detecÃ§Ã£o de chamada `:32-35`, polling `:73-86`) |
| Ingresso interno, posiÃ§Ã£o, chamada com estaÃ§Ã£o | **JÃ¡ existe**: validar | `arenaQueueService.js:74-150`; `RealArenaScreen.js:324-375, 480-530` |
| **Retirada da fila interna (C-15)** | **Backend: jÃ¡ existe e completo.** `POST P/queue-entries/:queueEntryId/withdraw`, com `Idempotency-Key`; cancela a sessÃ£o `pending` na mesma transaÃ§Ã£o (`queue-withdrawal.service.ts:152-161`); cÃ³digos `QUEUE_ENTRY_NOT_CURRENT`, `EVENT_OPERATION_ENDED`, `PARTICIPATION_NOT_ACTIVE`. **App: falta implementar.** Nenhum consumidor (`grep withdraw` em `app/` sÃ³ encontra um rÃ³tulo de histÃ³rico); o coordenador retorna sÃ³ `{ read, join }`. | `participant-queue.controller.ts:46-58`; `arenaQueueService.js:152` |
| Desistir da espera externa (`POST P/cancel`) | **NÃ£o existe no App.** A `ExternalQueueScreen` nÃ£o tem aÃ§Ã£o; `participationActionService.js` sÃ³ cobre `finish` e `evaluation`. | DecisÃ£o D-06 (Â§6) |
| ConclusÃ£o, ausÃªncia e remoÃ§Ã£o refletidas | **JÃ¡ existe** via polling. **Lacuna comprovada (G1):** ver Â§4. | `RealArenaScreen.js:220-279, 463` |
| Nova passagem e nova chamada da mesma pessoa | **JÃ¡ existe**: a chave do alerta inclui `serviceSessionId`; validar | `queueAlertService.js:24-27` |
| Corte, residual, pausa, indisponibilidade | **JÃ¡ existe**: botÃ£o some e o selo "ENCERRADA" aparece conforme o catÃ¡logo; o servidor revalida. Validar. | `RealArenaScreen.js:568, 590-609` |
| Estados terminais e retorno contextual | **JÃ¡ existe**: preservar | `HomeFlowScreen.js:137-211` |
| `ActiveArenaScreen` e `ArenaQueueScreen` (fluxos demonstrativos) | Fora do escopo; nÃ£o tocar | `HomeFlowScreen.js:213-218` |

#### Bloco C â€” sincronizaÃ§Ã£o, feedback e push

| Item | Estado | EvidÃªncia |
|---|---|---|
| Polling de 5 s em primeiro plano (externo e Arena) | **JÃ¡ existe** | `HomeFlowScreen.js:73-86`; `RealArenaScreen.js:308-312` |
| Retomada de foreground, suspensÃ£o, Ã©poca de sessÃ£o, guardas contra resposta tardia | **JÃ¡ existe** | `ParticipationContext.js:44-66`; `RealArenaScreen.js:63-112, 147-298` |
| VibraÃ§Ã£o na chamada **interna** | **JÃ¡ existe**, em memÃ³ria e **por instÃ¢ncia da tela** (some quando a tela desmonta) | `RealArenaScreen.js:113-130`; `queueAlertService.js` |
| VibraÃ§Ã£o na chamada **externa** | **Falta implementar**: a `ExternalQueueScreen` sÃ³ muda o texto | `HomeFlowScreen.js:101-119` |
| DeduplicaÃ§Ã£o Ãºnica (polling + foreground + push) por `(type, occurrenceId)` | **Falta implementar** | â€” |
| Porta `StaffCallPublisher`, no-op e publicaÃ§Ã£o pÃ³s-commit | **JÃ¡ existe** (bridge) | `staff-notifications/staff-call-publisher.ts`, `staff-call-publication.module.ts` |
| Registro de instalaÃ§Ãµes, schema, endpoints | **Falta implementar** | â€” |
| Adaptador, transporte, tickets e receipts | **Falta implementar** | â€” |
| `expo-notifications`, configuraÃ§Ã£o nativa, EAS | **Falta tudo**: `app/package.json` sem `expo-notifications`; `app.json` sem `ios.bundleIdentifier`, `android.package`, `extra.eas.projectId` e plugin de notificaÃ§Ãµes; `eas.json` ausente (confirmado tambÃ©m no doc STAFF-06) | `app/package.json`; `app/app.json` |

---

### 3. Plano do Bloco A: agregado SQL, HTTP, parser e UI

**SQL (mesma consulta, sem ida extra ao banco).** Acrescentar uma CTE Ã  consulta existente em `experiences.service.ts:57-73`:

```sql
completed_by_station AS (
  SELECT ss.station_id, count(*)::text AS completed_count
  FROM service_sessions ss
  JOIN experiences ex ON ex.id = ss.experience_id
  WHERE ex.event_id = ${eventId} AND ss.status = 'completed'
  GROUP BY ss.station_id
)
-- â€¦ LEFT JOIN completed_by_station c ON c.station_id = s.id
```

- Conta **sessÃµes** `completed`, e nÃ£o pessoas, entradas ou chamadas. `pending`, `absent` e `canceled` ficam fora. Um replay nÃ£o cria sessÃ£o nova (unicidade por `queue_entry_id`), logo nÃ£o incrementa.
- O agregado Ã© feito antes do join, entÃ£o a contagem nÃ£o se multiplica (mesmo padrÃ£o de `waiting_counts`). As linhas continuam sendo experiÃªncia Ã— estaÃ§Ã£o.
- Total da experiÃªncia = soma das estaÃ§Ãµes, no TypeScript. Ã‰ exato porque `service_sessions.station_id` Ã© `NOT NULL` com FK composta `(station_id, experience_id) â†’ stations(id, experience_id)`, e nÃ£o hÃ¡ caminho de exclusÃ£o de estaÃ§Ã£o no cÃ³digo. EstaÃ§Ã£o indisponÃ­vel mantÃ©m o histÃ³rico. ExperiÃªncia sem estaÃ§Ã£o â†’ `completedCount: 0` e `stations: []`.
- Mesma validaÃ§Ã£o de inteiro seguro jÃ¡ usada para `waitingCount` (`:79-81`).
- Continua no snapshot RR/RO e com 404 genÃ©rico. O nÃºmero de consultas nÃ£o muda. Plano de execuÃ§Ã£o (EXPLAIN) sÃ³ em banco dedicado autorizado; nenhum Ã­ndice novo sem mediÃ§Ã£o.

**HTTP.** `ExperienceState.completedCount: number` e `ExperienceStationState.completedCount: number` em `experiences.types.ts`; mapeamento explÃ­cito dos dois campos no controller (`:25-27`). MudanÃ§a aditiva, sem rota nova, tabela ou migration.

**Parser (App).** `parseArenaExperiences` passa a preservar `observedAt` (ISO vÃ¡lido) e `stations[]`: `id` UUID Ãºnico em todo o catÃ¡logo, `label` nÃ£o vazio, `available` booleano, `completedCount` opcional. **Campo ausente â†’ `null`** (mÃ©trica oculta, nunca zero). Campo presente e invÃ¡lido â†’ erro, como hoje. **Proposta:** se a soma das estaÃ§Ãµes divergir do total da experiÃªncia, ocultar as mÃ©tricas daquela experiÃªncia em vez de derrubar a tela. `parseArenaQueue` passa a retornar tambÃ©m `stationId`. CatÃ¡logo e fila continuam tratados como snapshots distintos.

**Proposta visual mÃ­nima (sem redesenho):**
- Na linha de mÃ©tricas do card (`waitingRow`, `RealArenaScreen.js:584-587`), ao lado de "N aguardando": Ã­cone `check` + **"N atendimentos concluÃ­dos"**. A redaÃ§Ã£o evita confusÃ£o com conquistas do titular; nÃ£o usar "ConcluÃ­das" nem "vocÃª concluiu".
- Abaixo do cabeÃ§alho do card, uma lista compacta de estaÃ§Ãµes, uma linha cada: **"EstaÃ§Ã£o A Â· DisponÃ­vel Â· 5 concluÃ­dos"**. EstaÃ§Ã£o indisponÃ­vel em cinza, com "IndisponÃ­vel" (nunca "Livre" ou "Ocupada"; sem `occupied`).
- Nenhum botÃ£o por estaÃ§Ã£o. "Entrar na fila" continua Ãºnico por experiÃªncia.
- Com o card compacto (pessoa jÃ¡ na fila), a lista vira um resumo de uma linha, por exemplo "2 estaÃ§Ãµes Â· 1 disponÃ­vel".
- `observedAt`: **proposta**: usar sÃ³ no estado desatualizado, como "Ãšltimos dados confirmados Ã s HH:MM", no fuso do evento (`utils/eventTime.js`). DecisÃ£o D-04.
- Paleta e Ã­cones existentes (`participantColors`, `LineIcon`), sem cores novas.

**RestriÃ§Ã£o tÃ©cnica:** os testes da Minha Arena simulam `useState` pela ordem das chamadas (`autoQueueSync.test.cjs:461+`, `participante02aFilaVisual.test.cjs:32`). Os elementos novos ficam em componentes prÃ³prios (`screens/arena/components/`), sem acrescentar ou reordenar hooks na `RealArenaScreen`. Se um estado novo for inevitÃ¡vel, ele entra no fim da lista.

---

### 4. Retirada C-15 e demais lacunas operacionais

**C-15: o backend estÃ¡ pronto; falta sÃ³ o App.** Desenho proposto:
1. `withdraw(context, queueEntryId)` no coordenador de `arenaQueueService.js`, compartilhando o mesmo `flight` de `join` (uma operaÃ§Ã£o por vez).
2. IntenÃ§Ã£o persistida **antes** do POST, em chave prÃ³pria do SecureStore (`arenago.queue.withdraw.<userId>`: `userId`, `participationId`, `queueEntryId`, `key`), sem tokens.
3. POST com `Idempotency-Key` e `outcomeUnknownOnNetworkError: true`, seguido sempre de `read()`:
   - a entrada atual deixou de ser `queueEntryId` â†’ retirada confirmada; limpar a intenÃ§Ã£o;
   - a mesma entrada continua â†’ resultado nÃ£o confirmado; manter a intenÃ§Ã£o e oferecer "Conferir / repetir a mesma tentativa" (mesma chave, nunca uma nova);
   - `QUEUE_ENTRY_NOT_CURRENT` â†’ a entrada jÃ¡ tinha sido encerrada por outra via; limpar a intenÃ§Ã£o, reler e usar mensagem neutra, sem afirmar retirada ou conclusÃ£o.
4. A resposta de uma entrada antiga nÃ£o altera a entrada nova: o vÃ­nculo Ã© pelo `queueEntryId` da URL e pela comparaÃ§Ã£o depois do `read()`.
5. Nunca retirar ao sair da tela, perder a rede ou fazer logout: sÃ³ pelo botÃ£o explÃ­cito.
6. UI: aÃ§Ã£o secundÃ¡ria **"Sair desta fila"** no card da fila, com confirmaÃ§Ã£o contextual. Em espera: "VocÃª continua na Arena e pode entrar em outra fila." Chamado: "Sua chamada para a EstaÃ§Ã£o X serÃ¡ cancelada." A aÃ§Ã£o fica visualmente distinta de "Sair da Arena" (`dangerOutline`, `:628-638`). A posiÃ§Ã£o exata depende do responsÃ¡vel (D-05). `finish()` passa a bloquear tambÃ©m com retirada pendente (hoje bloqueia sÃ³ com `pendingIntent` de ingresso, `:378`).

**G1 â€” aviso de sucesso obsoleto (reproduzido em teste em 03/12, Â§9).** `syncSilent` (`RealArenaScreen.js:246-250`) atualiza o estado mas nÃ£o limpa `notice`, e o aviso aparece quando `!entry` (`:463`). SequÃªncia: entrar na fila ("Entrada na fila confirmada pelo servidor.", oculto enquanto hÃ¡ entrada) â†’ o Staff conclui ou marca ausÃªncia â†’ o polling zera a entrada â†’ **o aviso antigo de sucesso reaparece**. Isso contraria o Â§13.2 ("NÃ£o fabricar feedback de sucesso ao desaparecer uma fila corrente"). CorreÃ§Ã£o proposta: amarrar o aviso ao `id` da entrada que o originou (ou limpÃ¡-lo na transiÃ§Ã£o para `null`), com teste dedicado.

**G2 â€” chamada externa sem vibraÃ§Ã£o.** Ver Bloco C.

**G3 â€” desistÃªncia da espera externa ausente no App.** DecisÃ£o D-06.

**G4 â€” alerta interno por instÃ¢ncia de tela.** Some ao desmontar e nÃ£o conversa com outras vias. SerÃ¡ resolvido pelo coordenador Ãºnico do Bloco C.

---

### 5. NotificaÃ§Ãµes: provider, instalaÃ§Ãµes, seguranÃ§a, transporte, deduplicaÃ§Ã£o e infraestrutura

#### 5.1 IntegraÃ§Ã£o com a bridge (sem tocar nas transaÃ§Ãµes Staff)
- Novo `ParticipantCallPublisher` em `backend/src/staff-notifications/`. O `publish()` sÃ³ coloca a ocorrÃªncia numa fila em memÃ³ria limitada e retorna na hora.
- O provider muda **no prÃ³prio `StaffCallPublicationModule`**, via `useFactory` com `PUSH_PROVIDER=expo|none`, **padrÃ£o `none` (no-op)**. Assim o teste da bridge que exige no-op (`staff-call-publication.test.ts:97`) continua vÃ¡lido em teste e desenvolvimento, e o push sÃ³ liga onde for configurado. O mÃ³dulo importa sÃ³ `DatabaseModule`, que nÃ£o importa `EventsModule` nem `ParticipationsModule`; nÃ£o hÃ¡ ciclo.
- Nenhuma ediÃ§Ã£o em `call-next.service.ts`, `staff-entry-call.service.ts`, `staff-entry.service.ts`, `mutation-session.ts`, `join-idempotency.ts` ou `participations.service.ts`.

#### 5.2 InstalaÃ§Ãµes (contrato proposto)
- `PUT /me/push-installations/:installationId` com `{platform, provider:"expo", projectId, token}` â†’ `200 {installationId, status:"active"}`, sem devolver o token. Ã‰ idempotente. O titular e a sessÃ£o vÃªm do principal autenticado (`mutationSession`: `userId` + `sessionId`), nunca do corpo.
- `DELETE /me/push-installations/:installationId` â†’ `204` sempre, sem revelar se o registro existe. SÃ³ desativa a linha da prÃ³pria conta **e** da sessÃ£o atual.
- **VÃ­nculo por sessÃ£o (recomendado).** O banco jÃ¡ garante **uma sessÃ£o nÃ£o revogada por usuÃ¡rio** (`uq_sessions_one_unrevoked_user`, `access.schema.ts:39`); o login revoga as sessÃµes anteriores (`auth.service.ts:324`); o refresh mantÃ©m o mesmo `session_id` (`auth.service.ts:906`). Elegibilidade de envio = instalaÃ§Ã£o ativa **e** sessÃ£o nÃ£o revogada e nÃ£o expirada. ConsequÃªncias:
  - logout online, ou novo login em qualquer aparelho, desliga o push daquela instalaÃ§Ã£o **no servidor**, mesmo sem DELETE;
  - na prÃ¡tica, **uma instalaÃ§Ã£o ativa por conta**, coerente com a polÃ­tica de sessÃ£o Ãºnica;
  - DELETE ou PUT tardio de uma sessÃ£o antiga Ã© recusado pelo guard (sessÃ£o revogada).
- **Mesmo aparelho, outra conta:** o PUT da conta B com o mesmo `installationId` ou o mesmo token transfere a linha numa transaÃ§Ã£o (`FOR UPDATE`). A conta A perde o vÃ­nculo e um DELETE tardio de A nÃ£o acha nada.
- **Logout offline:** a sessÃ£o continua vÃ¡lida no servidor atÃ© expirar ou atÃ© o prÃ³ximo login. A janela residual fica documentada; o texto genÃ©rico do alerta nÃ£o expÃµe dados, e o App ignora alerta de outra conta (Â§5.4).
- **Schema proposto (`push_installations`, migration aditiva):** `id uuid PK` (installationId aleatÃ³rio guardado no SecureStore), `user_id` FK, `session_id` FK, `provider` CHECK, `platform` CHECK (`ios`/`android`), `project_id`, `token text`, `token_hash char(64)`, `status` (`active`/`revoked`), `revocation_reason`, `created_at`, `updated_at`, `last_seen_at`. Ãndice Ãºnico parcial `token_hash WHERE status='active'`; Ã­ndice `(user_id) WHERE status='active'`.
- **ProteÃ§Ã£o do token:** fica em texto no banco (o envio precisa dele) e nunca aparece em logs, respostas ou evidÃªncias; o hash serve para unicidade e diagnÃ³stico. **RecomendaÃ§Ã£o:** ligar a "seguranÃ§a reforÃ§ada de push" do Expo (access token exigido para enviar). Sem ela, quem tiver o token consegue enviar notificaÃ§Ã£o ao aparelho. Ã‰ credencial: o responsÃ¡vel configura no ambiente (`EXPO_ACCESS_TOKEN`), nunca pelo chat.

#### 5.3 Transporte e polÃ­tica de envio (melhor esforÃ§o)
- **Sem dependÃªncia nova no backend:** o Node â‰¥ 24.15 (`backend/package.json`) tem `fetch` nativo para a API HTTP do Expo Push. `package.json` e lockfile do backend nÃ£o mudam.
- Worker no mesmo processo. **Limites propostos:** fila de 500 ocorrÃªncias, concorrÃªncia 4, timeout HTTP de 5 s, no mÃ¡ximo 2 retentativas (backoff de 1 s e 4 s, sÃ³ em 429, 5xx ou timeout), validade de 120 s contada pelo relÃ³gio do PostgreSQL desde `calledAt`. Fila cheia descarta e registra sÃ³ um cÃ³digo, sem dados.
- **RevalidaÃ§Ã£o antes de cada tentativa (uma consulta de leitura):** a ocorrÃªncia continua `pending` (`external_entry_calls` ou `service_sessions`) e pertence a `recipientUserId`; a participaÃ§Ã£o estÃ¡ no estado esperado; a instalaÃ§Ã£o estÃ¡ ativa com sessÃ£o vÃ¡lida. Uma retentativa nunca recria a chamada.
- Payload: `data {"v":1,"type":â€¦,"occurrenceId":â€¦}`; texto "VocÃª tem uma chamada na ArenaGO. Abra o aplicativo para conferir."; Android `channelId` prÃ³prio com prioridade alta; `ttl` de 120 s. Sem nome, posiÃ§Ã£o, estaÃ§Ã£o ou IDs de conta.
- Tickets: `DeviceNotRegistered` revoga a instalaÃ§Ã£o. **Receipts:** proposta de **nÃ£o consultar na 1Âª entrega** (exigiria timer de cerca de 15 min, que se perde no restart, ou persistÃªncia). DecisÃ£o D-08.
- DeduplicaÃ§Ã£o no servidor: conjunto em memÃ³ria `type:occurrenceId:installationId` com TTL. A bridge sÃ³ publica criaÃ§Ã£o nova; o transporte ainda pode duplicar.
- **Sem outbox:** uma queda entre o COMMIT e a publicaÃ§Ã£o perde o sinal; o polling cobre. Durabilidade exigiria editar as transaÃ§Ãµes crÃ­ticas, o que Ã© mudanÃ§a arquitetural a coordenar.

#### 5.4 App: permissÃ£o, recepÃ§Ã£o, navegaÃ§Ã£o e deduplicaÃ§Ã£o
- `pushInstallationService.js`: `installationId` no SecureStore; pedido de permissÃ£o **em contexto** (D-09), nunca bloqueando o uso; PUT ao autenticar e ao trocar token (`addPushTokenListener`); DELETE de melhor esforÃ§o **antes** do logout. Isso exige um gancho no `authService`/`AuthContext`, que sÃ£o compartilhados: o `logout()` incrementa a Ã©poca e apaga o access token antes do POST (`authService.js:1201-1225`), e o logout Ã© chamado de cerca de 10 telas (Auth, Perfil, Admin e Staff). Por isso o ponto Ãºnico tem de ser o `AuthContext`, e nÃ£o cada tela.
- **Coordenador Ãºnico de sinais de chamada**, no `ParticipationProvider`: chave `userId:epoch:type:occurrenceId`, memÃ³ria limitada (LRU), isolada por conta e Ã©poca. Polling, notificaÃ§Ã£o em primeiro plano e toque passam por ele: **uma vibraÃ§Ã£o por ocorrÃªncia**, e uma chamada nova legÃ­tima vibra de novo. MantÃ©m a supressÃ£o na carga inicial e na retomada sem esconder a chamada vigente. Passa a cobrir tambÃ©m a **chamada externa** (G2). Sem persistÃªncia entre reinÃ­cios: depois de reiniciar, vale a comparaÃ§Ã£o com a ocorrÃªncia oficial pendente, e um alerta antigo nÃ£o casa. TambÃ©m nÃ£o Ã© preciso instalar o AsyncStorage, que hoje nÃ£o estÃ¡ no App.
- **RecepÃ§Ã£o:** em primeiro plano, `setNotificationHandler` nÃ£o mostra banner quando o App estÃ¡ ativo e a tela jÃ¡ exibe a chamada. **Toque** (inclusive inicializaÃ§Ã£o a frio, via `getLastNotificationResponseAsync`): esperar autenticaÃ§Ã£o e restauraÃ§Ã£o â†’ validar `v`/`type`/UUID â†’ `GET /participations/current` (e `GET P/queue` quando for interna) â†’ comparar com `externalEntryCall.callId` ou `currentQueueEntry.serviceSession.id` â†’ sÃ³ entÃ£o levar Ã  aba InÃ­cio (a `HomeFlowScreen` jÃ¡ escolhe a tela pelo estado). OcorrÃªncia resolvida, outra conta ou falha de GET: nenhuma navegaÃ§Ã£o para chamada falsa; na falha, aviso de indisponibilidade temporÃ¡ria.

#### 5.5 Infraestrutura fÃ­sica (bloqueios reais)
| Requisito | SituaÃ§Ã£o em `af76cd3` |
|---|---|
| `expo-notifications` compatÃ­vel com Expo `~58.0.23` | Ausente. Instalar com `npx expo install` exige autorizaÃ§Ã£o e mexe em `package.json`/lockfile, compartilhados com a STAFF-06. |
| `app.json`: `ios.bundleIdentifier`, `android.package`, plugin `expo-notifications`, `extra.eas.projectId` | Ausentes. `slug: "app"` genÃ©rico. |
| `eas.json` e build de desenvolvimento/preview | Ausente. A STAFF-06 marca REM-01 (build instalÃ¡vel + API HTTPS) como **BLOQUEADO**. |
| Credenciais FCM v1 (Firebase) e APNs (Apple Developer pago) | Desconhecidas. Coordenar com o responsÃ¡vel. |
| Expo Go | NÃ£o serve para validar push remoto: Ã© preciso build de desenvolvimento. Conferir na documentaÃ§Ã£o do SDK 58 antes de configurar. |

---

### 6. Arquivos previstos, riscos de conflito e decisÃµes

#### 6.1 Arquivos

| Arquivo | Bloco | Tipo | CoordenaÃ§Ã£o |
|---|---|---|---|
| `backend/src/events/experiences.{types,service,controller}.ts` | A | alterado | Heliom (reservado no handoff) |
| `backend/test/unit/experiences.test.ts`, `experiences-http.test.ts`; `test/integration/experiences*.integration.test.ts` | A | alterado | SQL real sÃ³ com autorizaÃ§Ã£o |
| `app/services/arenaQueueService.js`, `app/utils/arenaQueuePresentation.js` | A/B | alterado | â€” |
| `app/screens/arena/RealArenaScreen.js` | A/B/C | alterado | Hooks: nÃ£o reordenar |
| `app/screens/arena/components/*` (cards, estaÃ§Ãµes, aÃ§Ã£o de retirada) | A/B | novo | â€” |
| `app/services/arenaQueueIntentStorage.js` (ou arquivo novo para a retirada) | B | alterado/novo | â€” |
| `app/services/queueAlertService.js`, `app/context/ParticipationContext.js`, `app/screens/home/HomeFlowScreen.js` | C | alterado | Participante |
| `app/services/pushInstallationService.js`, `pushNotificationReceiver.js` | C | novo | â€” |
| `app/services/authService.js` ou `app/context/AuthContext.js` (DELETE antes do logout) | C | alterado | **Compartilhado** (auth) |
| `app/App.js` / `app/navigation/MainTabs.js` (navegaÃ§Ã£o no toque) | C | alterado | **Compartilhado** |
| `app/package.json`, `package-lock.json`, `app.json`, `eas.json` | C | alterado/novo | **Compartilhado com a STAFF-06** |
| `backend/src/staff-notifications/staff-call-publication.module.ts` | C | alterado | Ponto de troca documentado pela bridge |
| `backend/src/staff-notifications/{participant-call-publisher,push-dispatch,expo-push.transport,push-call-eligibility,push-installations.*}.ts` | C | novo | Heliom |
| `backend/src/database/schema/push-installations.schema.ts` + `schema/index.ts` | C | novo/alterado | **`index.ts` compartilhado** (o Admin alterou) |
| `backend/drizzle/00NN_push_installations.sql`, `meta/_journal.json`, snapshot | C | novo/alterado | **`0009` jÃ¡ usado pela admin-analytics**: nÃºmero e ordem a definir |
| `backend/src/app.module.ts`, `.env.example`, `src/config/*` | C | alterado | **Compartilhado** (1 import; `PUSH_PROVIDER`, `EXPO_ACCESS_TOKEN` sem valor) |
| `backend/test/unit/staff-call-publication.test.ts` + testes novos de push | C | alterado/novo | Reexecutar a bridge |
| `docs/participante/PARTICIPANTE_02_IMPLEMENTACAO.md`, `qa-evidence/PARTICIPANTE_02-changes.diff` | todos | novo | Criados sÃ³ apÃ³s a aprovaÃ§Ã£o deste plano |

#### 6.2 Riscos de conflito
- **Admin (ADMIN-08):** migration `0009` + `arena-structure.schema.ts` + `schema/index.ts`. Esta task nÃ£o altera `arena-structure.schema.ts`, mas a migration de instalaÃ§Ãµes disputa a numeraÃ§Ã£o e o journal.
- **STAFF-06:** `app.json`, `package.json`/lockfile, `eas.json`, perfis de build e API HTTPS remota.
- **INFRA-01:** guardas de banco de teste e runner de integraÃ§Ã£o. NÃ£o integrar a branch; usar sÃ³ o procedimento autorizado.
- **Develop (`86d58af`):** delta Admin sem sobreposiÃ§Ã£o com os arquivos previstos. Revisar de novo antes do merge final.

#### 6.3 DecisÃµes que exigem aprovaÃ§Ã£o

| # | DecisÃ£o | Proposta do Agent |
|---|---|---|
| D-01 | Sincronizar o clone: descartar ou guardar as alteraÃ§Ãµes locais dos docs 02A/05A e avanÃ§ar para `af76cd3` | Guardar como patch fora do repo e entÃ£o fazer fast-forward; o Heliom executa |
| D-02 | SemÃ¢ntica e rÃ³tulo dos totais | SessÃµes `completed`; "atendimentos concluÃ­dos" (evento), nunca conquista pessoal |
| D-03 | Campo ausente ou incoerente | Ausente â†’ oculto; soma incoerente â†’ mÃ©tricas da experiÃªncia ocultas |
| D-04 | Uso de `observedAt` | SÃ³ no estado desatualizado ("Ãšltimos dados confirmados Ã s HH:MM") |
| D-05 | PosiÃ§Ã£o e texto da aÃ§Ã£o "Sair desta fila" | AÃ§Ã£o secundÃ¡ria dentro do card da fila, com confirmaÃ§Ã£o contextual |
| D-06 | DesistÃªncia da espera externa (`POST P/cancel`) | Deixar para a PARTICIPANTE-03 (jornada de saÃ­da), salvo pedido contrÃ¡rio |
| D-07 | Provider e seguranÃ§a | Expo Push com access token (seguranÃ§a reforÃ§ada); ativaÃ§Ã£o por `PUSH_PROVIDER`, padrÃ£o `none` |
| D-08 | Entrega e receipts | Melhor esforÃ§o; limites do Â§5.3; sem consulta de receipts na 1Âª entrega |
| D-09 | Momento do pedido de permissÃ£o | Na primeira entrada em fila (externa ou interna), com explicaÃ§Ã£o curta |
| D-10 | VÃ­nculo e expiraÃ§Ã£o das instalaÃ§Ãµes | Por sessÃ£o; uma instalaÃ§Ã£o ativa por conta; revogaÃ§Ã£o implÃ­cita pela sessÃ£o |
| D-11 | Migration: nÃºmero, ordem de merge e aplicaÃ§Ã£o | Escrever sÃ³ apÃ³s D-10 e definir a numeraÃ§Ã£o com Admin/STAFF-06; aplicaÃ§Ã£o em banco sÃ³ com autorizaÃ§Ã£o |
| D-12 | Arquivos compartilhados (auth, navegaÃ§Ã£o, `app.module.ts`, `.env.example`, manifestos) | MudanÃ§as mÃ­nimas e aditivas, avisadas antes de cada rodada |
| D-13 | Texto do `AGENTS.md` na raiz | ResponsÃ¡vel confirma a polÃ­tica vigente |

---

### 7. SequÃªncia de implementaÃ§Ã£o e matriz de testes e evidÃªncias

| Etapa | Depende de | Pode comeÃ§ar sozinha? |
|---|---|---|
| 0. RelatÃ³rio `PARTICIPANTE_02_IMPLEMENTACAO.md` com este plano | AprovaÃ§Ã£o | â€” |
| A1. Agregado SQL + tipos + controller + testes unitÃ¡rios/HTTP | D-02 | **Sim** |
| A2. Parser + componentes da Minha Arena + testes | D-03/D-04; parser tolera backend antigo | **Sim**, em paralelo com A1 |
| B1. CorreÃ§Ã£o G1 (aviso obsoleto) | â€” | **Sim** |
| B2. Retirada C-15 (coordenador, intenÃ§Ã£o, UI) | D-05 | **Sim** |
| C1. Coordenador Ãºnico de alertas + vibraÃ§Ã£o externa | â€” | **Sim** (sem dependÃªncia nativa) |
| C2. InstalaÃ§Ãµes + adaptador + transporte simulado | D-07, D-08, D-10, D-11 | CÃ³digo sim; **migration sÃ³ apÃ³s D-11** |
| C3. `expo-notifications`, `app.json`, EAS, recepÃ§Ã£o e navegaÃ§Ã£o | D-09, D-12, STAFF-06 (REM-01), credenciais | **NÃ£o**: bloqueado por infraestrutura |
| C4. HomologaÃ§Ã£o fÃ­sica Android/iOS | C3 + build instalado + API HTTPS | **NÃ£o** |

| Ãrea | EvidÃªncia prevista | Tipo |
|---|---|---|
| Agregado | Zero real; completed/absent/canceled/pending; 2 estaÃ§Ãµes; vÃ¡rias esperas sem multiplicaÃ§Ã£o; repetiÃ§Ã£o legÃ­tima; replay sem incremento; estaÃ§Ã£o indisponÃ­vel com histÃ³rico; isolamento entre eventos; 404 para outro titular/evento | UnitÃ¡rio + HTTP simulado; **SQL real sÃ³ com autorizaÃ§Ã£o** (`experiences*.integration.test.ts`) |
| Parser e Minha Arena | IDs, totais e estaÃ§Ãµes preservados; ausÃªncia â‰  zero; `available` â‰  ocupaÃ§Ã£o; carregando/vazio/erro/desatualizado; ordem de hooks preservada | `app/tests` (node:test) |
| Fila interna e C-15 | Ingresso; posiÃ§Ã£o; chamada com `stationId`; retirada em espera e chamado; resultado incerto com a mesma chave; `QUEUE_ENTRY_NOT_CURRENT`; entrada antiga Ã— nova; nada de retirada em blur/logout; G1 | `app/tests` |
| Fila externa | Waiting, chamada sem ativaÃ§Ã£o, confirmaÃ§Ã£o, ausÃªncia/reinserÃ§Ã£o, remoÃ§Ã£o, D06, vibraÃ§Ã£o Ãºnica | `app/tests` |
| SincronizaÃ§Ã£o | Foco, background/foreground, resposta tardia, troca de conta, revogaÃ§Ã£o | `app/tests` (suÃ­tes atuais + novos casos) |
| Registro e seguranÃ§a | Titularidade pela sessÃ£o; token repetido; troca de token; troca de conta; DELETE tardio; logout; expiraÃ§Ã£o; permissÃ£o negada; nenhum token em log | UnitÃ¡rio + HTTP simulado; SQL real autorizado para constraints |
| Publicador e transporte | Dois tipos; destino correto; erro/rejeiÃ§Ã£o sem efeito no Staff; `DeviceNotRegistered`; retentativas limitadas; revalidaÃ§Ã£o; padrÃ£o no-op | UnitÃ¡rio com transporte falso + **reexecuÃ§Ã£o das 6 suÃ­tes da bridge** |
| RecepÃ§Ã£o e push | Foreground, background, App fechado; toque apÃ³s autenticaÃ§Ã£o; polling + push duplicados; nova chamada; toque tardio; outra conta; falha de GET | UnitÃ¡rio com mÃ³dulo falso; **fÃ­sico pendente de C3/C4** |
| Staff Ã— Participante | 2 operadores/estaÃ§Ãµes; chamada externa + confirmaÃ§Ã£o; interna + conclusÃ£o; total atualizado; nova passagem; ausÃªncia/remoÃ§Ã£o; corte | Manual com build instalado (INT-02 da STAFF-06) |

Toda execuÃ§Ã£o de testes, lint, typecheck e build sÃ³ com autorizaÃ§Ã£o explÃ­cita do responsÃ¡vel (etapa equivalente a Luna Medium). Campanha PostgreSQL sÃ³ com banco dedicado, preflight e guardas.

---

### 8. Modelo recomendado e GO/NO-GO por bloco

**Modelo.** No fluxo do Heliom, o Agent Ã© o Claude Code (Opus 5.5). A seleÃ§Ã£o de modelo nÃ£o pode ser verificada pelo prÃ³prio Agent; a escolha Ã© do responsÃ¡vel. EquivalÃªncias pela polÃ­tica do `AGENTS.md`: implementaÃ§Ã£o de A, B e C1 no nÃ­vel "Sol High"; **revisÃ£o crÃ­tica independente nÃ­vel "Astra/Sol High"** para C2 (tokens, titularidade, revogaÃ§Ã£o, concorrÃªncia na troca de conta) e para a retirada C-15 (idempotÃªncia e resultado incerto); validaÃ§Ãµes rotineiras somente na etapa autorizada de execuÃ§Ã£o.

| Bloco | Parecer de inÃ­cio | CondiÃ§Ã£o |
|---|---|---|
| A (backend + App) | **GO** | Aprovar D-02 a D-04; sem migration nem dependÃªncia |
| B (G1 + C-15) | **GO** | Aprovar D-05; backend sem mudanÃ§a |
| C1 (alertas unificados + vibraÃ§Ã£o externa) | **GO** | Sem dependÃªncia nativa |
| C2 (instalaÃ§Ãµes + adaptador + transporte simulado) | **GO parcial** | CÃ³digo e testes com transporte falso apÃ³s D-07/D-08/D-10; **migration NO-GO atÃ© D-11** |
| C3/C4 (push nativo e fÃ­sico) | **NO-GO** | Bloqueado: `expo-notifications`, `app.json`, `eas.json`, credenciais FCM/APNs, build instalÃ¡vel e API HTTPS (REM-01) |
| Task completa | **NO-GO para homologaÃ§Ã£o integral** | Push fÃ­sico pendente de infraestrutura; nÃ£o hÃ¡ promessa de data |

Depois da aprovaÃ§Ã£o, o Agent cria o relatÃ³rio da task, comeÃ§a pelo Bloco A e segue incrementalmente, sem staging, commit, push, merge ou acesso a banco.

---

### 9. Campanha de validaÃ§Ã£o da base `af76cd3` â€” 03/12/2026

**AutorizaÃ§Ã£o:** testes internos liberados pelo Heliom em 03/12. Executados pelo Agent (Claude Code), **nÃ£o** por Luna Medium no fluxo Codex.

**Ambiente:** macOS 12 (Intel), Node `v22.23.5` / npm `10.9.9`. O backend declara `engines.node >=24.15.0`; o runner executou sem erro em Node 22, mas a diferenÃ§a de versÃ£o fica registrada. Ãrvore exportada de `af76cd3` com `git archive` para uma pasta temporÃ¡ria. `node_modules` reaproveitados por link simbÃ³lico do clone local; os trÃªs lockfiles (`app`, `backend`, `qa/regression`) sÃ£o idÃªnticos entre o clone e `af76cd3`, e nada foi instalado. Backend com o ambiente sintÃ©tico documentado na bridge: `NODE_ENV=test`, dotenv no dispositivo nulo, as trÃªs URLs para `127.0.0.1:55439/arenago_unit_no_connection` (sem listener confirmado antes), quatro TTLs de 60 s. Nenhuma conexÃ£o PostgreSQL, migration, seed, rede externa ou alteraÃ§Ã£o no clone.

| SuÃ­te / verificaÃ§Ã£o | Comando | Exit | Resultado |
|---|---|---:|---|
| App completo | `node --test --test-reporter=tap tests/*.test.cjs` (em `app/`) | 0 | **1365/1365**, 0 falhas/ignorados (556,7 s) |
| Backend unitÃ¡rio completo | `tsx --test --test-reporter=tap test/unit/*.test.ts` | 0 | **1401/1401**, 0 falhas/ignorados (203,5 s) |
| QA independente | `npm test` (em `qa/regression/`) | 0 | **52/52** |
| Typecheck de produÃ§Ã£o | `tsc --project tsconfig.json --noEmit --incremental false` | 0 | OK |
| Typecheck de testes | `npm run typecheck:test` | 2 | TS2883 em `test/integration/event-closure-fixture.ts:157`, apontando para `@types/superagent` **fora** da Ã¡rvore exportada. Ã‰ artefato do link simbÃ³lico (`declaration: true`). |
| Typecheck de testes (controle) | `tsc --project tsconfig.test.json --preserveSymlinks` | 0 | OK: confirma que o TS2883 Ã© do ambiente da cÃ³pia, nÃ£o do cÃ³digo |
| Lint | `npm run lint` | 0 | OK |
| Build local | `npm run build` | 0 | OK (`dist/` sÃ³ na cÃ³pia temporÃ¡ria) |

SuÃ­tes do escopo, rodadas isoladamente (todas exit 0): `experiences` 6/6, `experiences-http` 10/10, `queue-withdrawal` 35/35, `participant-queue-http` 17/17. Bridge: `call-next` 50/50, `staff-call-publication` 11/11, `staff-entry-call` 17/17, `staff-http` 11/11, `staff-entry-http` 5/5, `mutation-session-http` 54/54 = **148/148**, o mesmo total do documento da bridge.

Esses nÃºmeros estabelecem a **linha de base** da PARTICIPANTE-02. Os 1.401 do backend incluem os testes da bridge e nÃ£o devem ser somados aos 2.800 histÃ³ricos da STAFF-05.

**ReproduÃ§Ã£o do G1.** Teste temporÃ¡rio `zz_g1_aviso_obsoleto.test.cjs` (criado sÃ³ na cÃ³pia; nÃ£o faz parte do repositÃ³rio nem do patch), no mesmo padrÃ£o de mocks de `autoQueueSync.test.cjs:1547`. SequÃªncia: entrar na fila (confirmado) â†’ polling traz a chamada â†’ polling traz `currentQueueEntry: null` (conclusÃ£o pelo Staff). As verificaÃ§Ãµes intermediÃ¡rias passam: aviso oculto com a entrada presente, "Chegou sua vez!" exibido, entrada nula. **A Ãºltima falha na base:** o nÃ³ `arena-queue-notice` volta a exibir "Entrada na fila confirmada pelo servidor.". Defeito confirmado.

**CorreÃ§Ã£o candidata validada (cÃ³pia separada, nÃ£o aplicada ao repositÃ³rio).** Uma linha: `setNotice(null)` no ramo de sucesso de `syncSilent` (`RealArenaScreen.js`, apÃ³s `:248`), espelhando o que `refresh` jÃ¡ faz em `:178`. Sem novo hook e sem mudar a ordem dos `useState`. Resultado: reproduÃ§Ã£o do G1 + `autoQueueSync`, `participante02aFilaVisual`, `participante02aEventHeader`, `homeFlow`, `homeReturnEvaluation` e `participationActionScreens` = **100/100**, exit 0. A mesma seleÃ§Ã£o sem a correÃ§Ã£o (e sem a reproduÃ§Ã£o) dÃ¡ 99/99. A suÃ­te completa do App com a correÃ§Ã£o nÃ£o foi executada; deve rodar quando a correÃ§Ã£o entrar no Bloco B.

**NÃ£o executado:** integraÃ§Ã£o PostgreSQL (nÃ£o hÃ¡ PostgreSQL no Mac, e exige autorizaÃ§Ã£o por campanha), testes em aparelho fÃ­sico, push e build nativo.

## 9. Rodada 2 â€” Blocos B e C (05/12/2026)

### 9.1 PublicaÃ§Ã£o do Bloco A
As complementaÃ§Ãµes do Bloco A (Â§8) **ainda nÃ£o estÃ£o publicadas**: a branch remota segue em `52f62a0d0c6276cf814a81888f28644900a0660f`. Elas permanecem na working tree e entram neste patch cumulativo junto com B e C. Nenhum staging, commit ou push foi feito (Â§16).

### 9.2 Bloco B â€” implementado
- **C-15, retirada voluntÃ¡ria** (`app/services/arenaQueueService.js`, `withdraw`). Usa o endpoint existente `POST /participations/:participationId/queue-entries/:queueEntryId/withdraw`, sem backend novo. A intenÃ§Ã£o `{userId, participationId, queueEntryId, key}` Ã© persistida antes do POST (`createArenaWithdrawalIntentStorage`, SecureStore, chave prÃ³pria). Ingresso e retirada compartilham uma Ãºnica operaÃ§Ã£o em voo (exclusÃ£o mÃºtua). HÃ¡ revalidaÃ§Ã£o de contexto antes do envio e depois da resposta. Somente o corpo oficial ou o replay comprovam a saÃ­da; o resultado incerto mantÃ©m a mesma chave; nada Ã© repetido por polling.
- **CorreÃ§Ã£o da D-05.** Entrada que some sem prova da causa gera o aviso neutro "VocÃª nÃ£o estÃ¡ mais nesta fila.". Uma entrada nova Ã© preservada. `QUEUE_ENTRY_NOT_CURRENT` tambÃ©m Ã© tratado como neutro. Os cÃ³digos de rejeiÃ§Ã£o encerram a intenÃ§Ã£o sem afirmar sucesso.
- **Bloqueios cruzados.** Retirada pendente bloqueia ingresso (`pending_withdrawal`) e "Sair da Arena". Ingresso pendente bloqueia retirada (`pending_join`).
- **Interface** (`RealArenaScreen.js`, sem hooks novos). AÃ§Ã£o secundÃ¡ria "Sair desta fila", em estilo *ghost*, dentro do card da fila e distinta de "Sair da Arena". A confirmaÃ§Ã£o contextual diferencia espera e chamado. A recuperaÃ§Ã£o "Conferir saÃ­da desta fila" repete a mesma intenÃ§Ã£o. A identidade visual nÃ£o mudou.
- **Â§3, fallback desatualizado.** `after ?? before` foi removido. Os resultados trazem `state` (relido oficialmente, ou `null`) e `lastKnown`. Sem releitura, a tela mantÃ©m o Ãºltimo estado confirmado e liga `syncStale`. `confirmedAt` Ã© o mais antigo entre os instantes oficiais do catÃ¡logo e da fila e aparece sÃ³ junto do aviso de instabilidade.
  - **LimitaÃ§Ã£o:** nem o catÃ¡logo nem a participaÃ§Ã£o expÃµem o fuso do evento. O horÃ¡rio usa `participation.eventTimezone` quando existir e, caso contrÃ¡rio, o fuso do aparelho. Expor o fuso exigiria alterar a consulta aprovada do Bloco A ou cÃ³digo compartilhado, o que fica para decisÃ£o do responsÃ¡vel.
- **Â§4.** RevisÃ£o sem reconstruÃ§Ã£o: contadores (Bloco A), chamadas e estados oficiais preservados. A desistÃªncia externa continua na PARTICIPANTE-03 (D-06).

### 9.3 Bloco C â€” implementado
- **Alertas** (`app/services/queueAlertService.js`). NÃºcleo Ãºnico para chamada interna (`serviceSessionId`) e externa (`callId`). A chave reÃºne conta, sessÃ£o, epoch, participaÃ§Ã£o e o id oficial, sem fallback pelo nome da estaÃ§Ã£o. A memÃ³ria Ã© compartilhada pelo app (`sharedCallAlertMemory`) e limitada a 200 entradas, entÃ£o trocar de tela nÃ£o vibra de novo. A chamada externa Ã© observada pelo `subscribe` existente do `ParticipationContext`, sem hook novo. A supressÃ£o na carga inicial, na retomada e em segundo plano foi preservada, e o aviso visual continua independente da vibraÃ§Ã£o.
- **Adaptador da STAFF-PUSH-BRIDGE.** `PushStaffCallPublisher` sÃ³ enfileira (sÃ­ncrono, nunca lanÃ§a). `StaffCallPublicationModule` escolhe o publicador por `PUSH_PROVIDER`; `none`, o padrÃ£o, mantÃ©m o `NoopStaffCallPublisher`. `staff-call-publisher.ts`, `call-next.service.ts`, `staff-entry-call.service.ts`, transaÃ§Ãµes, locks, replay e idempotÃªncia nÃ£o foram alterados.
- **ConfiguraÃ§Ã£o** (`push-config.ts`). `PUSH_PROVIDER=none|expo`; `expo` exige `EXPO_ACCESS_TOKEN` e Ã© **recusado em `NODE_ENV=test`**.
- **Transporte** (`expo-push.transport.ts`). Expo Push com `fetch` nativo e sem dependÃªncia nova. 429 e 5xx sÃ£o transitÃ³rios; os demais 4xx sÃ£o permanentes. Nada de token em logs.
- **Despacho** (`push-dispatcher.ts`). Melhor esforÃ§o pÃ³s-commit, com fila de 500, concorrÃªncia 4, timeout de 5 s, 2 retentativas com backoff de 1 s e 4 s e validade de 120 s. Os valores do diagnÃ³stico foram mantidos: o backoff cabe na validade e a fila cobre picos de vÃ¡rios eventos. HÃ¡ deduplicaÃ§Ã£o limitada a 2000 entradas e revalidaÃ§Ã£o no banco antes de cada tentativa: ocorrÃªncia pendente, participaÃ§Ã£o e destinatÃ¡rio, conta ativa, instalaÃ§Ã£o ativa, sessÃ£o vÃ¡lida e prazo.
- **Receipts** (`push-receipts.ts`). Em memÃ³ria e limitados a 2000. SÃ£o consultados depois de 60 s, em lotes de 300, e descartados aos 30 min. `DeviceNotRegistered`, vindo do ticket ou do receipt, revoga a instalaÃ§Ã£o **somente se o token ainda for o do ticket** (`token_hash`). A aceitaÃ§Ã£o do ticket nÃ£o comprova entrega.
- **InstalaÃ§Ãµes** (`push-installations.service.ts` / `.controller.ts`). `PUT` e `DELETE /me/push-installations/:installationId`.
  - Titularidade e sessÃ£o vÃªm sÃ³ do principal autenticado.
  - Os locks consultivos sÃ£o ordenados (conta, token) e os Ã­ndices Ãºnicos parciais garantem uma instalaÃ§Ã£o ativa por conta e um token ativo por instalaÃ§Ã£o.
  - `revalidateMutationSession` roda antes do COMMIT, entÃ£o um registro tardio de sessÃ£o revogada Ã© desfeito.
  - InstalaÃ§Ã£o de outra conta devolve 404, sem transferÃªncia. O mesmo token apresentado por outra conta revoga a anterior (`token_reassigned`).
  - O `DELETE` sÃ³ vale para a mesma sessÃ£o; um DELETE atrasado nÃ£o revoga um novo registro. Ele responde sempre 204 e nunca devolve o token.
  - As rotas sÃ³ sÃ£o registradas com `PUSH_PROVIDER=expo`.
- **Envio elegÃ­vel.** SÃ³ hÃ¡ envio com a instalaÃ§Ã£o ativa **e** a sessÃ£o vinculada nÃ£o revogada nem expirada. Logout online revoga a sessÃ£o e corta os envios. No logout offline, a janela residual vai atÃ© a sessÃ£o expirar ou um novo login revogÃ¡-la.

### 9.4 Migration (D-11) â€” bloqueada por coordenaÃ§Ã£o
`drizzle-proposals/0010_push_installations.sql` e `drizzle-proposals/push.schema.ts.proposal` ficam **fora** de `backend/drizzle`. Ao colocÃ¡-la na pasta ativa, 23 testes de outras frentes falharam: as guardas ADMIN-07 (`admin-event-operations-db-guard.ts`: "oito migrations, de 0001 a 0008"), `schema.test.ts` (26 exportaÃ§Ãµes) e os scripts de homologaÃ§Ã£o Staff (`Journal incompatÃ­vel`). NÃ£o alterei cÃ³digo nem expectativas dessas frentes. Para integrar Ã© preciso: nÃºmero definitivo (0009 Ã© do Admin), mover o SQL, journal, snapshot, exportaÃ§Ã£o em `schema/index.ts` e atualizar essas guardas junto com as frentes donas.

### 9.5 Pendente nesta rodada (nÃ£o implementado)
- **Â§10, integraÃ§Ã£o de notificaÃ§Ãµes no app:** permissÃµes contextuais, token, renovaÃ§Ã£o, recepÃ§Ã£o em primeiro e segundo plano, cold start, navegaÃ§Ã£o apÃ³s consulta oficial e desvinculaÃ§Ã£o centralizada no logout. EstÃ¡ **bloqueada por dependÃªncia**: `expo-notifications` nÃ£o estÃ¡ instalado (proibido instalar sem autorizaÃ§Ã£o), e faltam `projectId` EAS, FCM v1, APNs e build de desenvolvimento (Â§11). Os contratos de backend e o payload (Â§9.2) jÃ¡ estÃ£o prontos para ela.
- Expo Go ou export Hermes nÃ£o comprovam push remoto. NÃ£o usei notificaÃ§Ã£o local fictÃ­cia.

### 9.6 ValidaÃ§Ã£o desta rodada (interna, autorizada pelo Heliom; nÃ£o substitui a campanha formal)
| SuÃ­te | Resultado |
|---|---|
| Backend unitÃ¡rio completo (ambiente sintÃ©tico) | 1428/1428, antes dos testes novos de push |
| `test/unit/push-notifications.test.ts` (novo) | 10/10 |
| `tsc` de produÃ§Ã£o e de testes; ESLint dos arquivos novos | OK |
| App: arenaQueue, arenaQueueService, autoQueueSync, activeArena, 02A, 02 catÃ¡logo, participationProvider, homeFlow | 107/107 e 90/90 nas suÃ­tes afetadas |
| App completo, qa/regression | **nÃ£o reexecutados nesta rodada** |
| `push-installations.integration.test.ts` (novo, 5 cenÃ¡rios) e P02-A do Â§8 | **preparados, nÃ£o executados** (PostgreSQL e migration exigem autorizaÃ§Ã£o) |

Node `v22.23.5`, inferior ao `>=24.15.0` declarado. A validaÃ§Ã£o formal serÃ¡ feita no ambiente compatÃ­vel.

## 10. ConsolidaÃ§Ã£o das implementaÃ§Ãµes concorrentes â€” 04/12/2026

### 10.1 AutorizaÃ§Ã£o, preservaÃ§Ã£o e integraÃ§Ã£o

ResponsÃ¡vel atual: responsÃ¡vel principal do ArenaGO, utilizando Codex. Modelo recomendado: GPT-6.1 Sol High; a seleÃ§Ã£o nÃ£o foi trocada nem declarada verificada pelo agente. Uma rodada consolidada de A/B/C foi autorizada, sem iniciar PARTICIPANTE-03. A produÃ§Ã£o aprovada do Bloco A permanece idÃªntica a `52f62a0`.

| ReferÃªncia | SHA / situaÃ§Ã£o |
|---|---|
| Baseline original da task | `86d58afa7343de9c43187f8bc1f2f2588f6a323f` |
| Bloco A publicado / base comum das frentes | `52f62a0d0c6276cf814a81888f28644900a0660f` |
| PublicaÃ§Ã£o B/C do Heliom | `cf2ecea81653b97e169be692753341a5c104fd0d` |
| Develop integrada e base de reconstruÃ§Ã£o da evidÃªncia atual | `64040e71988844b4564fe676f0b5df84e88440d2` |
| HEAD local antes e durante a consolidaÃ§Ã£o | `ac2a24c128312f643accc7aba409b936248cb0c6` |
| Segundo pai preparado pelo responsÃ¡vel | `MERGE_HEAD=cf2ecea81653b97e169be692753341a5c104fd0d` |

Antes das alteraÃ§Ãµes, o Codex criou `C:\DoJob\ArenaGo-backups\PARTICIPANTE_02_20261204_e70bb246`, fora do repositÃ³rio. ContÃ©m os 27 arquivos locais (11 modificados e 16 nÃ£o rastreados), caminhos relativos, conteÃºdos integrais, referÃªncias, status, patch binÃ¡rio das alteraÃ§Ãµes rastreadas, inventÃ¡rio com tamanhos/SHA-256 e hashes dos metadados. Os 27 pares origem/cÃ³pia foram conferidos antes de prosseguir. NÃ£o contÃ©m arquivos `.env` reais.

O responsÃ¡vel confirmou a execuÃ§Ã£o manual de `git stash push --include-untracked` e `git merge --no-ff --no-commit cf2ecea81653b97e169be692753341a5c104fd0d`. O merge foi preparado sem conflitos. O Codex nÃ£o executou stash, merge, staging, commit, push, reset, restore, checkout ou rebase. O stash nÃ£o foi reaplicado; a recuperaÃ§Ã£o foi seletiva a partir da cÃ³pia verificada. O merge permanece aberto: a incorporaÃ§Ã£o definitiva do histÃ³rico exige o commit posterior pelo responsÃ¡vel no VSCode, com os dois pais preservados. NÃ£o Ã© necessÃ¡rio force push.

### 10.2 Matriz de reaproveitamento

| Componente | Origem escolhida e consolidaÃ§Ã£o |
|---|---|
| CatÃ¡logo, estaÃ§Ãµes e contadores | ProduÃ§Ã£o aprovada do Heliom, preservada |
| Complementos PostgreSQL A | Heliom: chamada/conclusÃ£o reais, replay sequencial e simultÃ¢neo, tentativa com nova chave, snapshot concorrente; Codex: barreira de campanha, preflight e snapshots histÃ³ricos |
| Retirada e UI | Heliom: coordenador, armazenamento e aÃ§Ã£o contextual; Codex: comprovaÃ§Ã£o mais estrita da resposta, preservaÃ§Ã£o das intenÃ§Ãµes na falha de releitura e revalidaÃ§Ã£o no callback de finalizaÃ§Ã£o |
| Alertas | NÃºcleo Ãºnico e memÃ³ria compartilhada do Heliom, ligado tambÃ©m ao receptor e Ã  sessÃ£o oficial |
| SeguranÃ§a das instalaÃ§Ãµes | Codex: prova secreta, revisÃ£o monotÃ´nica, bindingId e revogaÃ§Ã£o condicional; acrescida FK composta conta/sessÃ£o |
| Transporte/despacho/receipts | Heliom, adaptado ao vÃ­nculo exato; limites de resposta e logs com cÃ³digos fixos |
| Aplicativo nativo | Sete componentes Codex, autenticaÃ§Ã£o central e navegaÃ§Ã£o apÃ³s consulta oficial |
| Migration | Candidata local 0011, schema/journal/snapshot consolidados; proposta 0010 do Heliom removida da Ã¡rvore final, preservada no histÃ³rico remoto |
| Testes | Heliom A/push e regressÃµes existentes preservados; cobertura adicional Codex de B/C, HTTP, versÃ£o de vÃ­nculo, autenticaÃ§Ã£o e migration |

NÃ£o existem dois controllers, duas tabelas, dois transportes ou dois providers efetivos. O cÃ³digo descartado da Ã¡rvore final permanece recuperÃ¡vel no commit do Heliom ou na cÃ³pia externa.

### 10.3 Arquitetura definitiva e contratos

`PushNotificationsModule` concentra cadastro, transporte e o Ãºnico provider `StaffCallPublisher`. `StaffCallPublicationModule` preserva a porta existente e reexporta esse mÃ³dulo. `AppModule` e a bridge compartilham a mesma instÃ¢ncia Nest. NÃ£o hÃ¡ alteraÃ§Ã£o nas transaÃ§Ãµes Staff, em `call-next.service.ts`, `staff-entry-call.service.ts`, `mutation-session.ts` ou nas regras de replay. A publicaÃ§Ã£o continua exclusivamente apÃ³s commit confirmado. O provider padrÃ£o `none` nÃ£o cria worker, timer de receipts ou transporte remoto. As rotas de instalaÃ§Ã£o sÃ£o permanentes nesta composiÃ§Ã£o; operar o cadastro nÃ£o habilita o envio.

Contrato Ãºnico:

```text
PUT /me/push-installations/:installationId
{
  provider: "expo", platform: "android" | "ios", projectId: UUID,
  token: ExpoPushToken[...] | ExponentPushToken[...],
  installationSecret: 64 caracteres hexadecimais, revision: inteiro positivo seguro
}
200 { installationId, bindingId, status: "active" }

DELETE /me/push-installations/:installationId
{ bindingId: UUID }
204, inclusive se aquele vÃ­nculo nÃ£o existir

Push data: { v: 1, type: "station_called" | "external_entry_called", occurrenceId: UUID }
Canal Android: arena-calls
```

O destinatÃ¡rio e a sessÃ£o sÃ£o derivados exclusivamente do principal autenticado. O segredo nÃ£o Ã© retornado. As respostas HTTP usam `Cache-Control: no-store`. Dados adicionais de titularidade no corpo sÃ£o recusados. O payload nÃ£o inclui conta, nome, estaÃ§Ã£o ou token; o texto apresentado Ã© genÃ©rico. InstalaÃ§Ã£o e token sÃ£o UUID/prova e endereÃ§o de transporte diferentes; conhecer um ID ou token nÃ£o prova posse.

### 10.4 Garantias de seguranÃ§a e concorrÃªncia

- A prova da instalaÃ§Ã£o tem 32 bytes aleatÃ³rios, guardados em SecureStore. O servidor guarda somente seu SHA-256. A comparaÃ§Ã£o de prova usa `timingSafeEqual`.
- O cadastro mantÃ©m uma revisÃ£o monotÃ´nica por instalaÃ§Ã£o e um `bindingId` novo a cada substituiÃ§Ã£o. A mesma revisÃ£o sÃ³ aceita o mesmo titular, sessÃ£o, token, projeto, plataforma e estado ativo: o replay exato devolve o mesmo vÃ­nculo. RevisÃµes antigas, corpo divergente e tentativa de ressuscitar revisÃ£o revogada sÃ£o recusados.
- Um token ativo em outra instalaÃ§Ã£o gera conflito, sem revogar nem transferir o registro anterior. Trocar de conta na mesma instalaÃ§Ã£o exige a prova original e revisÃ£o maior. Perda da prova/reinstalaÃ§Ã£o nÃ£o autoriza apropriar-se de um token antigo; a recuperaÃ§Ã£o operacional deverÃ¡ ser autorizada, ou usar uma nova identidade/token vÃ¡lidos.
- Um lock consultivo transacional Ãºnico serializa somente o cadastro/desvinculaÃ§Ã£o push, inclusive criaÃ§Ã£o de linha ausente. A escolha reduz complexidade e evita locks cruzados por contas/tokens; sacrifica paralelismo de cadastros, sem entrar na ordem dos locks operacionais Staff. Ãndices parciais sÃ£o a garantia final de uma instalaÃ§Ã£o ativa por conta e um token ativo por instalaÃ§Ã£o.
- A sessÃ£o Ã© revalidada antes das operaÃ§Ãµes e ao final da transaÃ§Ã£o, sob os locks existentes de identidade. Registro tardio por sessÃ£o revogada, expirada, conta inativa ou Admin sem segundo fator Ã© recusado. A limitaÃ§Ã£o temporal de expiraÃ§Ã£o apÃ³s a Ãºltima consulta e antes do commit continua sendo a mesma documentada pelo projeto.
- DELETE exige conta, sessÃ£o e `bindingId` exatos. Um DELETE anterior ao novo registro na mesma sessÃ£o nÃ£o desativa o registro posterior.
- Ticket/receipt transporta instalaÃ§Ã£o, hash do token e `bindingId` do envio. `DeviceNotRegistered` sÃ³ revoga por comparaÃ§Ã£o dos trÃªs campos. Isso cobre token Aâ†’Bâ†’A e reatribuiÃ§Ã£o legÃ­tima de conta: um hash igual nÃ£o basta para atingir uma versÃ£o nova.
- A FK composta `(session_id,user_id) â†’ sessions(id,user_id)` impede vincular sessÃ£o de outra conta mesmo fora do caminho do serviÃ§o. A unicidade anterior de sessÃ£o nÃ£o revogada por conta permanece intacta.
- Falhas de cadastro com parÃ¢metros SQL sÃ£o convertidas em problema genÃ©rico antes do filtro HTTP, para que o logger nÃ£o receba token ou prova. Logs do publicador usam apenas cÃ³digos fixos, sem conteÃºdo arbitrÃ¡rio do provedor. O token de transporte permanece no banco para permitir envio; nÃ£o aparece nas respostas/evidÃªncias reais.

### 10.5 Filas, sincronizaÃ§Ã£o e alertas

A persistÃªncia utiliza uma Ãºnica fÃ¡brica de armazenamento: namespace de ingresso e namespace de retirada, cada um com uma intenÃ§Ã£o por conta e operaÃ§Ã£o. NÃ£o hÃ¡ um segundo armazenamento concorrente para a mesma retirada. O coordenador de produÃ§Ã£o injeta SecureStore; o armazenamento volÃ¡til padrÃ£o Ã© reservado aos testes que nÃ£o injetam retirada. HÃ¡ um Ãºnico flight compartilhado entre ingresso e retirada; tentativas de outra operaÃ§Ã£o/alvo ficam bloqueadas.

A intenÃ§Ã£o precede o POST e prende a retirada Ã  participaÃ§Ã£o/entrada vistas pelo participante. A resposta oficial exige participaÃ§Ã£o, entrada, experiÃªncia, status fechado e instante vÃ¡lidos. Desaparecimento por conclusÃ£o, ausÃªncia, remoÃ§Ã£o ou fechamento gera feedback neutro. Uma entrada nova Ã© preservada. Releitura que falha mantÃ©m `state=null`, Ãºltimo estado conhecido e intenÃ§Ã£o pendente, sem desligar `syncStale`. O callback de â€œSair da Arenaâ€ verifica novamente intenÃ§Ãµes pendentes, mesmo que a confirmaÃ§Ã£o tenha sido aberta antes.

`confirmedAt` preserva o mais antigo dos instantes oficiais de catÃ¡logo/fila, sem tornar essas consultas um snapshot atÃ´mico. SÃ³ aparece durante desatualizaÃ§Ã£o. Sem fuso do evento, o horÃ¡rio Ã© identificado como UTC; o fuso do aparelho nÃ£o Ã© apresentado silenciosamente como oficial. A identidade visual, os contadores reais e a aÃ§Ã£o contextual â€œSair desta filaâ€ foram preservados.

O polling continua em aproximadamente 5 segundos e sÃ³ consulta. Alertas usam uma Ãºnica memÃ³ria compartilhada e limitada, com conta, sessÃ£o, epoch, participaÃ§Ã£o, tipo e ID oficial. O observador externo recebe a sessÃ£o oficial do contexto de autenticaÃ§Ã£o. Foreground push e polling passam pelo mesmo nÃºcleo. Carga inicial, background e retomada suprimem vibraÃ§Ã£o retroativa; ocorrÃªncias novas legÃ­timas podem vibrar. A chamada visual nÃ£o depende do resultado da vibraÃ§Ã£o. A deduplicaÃ§Ã£o em memÃ³ria tem limite e nÃ£o sobrevive ao reinÃ­cio.

### 10.6 Transporte e integraÃ§Ã£o nativa

Foram mantidos fila de 500, concorrÃªncia 4, timeout de 5 segundos, duas retentativas, backoff 1/4 segundos e validade de 120 segundos. A fila tambÃ©m Ã© limitada nas retentativas. Cada tentativa relÃª ocorrÃªncia pendente, participaÃ§Ã£o, destinatÃ¡rio, conta, instalaÃ§Ã£o, sessÃ£o, projeto e prazos operacionais; a validade Ã© conferida no PostgreSQL. O TTL Ã© recalculado depois da consulta e limitado pelo TTL retornado pelo banco.

Receipts sÃ£o acompanhados em memÃ³ria, com limite 2000, consulta em lotes de 300 apÃ³s 60 segundos e expiraÃ§Ã£o em 30 minutos. A resposta HTTP real Ã© limitada a 64 KiB, inclusive quando chunked. Falhas transitÃ³rias nÃ£o viram alteraÃ§Ãµes operacionais. Ticket aceito e receipt de aceite do provedor nÃ£o comprovam apresentaÃ§Ã£o no aparelho. ReinÃ­cio pode perder fila/receipts; entre Ãºltima consulta e entrega pode ocorrer resoluÃ§Ã£o concorrente. NÃ£o hÃ¡ outbox, entrega durÃ¡vel ou garantia de exatamente uma vez.

O responsÃ¡vel autorizou `npx.cmd expo install expo-notifications@~58.1.8`. A compatibilidade foi conferida no `bundledNativeModules.json` do Expo ~58.0.23 instalado. A instalaÃ§Ã£o resolveu `expo-notifications` 58.1.11 dentro dessa faixa, acrescentou suas dependÃªncias necessÃ¡rias e o plugin em `app/app.json`. O npm reportou 8 vulnerabilidades no conjunto auditado: 1 low, 5 moderate, 1 high e 1 critical. NÃ£o houve `audit fix`, atualizaÃ§Ã£o geral de dependÃªncias ou nova auditoria independente.

AtivaÃ§Ã£o permanece explÃ­cita e desabilitada nos exemplos:

```text
Backend: PUSH_PROVIDER=none por padrÃ£o.
         expo exige EXPO_ACCESS_TOKEN e EXPO_PUSH_PROJECT_ID.
App:     EXPO_PUBLIC_PUSH_ENABLED=false por padrÃ£o.
         true exige EXPO_PUBLIC_EXPO_PROJECT_ID vÃ¡lido e plataforma Android/iOS.
```

NÃ£o foram configurados valores reais de projeto, credenciais ou serviÃ§os. O transporte remoto Ã© recusado explicitamente em `NODE_ENV=test`, tanto na configuraÃ§Ã£o quanto no construtor do transporte quando usa fetch real. Fakes continuam permitidos.

A integraÃ§Ã£o nativa prepara canal Android antes de obter token, pede permissÃ£o contextualmente na fila e lembra a recusa sem bloquear o app. RestauraÃ§Ã£o/token renovado registram a instalaÃ§Ã£o; chamadas repetidas com o mesmo token/vÃ­nculo nÃ£o cadastram periodicamente. Resultado desconhecido reapresenta a mesma revisÃ£o/prova persistidas; alteraÃ§Ã£o de conta/sessÃ£o/token avanÃ§a a revisÃ£o. RenovaÃ§Ã£o durante PUT em voo Ã© processada depois. A autenticaÃ§Ã£o central realiza unlink de melhor esforÃ§o antes do logout, com deadline HTTP de 1200 ms e limite local de 1500 ms. Falha offline nÃ£o bloqueia logout. A janela residual de envio offline termina na revogaÃ§Ã£o/expiraÃ§Ã£o da sessÃ£o no servidor; um envio jÃ¡ entregue ao provedor nÃ£o pode ser recolhido.

Foreground, interaÃ§Ã£o e cold start verificam o payload, aguardam identidade verificada e consultam a participaÃ§Ã£o corrente; chamadas internas consultam tambÃ©m a fila. SÃ³ uma ocorrÃªncia oficial correspondente pode sinalizar o contexto/navegaÃ§Ã£o. ApÃ³s a atualizaÃ§Ã£o oficial do store, a navegaÃ§Ã£o retorna Ã  aba InÃ­cio, que mantÃ©m a autoridade de apresentaÃ§Ã£o do estado real. Respostas antigas de sessÃ£o/conta, ocorrÃªncia resolvida ou erro de consulta nÃ£o geram navegaÃ§Ã£o presumida. Admin/Staff mantÃªm seus destinos e contratos de autenticaÃ§Ã£o.

Bloqueios fÃ­sicos remanescentes: IDs Android/iOS, projeto Expo/EAS, FCM v1/APNs, credenciais, build de desenvolvimento/instalÃ¡vel, API HTTPS acessÃ­vel e homologaÃ§Ã£o em aparelhos. NÃ£o foi executado build nem envio real. Expo Go nÃ£o comprova push remoto.

### 10.7 Migration e guardas

`0011_push_installations.sql` Ã© a Ãºnica migration nova. Acrescenta `push_installations`, constraints, Ã­ndices parciais e a unicidade aditiva de `(id,user_id)` em `sessions` para a FK composta. NÃ£o altera migrations histÃ³ricas. Journal: idx 10, versÃ£o 7, instante 1796385600001, depois de `0010_admin_totp_enrollment`. `0010_snapshot.json` encadeia o snapshot anterior e inclui somente a nova tabela e a constraint aditiva de sessÃ£o. Schema exporta 28 tabelas sem duplicaÃ§Ã£o.

As guardas Admin e scripts Staff foram revisados sobre a base integrada, nÃ£o sobre a antiga lista de oito migrations. Agora conferem o sufixo 0011 por nome, sequÃªncia, instante e hash fixado. Os bancos das campanhas histÃ³ricas continuam exigindo seu prefixo fÃ­sico exato 0001â€“0009; acrescentar o sufixo no checkout nÃ£o autoriza aplicÃ¡-lo nesses bancos. Os testes existentes de destinos/roles e rejeiÃ§Ã£o de migrations fÃ­sicas extras foram preservados. Nenhuma migration ou consulta de banco foi executada nesta consolidaÃ§Ã£o.

### 10.8 Cobertura preparada e validaÃ§Ãµes pendentes

| Grupo | Arquivos / cenÃ¡rios preparados |
|---|---|
| A PostgreSQL | `experiences.integration.test.ts`: chamada/conclusÃ£o reais, replay sequencial/simultÃ¢neo, nova chave recusada, contadores Ãºnicos e snapshot antes/depois |
| B App | `participante02QueueConsolidada.test.cjs`: espera/chamado, intenÃ§Ã£o antes de POST, replay com mesma chave, ausÃªncia/remoÃ§Ã£o/conclusÃ£o concorrentes, entrada nova, falha de releitura, exclusÃ£o mÃºtua, sessÃ£o antiga e UTC explÃ­cito |
| B UI | `participante02Catalogo.test.cjs`: saÃ­da da Arena bloqueada durante retirada e recuperaÃ§Ã£o contextual |
| C App | `participante02PushConsolidado.test.cjs`: permissÃ£o negada/concedida, token renovado/em voo, revisÃ£o persistida, logout offline, conta trocada, chamada externa/interna, deduplicaÃ§Ã£o, background/retomada, cold start, formato invÃ¡lido e consulta antes de navegaÃ§Ã£o |
| C autenticaÃ§Ã£o | `participante02AuthPush.test.cjs`: ponto central de unlink, ordem do logout e falha de rede; mocks de navegaÃ§Ã£o Admin/Staff atualizados sem alterar asserÃ§Ãµes |
| C backend | `push-notifications.test.ts`: transporte falso, limites, backoff, deduplicaÃ§Ã£o, validade, tickets/receipts e versÃ£o do vÃ­nculo |
| C HTTP/serviÃ§o | `push-installations-http.test.ts` e `push-installations-service.test.ts`: principal oficial, corpo estrito, respostas mÃ­nimas, segredo, revisÃ£o, rollback por revogaÃ§Ã£o final, DELETE/receipt exatos e erro SQL sanitizado |
| C PostgreSQL | `push-installations.integration.test.ts`: posse/token, troca de conta, revisÃ£o, cadastro simultÃ¢neo, sessÃ£o invÃ¡lida, DELETE antigo, ciclo Aâ†’Bâ†’A, FK composta e unlink idempotente |
| Schema | `push-migration.test.ts` e `schema.test.ts`: encadeamento, journal, catÃ¡logo sem duplicaÃ§Ãµes, Ã­ndices e FK |
| Bridge | Reexecutar as seis suÃ­tes histÃ³ricas, sem somar seus resultados aos totais de outras campanhas |

**Executado pelo Codex nesta consolidaÃ§Ã£o:** cÃ³pia/hash, inspeÃ§Ã£o de cÃ³digo e referÃªncias, leitura AST sem executar mÃ³dulos, conferÃªncia de imports relativos, instalaÃ§Ã£o explicitamente autorizada e verificaÃ§Ã£o estÃ¡tica da evidÃªncia. **NÃ£o executados:** testes, lint, typecheck, build, integraÃ§Ã£o PostgreSQL, migrations e homologaÃ§Ã£o fÃ­sica. NÃ£o hÃ¡ contagem de testes aprovados nesta versÃ£o. Resultados das seÃ§Ãµes anteriores pertencem Ã s versÃµes/autores histÃ³ricos.

### 10.9 Campanha formal unica

Campanha sintetica sem banco autorizada manualmente pelo responsavel apos confirmacao de Luna Medium. Resultados e desvios estao em secao 10.12. O runner PostgreSQL permanece preparado e nao foi executado.


O responsÃ¡vel deverÃ¡ confirmar Luna Medium e autorizar a execuÃ§Ã£o. Inspecionar novamente scripts, diretÃ³rio, branch e alteraÃ§Ãµes nÃ£o commitadas; nÃ£o carregar `.env` reais para testes simulados. Usar Node >=24.15.0. O trecho abaixo Ã© referÃªncia, nÃ£o foi executado:

```powershell
Set-Location -LiteralPath 'C:\DoJob\ProgramacaoMobile'
$testNames = @('NODE_ENV','DOTENV_CONFIG_PATH','DOTENV_CONFIG_OVERRIDE','DATABASE_URL',
  'DATABASE_DIRECT_URL','EVENTS_TEST_DATABASE_URL','PUSH_PROVIDER','STAFF_IDEMPOTENCY_TTL_SECONDS',
  'ADMIN_IDEMPOTENCY_TTL_SECONDS','PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS','EVALUATION_IDEMPOTENCY_TTL_SECONDS')
$testSaved = @{}
foreach ($name in $testNames) { $testSaved[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
try {
  $env:NODE_ENV='test'
  $env:DOTENV_CONFIG_PATH='NUL'
  $env:DOTENV_CONFIG_OVERRIDE='false'
  $env:PUSH_PROVIDER='none'
  $env:DATABASE_URL='postgresql://127.0.0.1:55439/arenago_unit_no_connection'
  $env:DATABASE_DIRECT_URL=$env:DATABASE_URL
  $env:EVENTS_TEST_DATABASE_URL=$env:DATABASE_URL
  foreach ($name in $testNames | Where-Object { $_ -like '*TTL_SECONDS' }) {
    [Environment]::SetEnvironmentVariable($name,'60','Process')
  }
  # Antes dos comandos: confirmar ausÃªncia de listener na porta sintÃ©tica 55439.
  # Cada comando abaixo deve ser lanÃ§ado no diretÃ³rio indicado e ter seu exit code registrado.
} finally {
  foreach ($name in $testNames) { [Environment]::SetEnvironmentVariable($name,$testSaved[$name],'Process') }
}
```

Executar os comandos **dentro do try**, antes de restaurar o ambiente, com parada/diagnÃ³stico quando houver falha:

| DiretÃ³rio | Comando |
|---|---|
| app | `node --test --test-reporter=tap tests/*.test.cjs` |
| backend | `node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/*.test.ts` |
| backend | `node_modules/.bin/tsc.cmd --project tsconfig.json --noEmit --incremental false` |
| backend | `npm.cmd run typecheck:test` |
| backend | `npm.cmd run lint` |
| backend | `npm.cmd run build` (somente local) |
| qa/regression | `npm.cmd test` |

A suÃ­te backend completa inclui `call-next`, `staff-call-publication`, `staff-entry-call`, `staff-http`, `staff-entry-http` e `mutation-session-http`. Registrar separadamente seus resultados extraÃ­dos do TAP, sem rodÃ¡-las de novo nem duplicar contagens sem hipÃ³tese tÃ©cnica. Registrar aprovados/falhos/ignorados/cancelados e exit code de cada comando. Nenhum comando de migration/seed faz parte da campanha.

PostgreSQL Ã© uma fase condicionada Ã  autorizaÃ§Ã£o explÃ­cita daquela campanha e ao banco dedicado autorizado, jÃ¡ provisionado pelo responsÃ¡vel com as onze migrations necessÃ¡rias. O runner preparado `backend/scripts/participante02-postgres-campaign.cjs` nÃ£o carrega dotenv, nÃ£o aplica migrations e nÃ£o acessa outro banco. Exige `NODE_ENV=test`, `P02_POSTGRES_CAMPAIGN=authorized-local`, trÃªs URLs explÃ­citas e idÃªnticas para `127.0.0.1:55432/arenago_events_test`, sem redirecionadores, e os valores esperados `P02_EXPECTED_SERVER_ADDRESS`/`P02_EXPECTED_SERVER_PORT`. Confere branch, identidade/role restrita, migrations e snapshots de contagem/digest dos registros histÃ³ricos, inclusive Admins/credenciais, antes de lanÃ§ar apenas as suÃ­tes focadas P02-A/P02-C. Fixtures removem somente seus prÃ³prios UUIDs, sem exigir banco vazio. Snapshots agregados sÃ£o emitidos sem linhas privadas; comparaÃ§Ã£o pÃ³s-campanha falha se houver mudanÃ§a histÃ³rica. Se a migration estiver ausente, a execuÃ§Ã£o para; o runner nÃ£o a aplica.

```powershell
# Somente apÃ³s autorizaÃ§Ã£o especÃ­fica e configuraÃ§Ã£o segura do ambiente dedicado pelo responsÃ¡vel:
Set-Location -LiteralPath 'C:\DoJob\ProgramacaoMobile\backend'
node scripts/participante02-postgres-campaign.cjs --execute-authorized-tests
```

### 10.10 EvidÃªncia cumulativa e parecer

`qa-evidence/PARTICIPANTE_02-changes.diff` substitui a evidÃªncia cumulativa anterior e nÃ£o inclui a si prÃ³prio. A baseline histÃ³rica `86d58af` permanece rastreÃ¡vel, mas a **base de aplicaÃ§Ã£o da evidÃªncia consolidada Ã© `64040e71988844b4564fe676f0b5df84e88440d2`**. O patch representa A+B+C e as adaptaÃ§Ãµes desta task sobre essa develop, sem reincorporar o delta Admin/Staff recebido. Inclui arquivos novos sem staging. NÃ£o Ã© um patch incremental para reaplicar sobre a working tree consolidada.

A conferÃªncia exportou a base identificada: `git apply --check` e aplicaÃ§Ã£o somente na cÃ³pia passaram; os 66 arquivos reconstruÃ­dos coincidiram com a Ã¡rvore consolidada apÃ³s normalizaÃ§Ã£o CRLFâ†’LF. A exportaÃ§Ã£o temporÃ¡ria foi removida, preservando a cÃ³pia externa original e o stash. Nenhum cÃ³digo da aplicaÃ§Ã£o foi executado nessa verificaÃ§Ã£o. O `git diff --check` dos arquivos de implementaÃ§Ã£o passou e exclui o prÃ³prio arquivo de evidÃªncia: linhas vazias de contexto de um patch Git vÃ¡lido possuem o prefixo de espaÃ§o exigido pelo formato. A evidÃªncia Ã© conferida separadamente com `git apply`.

Parecer atualizado em secao 10.12: **NO-GO para publicacao** ate resolver/verificar a regressao QA, executar a suite Backend que nao iniciou por falha do ambiente Node/tsx e decidir o tratamento das vulnerabilidades critica/alta. Sem homologacao PostgreSQL ou push fisico. O merge ainda depende de revisao e commit manual no VSCode.

### 10.11 InventÃ¡rio final da evidÃªncia

O inventÃ¡rio abaixo Ã© relativo Ã  develop `64040e7`; contÃ©m exclusivamente os arquivos pertencentes ao delta cumulativo da PARTICIPANTE-02. O arquivo de evidÃªncia Ã© listado Ã  parte e nÃ£o se inclui no patch.

| Arquivo | Delta |
|---|---|
| `app/.env.example` | M |
| `app/App.js` | M |
| `app/app.json` | M |
| `app/context/AuthContext.js` | M |
| `app/context/ParticipationContext.js` | M |
| `app/package-lock.json` | M |
| `app/package.json` | M |
| `app/screens/arena/RealArenaScreen.js` | M |
| `app/services/arenaQueueIntentStorage.js` | M |
| `app/services/arenaQueueService.js` | M |
| `app/services/expoNotificationsAdapter.js` | A |
| `app/services/pushInstallationService.js` | A |
| `app/services/pushInstallationStorage.js` | A |
| `app/services/pushNativeConfiguration.js` | A |
| `app/services/pushNotificationReceiver.js` | A |
| `app/services/pushPermissionExplanation.js` | A |
| `app/services/pushSessionBinding.js` | A |
| `app/services/queueAlertService.js` | M |
| `app/tests/adminNavigation.test.cjs` | M |
| `app/tests/authNavigation.test.cjs` | M |
| `app/tests/autoQueueSync.test.cjs` | M |
| `app/tests/helpers/participante02Harness.cjs` | A |
| `app/tests/participante02AuthPush.test.cjs` | A |
| `app/tests/participante02Catalogo.test.cjs` | A |
| `app/tests/participante02PushConsolidado.test.cjs` | A |
| `app/tests/participante02QueueConsolidada.test.cjs` | A |
| `app/tests/participationDetails.test.cjs` | M |
| `app/tests/staffNavigation.test.cjs` | M |
| `app/utils/arenaQueuePresentation.js` | M |
| `backend/.env.example` | M |
| `backend/drizzle/0011_push_installations.sql` | A |
| `backend/drizzle/meta/0010_snapshot.json` | A |
| `backend/drizzle/meta/_journal.json` | M |
| `backend/scripts/participante02-postgres-campaign.cjs` | A |
| `backend/scripts/prepare-staff-a4-homologation.cjs` | M |
| `backend/scripts/prepare-staff-homologation.cjs` | M |
| `backend/src/app.module.ts` | M |
| `backend/src/database/schema/access.schema.ts` | M |
| `backend/src/database/schema/index.ts` | M |
| `backend/src/database/schema/push-installations.schema.ts` | A |
| `backend/src/events/experiences.controller.ts` | M |
| `backend/src/events/experiences.service.ts` | M |
| `backend/src/events/experiences.types.ts` | M |
| `backend/src/push-notifications/expo-push.transport.ts` | A |
| `backend/src/push-notifications/push-call-eligibility.ts` | A |
| `backend/src/push-notifications/push-call-publisher.ts` | A |
| `backend/src/push-notifications/push-config.ts` | A |
| `backend/src/push-notifications/push-dispatcher.ts` | A |
| `backend/src/push-notifications/push-installations.controller.ts` | A |
| `backend/src/push-notifications/push-installations.dto.ts` | A |
| `backend/src/push-notifications/push-installations.service.ts` | A |
| `backend/src/push-notifications/push-notifications.module.ts` | A |
| `backend/src/push-notifications/push-receipts.ts` | A |
| `backend/src/push-notifications/push-types.ts` | A |
| `backend/src/staff-notifications/staff-call-publication.module.ts` | M |
| `backend/test/integration/admin-event-operations-db-guard.ts` | M |
| `backend/test/integration/experiences.integration.test.ts` | M |
| `backend/test/integration/push-installations.integration.test.ts` | A |
| `backend/test/unit/experiences-http.test.ts` | M |
| `backend/test/unit/experiences.test.ts` | M |
| `backend/test/unit/push-installations-http.test.ts` | A |
| `backend/test/unit/push-installations-service.test.ts` | A |
| `backend/test/unit/push-migration.test.ts` | A |
| `backend/test/unit/push-notifications.test.ts` | A |
| `backend/test/unit/schema.test.ts` | M |
| `docs/participante/PARTICIPANTE_02_IMPLEMENTACAO.md` | A |

Evidencia cumulativa: `qa-evidence/PARTICIPANTE_02-changes.diff` (nao se inclui). Total de arquivos do patch: 66.




### 10.12 Validacao local prioritaria - 04/12/2026

**Ambiente/preflight.** Branch `feature/heliom-participante-ux`; Node `v24.15.0`; npm `11.12.1`; dependencias locais presentes (App, Backend e QA); `expo-notifications@58.1.11` satisfaz `~58.1.8`. Variaveis PostgreSQL/redirecionador avaliadas ausentes no processo; porta sintetica `127.0.0.1:55439` sem listener. Comandos locais usaram `NODE_ENV=test`, dotenv em `NUL`, `PUSH_PROVIDER=none` e URLs sinteticas sem credenciais. Nenhuma conexao PostgreSQL foi tentada.

| Diretorio | Verificacao/comando | Resultado |
|---|---|---|
| App | `node --test --test-reporter=tap --test-name-pattern=P02- tests/*.test.cjs` | exit 0: 37 testes P02 + 77 wrappers vazios = 114 resultados TAP. Nao comprova regressao completa; ver 10.13. |
| App | testes P02 em AuthPush, Catalogo, PushConsolidado, QueueConsolidada e autoQueueSync | **86 aprovados, 0 falhos/ignorados; exit 0.** Inclui os 37 testes P02; nao somar. |
| Backend | `node_modules/.bin/tsc.cmd --project tsconfig.json --noEmit --incremental false` | **exit 0**, typecheck de producao. |
| Backend | `npm.cmd run typecheck:test` | **exit 0**, inclui testes. |
| Backend | `node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/*.test.ts` | **exit 1 antes dos testes**, repetido duas vezes: `os.userInfo()` falhou com `uv_os_get_passwd returned ENOMEM`. Zero testes contabilizados. |
| Backend | seis suites STAFF-PUSH-BRIDGE (parte da suite unitária) | **Nao executadas**, runner encerrou antes de carregar testes. |
| Backend | `npm.cmd run lint` | **exit 0.** |
| Backend | `npm.cmd run build` | **exit 0**, build local. |
| QA | `npm.cmd test` em `qa/regression` | **30 aprovados, 22 falhos, exit 1.** Falhas: `ReferenceError: process is not defined` ao renderizar `AuthProvider` em `app/context/AuthContext.js:24`, em cenarios de navegacao/sessao. Nenhum codigo foi alterado durante a validacao. |
| PostgreSQL focado | runner `participante02-postgres-campaign.cjs` | **Nao executado**: campanha autorizada foi sem banco. Sem conexao, migration ou fixture; testes reais de snapshot/conclusao, instalacoes e integracao HTTP nao validados. |
| App nativo | dispositivo, build nativo, envio/recebimento push | **Nao executados**, dependem de configuracao/credenciais e build fisico. |

**Auditoria npm do App.** `npm audit --json` (consulta autorizada, somente leitura) confirmou **8 achados**: 1 critico, 1 alto, 5 moderados e 1 baixo. O critico aponta `cross-spawn@7.0.6` (command injection no Windows), que tambem tem aviso de severidade alta para argument injection; o achado alto agregado aponta `ws@7.5.13`/`8.22.1` (negacao de servico por memoria). Outros pacotes: `@expo/fingerprint@0.21.9`, `expo@58.0.23`, `glob@13.0.6`, `minimatch@10.2.6`, `node-forge@1.4.3` e `terser@5.50.0`. Comparacao com `64040e7:app/package-lock.json` encontrou todos os pacotes afetados nas mesmas versoes da baseline: **preexistentes**, nao introduzidos por `expo-notifications@58.1.11`, que nao consta entre os alvos vulneraveis. Nenhum `audit fix` ou upgrade. Auditoria Backend foi tentada, mas nao concluiu no limite de tempo; sem resultado.

**Parecer: NO-GO para publicacao neste momento.** Bloqueios: 22 falhas QA no contrato de ambiente do AuthContext; testes unitarios/STAFF da bridge nao iniciaram por erro Node/tsx; achados App critico/alto sem tratamento/decisao. Testes App P02, typechecks, lint e build passaram. Nao foram modificados codigo de producao, dependencias, migrations ou configuracoes durante a campanha. PostgreSQL, regressao Backend, auditoria Backend e push fisico ficam pendentes.


### 10.13 Correcao final impeditiva - 04/12/2026

**Correcao.** AuthContext e pushNativeConfiguration verificam process/env antes de ler flags. As referencias process.env.EXPO_PUBLIC_PUSH_ENABLED e process.env.EXPO_PUBLIC_EXPO_PROJECT_ID continuam diretas para Expo/Metro (sem alias/desestruturacao). Ausencia de process/env/flag deixa push desligado; true permite carregar condicionalmente a configuracao, que exige plataforma e projeto validos antes do require de expo-notifications. QA nao foi modificado. Tres testes adicionais foram preparados em participante02AuthPush.test.cjs: VM sem process, flags ausente/false/true e configuracao nativa (plataforma/projeto, carregamento e cache). Nenhum teste foi executado.
O plugin local babel-preset-expo/build/plugins/inline-env-vars.js reconhece as propriedades diretas EXPO_PUBLIC_*: substitui por valores em producao e por expo/virtual/env no desenvolvimento. As guardas preservam esse contrato com o process/env fornecido pelo runtime Expo.

**Runner.** Node v24.15.0 e tsx 4.23.15. O modulo temporary-directory-Du7LpLp9.mjs chama os.userInfo().username no Windows (sem process.geteuid). CLI e node --import tsx importam esse mesmo modulo; mudar apenas o comando dentro do sandbox nao elimina a causa.
Sondagens sem carregar testes: os.userInfo() dentro do sandbox -> exit 1, ERR_SYSTEM_ERROR / uv_os_get_passwd; fora do sandbox -> exit 0. Fora do sandbox, node --import tsx -e "console.log('TSX_IMPORT_INITIALIZATION_OK')" -> exit 0. Foram impressos apenas marcadores, sem identidade pessoal. Isso identifica uma limitacao do contexto de execucao; ENOMEM nao comprova falta de RAM. Nenhuma configuracao de Windows, dependencia ou codigo Backend alterado.
Revalidar Backend fora desse sandbox (terminal do responsavel ou permissao ampliada), com node --import tsx --test. Preserva o loader TS/decorators e descoberta de tsconfig instalada; nao usar type stripping nativo do Node. Inicializacao aprovada nao significa testes aprovados.

**Retificacao dos 114/114.** A chamada anterior tinha --test-name-pattern=P02-. Dos 81 arquivos, quatro continham 37 testes P02 (AuthPush 2, Catalogo 12, PushConsolidado 13, QueueConsolidada 10). Os outros 77 emitiram wrappers vazios de arquivo com 1..0. Logo, 114 resultados TAP = 37 testes individuais + 77 arquivos sem testes selecionados. A afirmacao anterior de suite completa foi incorreta e fica retirada. A rodada explicita de cinco arquivos P02/autoQueueSync sem filtro confirmou 86 testes individuais, exit 0. Os tres novos testes estao apenas preparados.

**Comandos para revalidacao por Luna Medium.** Executar fora do sandbox na etapa autorizada. Backend completo inclui push, instalacoes, schema, experiencias, retirada e as seis suites STAFF-PUSH-BRIDGE; nao repetir separadamente. App completo sem filtro corrige a lacuna de contagem. QA confirma o contrato sem process. Typechecks/lint/build ja passaram antes e nao precisam ser repetidos por esta correcao JS. Registrar TAP, aprovados/falhos/ignorados/cancelados e exit codes. Nenhum comando abaixo foi executado nesta correcao.

```powershell
Set-Location -LiteralPath 'C:\DoJob\ProgramacaoMobile'
if ((git branch --show-current) -ne 'feature/heliom-participante-ux') { throw 'Branch incorreta' }
git status --short --branch
$p02Root = (Get-Location).Path
$p02Names = @('NODE_ENV','NODE_OPTIONS','DOTENV_CONFIG_PATH','DOTENV_CONFIG_OVERRIDE',
  'DATABASE_URL','DATABASE_DIRECT_URL','EVENTS_TEST_DATABASE_URL','PUSH_PROVIDER',
  'EXPO_PUBLIC_PUSH_ENABLED','EXPO_PUBLIC_EXPO_PROJECT_ID','TSX_TSCONFIG_PATH',
  'P02_POSTGRES_CAMPAIGN','P02_PREFLIGHT_CONFIRMED',
  'STAFF_IDEMPOTENCY_TTL_SECONDS','ADMIN_IDEMPOTENCY_TTL_SECONDS',
  'PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS','EVALUATION_IDEMPOTENCY_TTL_SECONDS',
  'PGHOST','PGHOSTADDR','PGPORT','PGDATABASE','PGUSER','PGPASSWORD','PGSERVICE','PGSERVICEFILE','PGOPTIONS')
$p02Saved = @{}
foreach ($name in $p02Names) { $p02Saved[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
$p02Logs = Join-Path $env:TEMP ('ArenaGo-P02-validation-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $p02Logs | Out-Null
try {
  foreach ($name in $p02Names) { [Environment]::SetEnvironmentVariable($name,$null,'Process') }
  $env:NODE_ENV='test'
  $env:DOTENV_CONFIG_PATH='NUL'
  $env:DOTENV_CONFIG_OVERRIDE='false'
  $env:PUSH_PROVIDER='none'
  $env:EXPO_PUBLIC_PUSH_ENABLED='false'
  $env:DATABASE_URL='postgresql://127.0.0.1:55439/arenago_unit_no_connection'
  $env:DATABASE_DIRECT_URL=$env:DATABASE_URL
  $env:EVENTS_TEST_DATABASE_URL=$env:DATABASE_URL
  foreach ($name in $p02Names | Where-Object { $_ -like '*TTL_SECONDS' }) {
    [Environment]::SetEnvironmentVariable($name,'60','Process')
  }
  $p02Listeners = @(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object LocalPort -eq 55439)
  if ($p02Listeners.Count) { throw 'Porta sintetica ocupada' }
  node -e "try { require('node:os').userInfo(); console.log('OS_USERINFO_OK'); } catch(e) { console.log('OS_USERINFO_FAILED',e.code); process.exitCode=1; }"
  if ($LASTEXITCODE -ne 0) { throw 'Executar fora do sandbox; nao iniciar tsx neste contexto' }

  Set-Location -LiteralPath (Join-Path $p02Root 'backend')
  node --import tsx --test --test-concurrency=1 --test-reporter=tap test/unit/*.test.ts 2>&1 |
    Tee-Object -FilePath (Join-Path $p02Logs 'backend.tap')
  $p02BackendCode=$LASTEXITCODE
  "Backend exit=$p02BackendCode" | Tee-Object -FilePath (Join-Path $p02Logs 'exit-codes.txt')

  Set-Location -LiteralPath (Join-Path $p02Root 'app')
  node --test --test-concurrency=1 --test-reporter=tap tests/*.test.cjs 2>&1 |
    Tee-Object -FilePath (Join-Path $p02Logs 'app.tap')
  $p02AppCode=$LASTEXITCODE
  "App exit=$p02AppCode" | Tee-Object -Append -FilePath (Join-Path $p02Logs 'exit-codes.txt')

  Set-Location -LiteralPath (Join-Path $p02Root 'qa/regression')
  npm.cmd test 2>&1 | Tee-Object -FilePath (Join-Path $p02Logs 'qa.tap')
  $p02QaCode=$LASTEXITCODE
  "QA exit=$p02QaCode" | Tee-Object -Append -FilePath (Join-Path $p02Logs 'exit-codes.txt')
  "Logs: $p02Logs"
} finally {
  foreach ($name in $p02Names) { [Environment]::SetEnvironmentVariable($name,$p02Saved[$name],'Process') }
  Set-Location -LiteralPath $p02Root
}
```

**Evidencia.** Patch cumulativo sobre 64040e71988844b4564fe676f0b5df84e88440d2, exclui a si proprio; mesmo inventario de 66 arquivos. Nesta correcao houve apenas inspecao estatica, sondagens de inicializacao sem testes e verificacao da evidencia. Nenhum teste, lint, typecheck, build, PostgreSQL ou migration executado. Merge aberto, stash e demais alteracoes preservados. NO-GO anterior permanece ate revalidar. Vulnerabilidades preexistentes sem alteracao.
### 10.14 Revalidacao final autorizada - 04/12/2026

QA/regression: 52/52 aprovados, exit 0. App sem filtro: 1493 testes individuais, 1493 aprovados, zero falhas/ignorados/cancelados, exit 0. Backend unitario via node --import tsx: 1521 resultados TAP contando subtestes aninhados, 1493 aprovados e 28 falhos, exit 1. As seis suites STAFF-PUSH-BRIDGE executaram dentro da suite. Typechecks, lint e build nao repetidos. PostgreSQL nao acessado.

A verificacao de arquivos contra HEAD foi inconclusiva: o commit de merge aberto ja possui alteracoes da consolidacao. Os resultados anteriores de typecheck/lint/build permanecem registrados, mas nao foram repetidos.

Parecer: **NO-GO** devido aos 28 testes Backend falhos. QA e App passaram. Nenhuma expectativa foi alterada.


### 10.15 Triagem estatica e correcao das falhas Backend - 04/12/2026

**Limite da evidencia.** A campanha de 10.14 nao gravou o TAP integral em arquivo: enviou stdout ao terminal da ferramenta, cujo retorno foi truncado por limite de tokens. Foram consultados os arquivos TAP locais e o registro da sessao; os trechos preservados confirmam o resumo 1493 aprovados/28 falhos, mas nao permitem recuperar todos os nomes/stacks das 28 falhas. Nao se executaram testes para reconstruir essa lista. A associacao abaixo e uma deducao estatica dos caminhos das fixtures, com contagem exatamente compativel com as 28 falhas; confirmar pelos TAPs completos da proxima campanha.

**Causa comprovada por leitura/hashes.** O SQL historico 0010_admin_totp_enrollment.sql tem 17 terminadores CRLF no checkout Windows. SHA256 bruto local: 03c358110a3233ef2006aa0faa27b47916ae2c7b646ce9bc3fc800a0e3b61afd. Seu conteudo com CRLF convertido para LF tem SHA256 3f542cdd876994d500b8f8d99fdbf1f915286d855ff9311c66e47c12f1b1242f, identico ao blob Git da baseline 64040e7 e ao hash aprovado nas tres guardas. Nenhuma outra alteracao de conteudo foi necessaria. As guardas rejeitavam o checkout antes das consultas simuladas.
A exigencia do hash LF bruto ja consta nos tres arquivos em 64040e7: problema preexistente de portabilidade Windows. A extensao P02 para 0011 repetia a mesma fragilidade e foi corrigida junto. Nao e falta de recursos do runner, defeito de regra de negocio push, nem necessidade de afrouxar fixtures.

| Causa raiz / classificacao | Falhas associadas por analise estatica | Correcao aplicada | Revalidacao |
|---|---|---|---|
| Hash LF fixo aplicado a arquivo CRLF; portabilidade preexistente, propagada ao sufixo P02 | 26 cenarios em admin-event-operations-db-guard.test.ts: baseline (5), identidade/tabelas/historico/ocupacao (12), liberacao/sanitizacao (5), scheduler desativado (2), erros agregados (2). Todos dependem do checkout aprovado antes do cenario simulado. | Hash canonico LF exclusivamente para aprovacao local dos sufixos 0010/0011; tags, indices, timestamps, sequencia e hashes aprovados continuam obrigatorios. | admin-event-operations-db-guard.test.ts |
| Mesma causa nas duas fixtures Staff; incompatibilidade do checkout, nao das expectativas | 1 cenario de verificacao de destino/migrations em staff-homolog-fixture.test.ts e 1 em staff-a4-homolog-fixture.test.ts | Mesma aprovacao canonica dos sufixos. O prefixo fisico 0001-0009 continua comparado por hash bruto, sem aceitar sufixos fisicos extras. | staff-homolog-fixture.test.ts e staff-a4-homolog-fixture.test.ts |
| Instalacoes/schema/STAFF-PUSH-BRIDGE | Nenhum defeito adicional fundamentado na inspecao; nao ha TAP integral para atribuir individualmente aprovacao/falha desses grupos. | Servicos push, autenticacao, transacoes Staff, schema, migrations e App sem alteracao nesta rodada. Revalidacao explicita preparada. | push-*.test.ts, schema.test.ts e seis suites bridge |

**Implementacao limitada.** Alterados admin-event-operations-db-guard.ts, prepare-staff-homologation.cjs e prepare-staff-a4-homologation.cjs. A normalizacao remove apenas CR em CRLF para a aprovacao dos sufixos de checkout. O retorno das funcoes continua contendo hashes brutos do prefixo e a verificacao de drizzle.__drizzle_migrations continua exata. Conteudo SQL alterado, journal irregular e migrations fisicas extras continuam recusados. Nenhuma migration historica foi regravada. Parametro opcional de pasta permite exercitar copias temporarias isoladas nos testes; os chamadores de campanha conservam a pasta padrao e nao aceitam configuracao por ambiente/CLI.

**Cobertura preparada, nao executada.** Cinco cenarios adicionados ao push-migration.test.ts exercitam as tres guardas em copias temporarias: LF, CRLF, adulteracao de 0010, adulteracao de 0011 e journal com timestamp repetido. Os casos LF/CRLF comparam tambem o prefixo devolvido com os hashes brutos lidos pelo Drizzle. Todas as assercoes anteriores foram preservadas. A fixture temporaria contem apenas texto de migrations e nunca abre banco.

**Revalidacao por Luna Medium.** Usar ambiente sintetico, verificacao de branch/porta e restauracao de variaveis da secao 10.13, fora do sandbox. Nao executar o runner PostgreSQL. Gravar o TAP integral para evitar a perda de evidencia ocorrida em 10.14. Os dois comandos abaixo sao etapas distintas: focada para diagnostico; completa para regressao apos a correcao. Parar e apresentar o TAP se a focada falhar.

~~~powershell
# Dentro do try/ambiente de 10.13; cwd backend.
$p02FocusedLog = Join-Path $env:TEMP ('P02-backend-focused-' + [guid]::NewGuid().ToString('N') + '.tap')
node --import tsx --test --test-concurrency=1 --test-reporter=tap test/unit/admin-event-operations-db-guard.test.ts test/unit/staff-homolog-fixture.test.ts test/unit/staff-a4-homolog-fixture.test.ts test/unit/push-migration.test.ts test/unit/push-installations-service.test.ts test/unit/push-installations-http.test.ts test/unit/push-notifications.test.ts test/unit/schema.test.ts test/unit/experiences.test.ts test/unit/experiences-http.test.ts test/unit/queue-withdrawal.test.ts test/unit/call-next.test.ts test/unit/staff-call-publication.test.ts test/unit/staff-entry-call.test.ts test/unit/staff-http.test.ts test/unit/staff-entry-http.test.ts test/unit/mutation-session-http.test.ts 2>&1 | Tee-Object -FilePath $p02FocusedLog
$p02FocusedExit = $LASTEXITCODE
"Focused exit=$p02FocusedExit; TAP=$p02FocusedLog"
if ($p02FocusedExit -ne 0) { throw 'Focada falhou: consultar TAP antes de prosseguir' }

$p02FullLog = Join-Path $env:TEMP ('P02-backend-full-' + [guid]::NewGuid().ToString('N') + '.tap')
node --import tsx --test --test-concurrency=1 --test-reporter=tap test/unit/*.test.ts 2>&1 | Tee-Object -FilePath $p02FullLog
$p02FullExit = $LASTEXITCODE
"Full exit=$p02FullExit; TAP=$p02FullLog"

# Arquivos de teste/guarda mudaram: preparar novamente qualidade somente desses deltas.
npm.cmd run typecheck:test
"Typecheck test exit=$LASTEXITCODE"
node_modules/.bin/eslint.cmd test/integration/admin-event-operations-db-guard.ts test/unit/push-migration.test.ts
"Focused lint exit=$LASTEXITCODE"
~~~

**Estado.** Sem novos resultados automatizados nesta rodada. Somente inspecao estatica, calculo de hashes, analise de sintaxe e verificacao do patch. App 1493/1493 e QA 52/52 permanecem resultados da campanha anterior, com fontes App/QA preservados nesta rodada. NO-GO mantido ate validar Backend; nao declarar as 28 falhas resolvidas sem execucao. Merge aberto e stash preservados. Patch cumulativo sobre 64040e7 regenerado sem delta Admin/Staff alheio, incluindo estas correcoes de guardas utilizadas pela P02.
### 10.16 Campanha final de revalidacao - 04/12/2026

Execucao local fora do sandbox, Node v24.15.0, NODE_ENV=test, dotenv NUL, PUSH_PROVIDER=none e DATABASE_URL/DATABASE_DIRECT_URL/EVENTS_TEST_DATABASE_URL iguais a URL sintetica 127.0.0.1:55439/arenago_unit_no_connection. Porta sem listener; nenhuma conexao PostgreSQL tentada.

| Campanha | Resultado | Exit |
|---|---|---:|
| Quatro suites focadas (admin-event-operations-db-guard, staff-homolog-fixture, staff-a4-homolog-fixture, push-migration) | 48/48, 0 falhas, ignorados ou cancelados | 0 |
| Backend unitario completo, node --import tsx | 1526/1526, 0 falhas, ignorados ou cancelados; contempla PUSH-BRIDGE | 0 |
| Typecheck producao | aprovado | 0 |
| Typecheck de testes | aprovado | 0 |
| ESLint | aprovado | 0 |
| Build Backend local | aprovado | 0 |

TAP integral focado: P02-focused-6960c04c07dd4c38bc7fad5881299e09.tap no diretorio %TEMP%. TAP integral Backend: P02-backend-full-68719d8ebcd344b0bfab5d97473d79e5.tap em %TEMP%. Nao repetir App/QA: permanecem os resultados reportados 1493/1493 e 52/52, com seus componentes inalterados nesta rodada.

A correcao das guardas LF/CRLF foi validada pelas suites focadas e pela suite completa. Nenhum teste PostgreSQL, migration ou push fisico foi executado. Typechecks, lint e build tambem passaram apos as alteracoes de guardas/testes.

Parecer: **GO para publicacao da PARTICIPANTE-02**, condicionado apenas a revisao e ao commit manual do merge pelo responsavel no VSCode. O stash permanece intacto; nenhum staging, commit, merge ou push foi feito pelo Codex.


### 10.17 Ajuste pontual: contagem pessoal na Arena

Na branch develop, HEAD 8f9d7cc63f4ca004e672c36a6b1f5a7a4f779fcd, o catalogo acrescenta personalCompletedCount: sessoes completed da pessoa autenticada, vinculadas a queue_entries e participations do mesmo evento e experiencia, incluindo participacoes anteriores do mesmo titular. A contagem e agregada antes do join de estacoes, no mesmo snapshot REPEATABLE READ READ ONLY. O controle de titularidade ativa segue anterior a consulta. completedCount e os campos de estacao permanecem inalterados no contrato.

O card preserva a espera e apresenta "Voce jogou 0 vezes", "Voce jogou 1 vez" ou "Voce jogou N vezes" quando o campo foi recebido; servidor anterior sem campo nao gera zero ficticio. A lista de estacoes e seus valores deixam de aparecer nos cards. A estacao na chamada corrente permanece visivel.

Preparados: testes unitarios de consulta e validacao numerica, HTTP, parser e visualizacao, e ampliacao da integracao PostgreSQL com repeticao, outro titular, outro evento e outros estados. Nada executado nesta implementacao; resultados anteriores das secoes 10.14/10.16 nao validam esta alteracao. Recomenda-se Luna Medium para executar app/tests/participante02Catalogo.test.cjs e backend/test/unit/experiences.test.ts e experiences-http.test.ts, typechecks, lint e build no ambiente sintetico da secao 10.13. Integracao PostgreSQL exige autorizacao especifica e preflight da secao 10.9. Nenhuma migration, schema, dependencia ou infraestrutura alterada. Parecer do ajuste: aguardando validacao.

### 10.18 Validacao focada e ajuste de assercao

Campanha anterior autorizada, ambiente sintetico: App focado 82/82, zero falhas, exit 0; Backend focado 22/23, uma falha, exit 1. A assercao proibia identificadores em toda a consulta, incluindo a nova contagem pessoal. O teste agora verifica separadamente a agregacao global e os relacionamentos, filtros, agrupamento e zero da contagem pessoal; o teste HTTP verifica que identificadores injetados nao sao expostos. A campanha usou mocks e nao comprova comportamento do PostgreSQL real. Typechecks, lint e build nao foram concluidos: invocacao PowerShell interrompida. Logs TAP em %TEMP%/P02-final-validation-2887d303133846969011bbf4c5fea955.

Nenhum teste executado apos este ajuste. Revalidacao por Luna Medium: ambiente e guardas da secao 10.13 na branch develop, fora do sandbox; executar node --import tsx --test --test-concurrency=1 test/unit/experiences.test.ts test/unit/experiences-http.test.ts no backend; depois typechecks de producao e testes, lint e build local. App 82/82 nao necessita repeticao sem mudanca no App. Integracao PostgreSQL exige autorizacao separada. Parecer NO-GO ate revalidacao.

### 10.19 Icones do catalogo e evidencias

A campanha anterior aprovou 23/23 testes Backend, typechecks, lint e build, exit 0; TAP em %TEMP%/P02-last-f41cfdef139a4f018c5b985824e45a33.tap. App anterior 82/82. Resultados anteriores nao validam a alteracao de icones.

Icone vem de experience_templates por LEFT JOIN ao template da experiencia, inclusive modelos arquivados; ausencia preserva experiencia. Admin e Arena compartilham mapeamento e componente; valores desconhecidos usam gamepad. Atendimento atual encontra o icone pela experiencia, nunca pela estacao. Testes preparados; nao executados. Revalidar suites experiences e experiences-http, participante02Catalogo, typechecks, lint e build com Luna Medium.

### 10.20 Tipagem do icone no deploy

O deploy de 85ceca6 reportou erros TypeScript: ExperienceState nao declarava iconKey, embora service e controller o utilizassem. Adicionado iconKey: string | null e corrigida a fixture tipada HTTP; personalCompletedCount preservado. Nenhum teste ou typecheck executado nesta correcao. Revalidar com Luna Medium: typecheck de producao e de testes, lint, build e suites experiences.test.ts e experiences-http.test.ts no ambiente sintetico da secao 10.13.

### 10.21 Correcao completa de iconKey e harnesses

A ultima campanha terminou: build exit 1 (6 erros), typechecks producao/testes exit 2; Backend 21/23, exit 1, TAP %TEMP%/P02-deploy-5352e0c9dac14b1f88f1a7d4d4a0e414.tap; App 28 aprovados e 6 falhos (inclui wrapper de arquivo Admin que abortou), exit 1, TAP %TEMP%/P02-app-icons-9849a46847ba4e4caa44634913629d4f.tap. Retifica a resposta anterior que nao capturou o encerramento Backend. Os 23/23 anteriores sao anteriores aos icones.

ExperienceRow agora declara iconKey: string | null, resolvendo a origem unknown de TS2322 e a incompatibilidade que impedia estreitamento de experience (TS2345/TS18048). SQL declara t via LEFT JOIN experience_templates por experience_template_id; nao exclui experiencia sem template. ExperienceState ja contem o campo. Contadores e filtros preservados. Nenhum any, cast ou operador non-null acrescentado.

TAP App: import novo do mapeamento violava resolver estrito de Admin; Arena carregava JSX do componente por require nativo. Loader comum agora transpila os dois modulos pelo Babel ja instalado. CatalogIcon real e mapeamento real executam no harness; somente primitivas nativas e LineIcon recebem os stubs existentes. Preparados casos de simbolo cadastrado no Admin, card e atendimento, fallback ausente/desconhecido/chave herdada, HTTP com null e backend com LEFT JOIN/template ausente; expectativa antiga de experiencia sem iconKey corrigida.

Nenhum teste, typecheck, lint ou build executado nesta correcao. Revalidacao Luna Medium: guardas sinteticas da secao 10.13, branch develop, fora do sandbox; no backend npm run build, tsc --project tsconfig.json --noEmit, npm run typecheck:test, npm run lint e node --import tsx --test --test-concurrency=1 test/unit/experiences.test.ts test/unit/experiences-http.test.ts; no app node --test --test-concurrency=1 tests/adminExperienceCatalog.test.cjs tests/participante02Catalogo.test.cjs tests/autoQueueSync.test.cjs tests/participante02QueueConsolidada.test.cjs tests/arenaQueue.test.cjs tests/activeArena.test.cjs. Salvar TAP integral fora do repositorio. NO-GO ate esta validacao; nenhum resultado novo presumido.

### 10.22 Revalidacao final apos correcao de iconKey

Campanha Luna Medium autorizada, ambiente sintetico documentado, sem PostgreSQL/migrations. Build Render (npm run build) exit 0; typecheck producao exit 0; typecheck testes exit 0; lint Backend exit 0. Eliminados os seis erros anteriores TS2322, TS2345 e TS18048: build e ambos typechecks passaram. Suites experiences.test.ts + experiences-http.test.ts: 25/25, exit 0. App focado Admin/catalogo/icones/Arena/sincronizacao/filas: 107/107, exit 0; as falhas do TAP anterior foram aprovadas. TAP Backend integral em %TEMP%/P02-backend-a2eed54931f54e0198e14a72e009dc37.tap; TAP App integral em %TEMP%/P02-app-32730bfbbdd5481e8c679f8aee92231e.tap. App foi repetido por incluir cobertura nova do CatalogIcon/harness.

Patch cumulativo regenerado sobre baseline 64040e7, sem staging ou outras operacoes de historico. Parecer GO para os itens validados localmente; PostgreSQL e migrations nao foram acessados.
