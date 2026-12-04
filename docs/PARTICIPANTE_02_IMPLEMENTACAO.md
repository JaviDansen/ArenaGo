# ArenaGO — PARTICIPANTE-02 — Relatório de implementação

**Responsável:** Heliom (Frontend e Backend) · **Coordenação:** responsável principal do ArenaGO
**Branch:** `feature/heliom-participante-ux` · **Agent:** Claude Code (Claude Opus 5.5)
**Relatório único da task** e patch cumulativo único em `qa-evidence/PARTICIPANTE_02-changes.diff`.

## 1. Rodada 1 — Bloco A + correção do aviso obsoleto (03/12/2026)

**Estado:** planejamento registrado antes de alterar código (§1–§4); implementação concluída (§5–§6); **validação automatizada interna executada em 03/12 com autorização do Heliom** (§7.2). Integração PostgreSQL e homologação física pendentes. Blocos B e C **não iniciados**, por decisão do responsável.

### 1.1 Autorização e limites desta rodada

Parecer do responsável após auditoria independente pelo GitHub (03/12): **GO condicionado para o Bloco A**, após atualização da base e conferência do diagnóstico. Também inclui a correção do aviso obsoleto e seu teste comportamental. Nesta rodada não há:
- início dos Blocos B e C;
- migration (o número `0010` fica reservado provisoriamente para o push, condicionado à coordenação de schema, journal e snapshots);
- acesso a banco, instalação de dependências ou alteração dos serviços críticos da STAFF-PUSH-BRIDGE;
- novas campanhas de teste sem autorização: os testes são preparados, mas não executados.

Staging, commit e push ficam com o Heliom, pelo VSCode.

### 1.2 Baseline efetiva e procedimento Git

| Item | Valor |
|---|---|
| Baseline desta rodada | **`86d58afa7343de9c43187f8bc1f2f2588f6a323f`** (`origin/develop` em 03/12) |
| Branch remota do Heliom antes do push | `af76cd3b9737d3334ba49892774f1d76c9f9ff69`, 5 commits atrás da baseline e sem commits exclusivos |
| Procedimento executado | `git fetch origin`; as duas alterações locais antigas e sem commit (`docs/PARTICIPANTE_02A_…` e `docs/PARTICIPANTE_05A_…`, seções de validação de 27/11 já superadas) foram preservadas em `git stash` nomeado (`heliom-local-docs-02A-05A-validacao-27-11`) e em patch fora do repositório; depois, `git merge --ff-only origin/develop` (`aa5110a` → `86d58af`). Sem merge com commit, rebase, reset ou force push. |
| Estado após o procedimento | Working tree limpo, `HEAD = 86d58af`, 5 à frente do upstream remoto (até o push do Heliom) |
| Lockfiles | `app/`, `backend/` e `qa/regression/` idênticos entre `af76cd3` e `86d58af` |

O delta `af76cd3..86d58af` (frente Admin: ADMIN-09/10/10.1) **não altera** nenhum arquivo do Bloco A: `experiences.*`, `arenaQueueService.js`, `RealArenaScreen.js`, `arenaQueuePresentation.js` e os testes do catálogo e da Arena. Em `app/tests/helpers/questionnaireHarness.cjs`, acrescenta apenas um stub de `AppState` usado pelo Admin.

### 1.3 Conferência do diagnóstico e da campanha do §9

O diagnóstico técnico da seção 13.4 está transcrito integralmente no **Anexo A** e foi entregue em arquivo ao responsável. A campanha do Anexo A §9 foi executada em **`af76cd3`** (não em `86d58af`), numa cópia exportada com `git archive`, com os `node_modules` do clone (mesmos lockfiles). Ambiente: Node `v22.23.5` (o backend declara `>=24.15.0`). Resultados:

| Verificação | Comando | Exit | Resultado |
|---|---|---:|---|
| App | `node --test --test-reporter=tap tests/*.test.cjs` | 0 | 1365/1365 |
| Backend unitário | `tsx --test --test-reporter=tap test/unit/*.test.ts` (ambiente sintético da bridge, sem banco) | 0 | 1401/1401 |
| QA | `npm test` em `qa/regression` | 0 | 52/52 |
| Typecheck de produção, lint, build | `tsc -p tsconfig.json --noEmit --incremental false`; `npm run lint`; `npm run build` | 0 | OK |
| Typecheck de testes | `npm run typecheck:test` | 2 | TS2883 atribuído ao link simbólico de `node_modules`; `tsc -p tsconfig.test.json --preserveSymlinks` → exit 0 |
| Bridge (6 suítes) | `call-next`, `staff-call-publication`, `staff-entry-call`, `staff-http`, `staff-entry-http`, `mutation-session-http` | 0 | 148/148 |

Esses números são **linha de base em `af76cd3`**. Como o delta até `86d58af` não toca os arquivos do Bloco A, a tendência é que a linha de base se mantenha, mas **não há nova execução em `86d58af`**. A validação desta rodada depende de autorização (§7).

### 1.4 Reverificação dos contratos do Bloco A em `86d58af`

- `GET /events/:eventId/experiences` (`experiences.controller.ts`) mapeia explicitamente `eventId`, `observedAt`, `acceptingNewQueueEntries` e, por experiência, `id`, `name`, `acceptingNewQueueEntries`, `waitingCount` e `stations[{id,label,available}]`. Um campo não mapeado não chega ao App.
- `ExperiencesService.getEventExperiences`: titularidade (`participations.status = 'active'`), relógio, disponibilidade e consulta única do catálogo no mesmo snapshot `REPEATABLE READ READ ONLY`; CTE `waiting_counts`; `access_denied` → 404 genérico.
- `service_sessions` tem `experience_id` e `station_id` `NOT NULL`, FK composta `(station_id, experience_id) → stations(id, experience_id)`, status `pending|completed|absent|canceled`, unicidade por `queue_entry_id` e índice `ix_service_sessions_experience_status_called`.
- `app/services/arenaQueueService.js`: `parseArenaExperiences` descarta `stations` e `observedAt`; `parseArenaQueue` valida `serviceSession.station.id`, mas não o devolve.
- `app/screens/arena/RealArenaScreen.js`: `syncSilent` não limpa `notice`, e o aviso é exibido quando não há entrada corrente (G1, confirmado pela auditoria do responsável).

## 2. Plano aprovado para o Bloco A

1. **Backend:** CTE `completed_by_station` na consulta existente (sessões `completed` das experiências do evento, agrupadas por `station_id`, antes do join); `completedCount` por estação; total da experiência = soma das estações (exato pela FK composta e pelo `station_id NOT NULL`). Mesma validação de inteiro seguro de `waitingCount`. Sem rota, tabela, índice ou migration novos; sem consulta adicional.
2. **HTTP:** `completedCount` mapeado explicitamente para a experiência e para cada estação.
3. **Parser (App):** preserva `observedAt`, `stations[]` (`id`, `label`, `available`, `completedCount`) e `completedCount` da experiência; IDs de estação únicos no catálogo. Campo ausente → `null` (métrica oculta, nunca zero); campo inválido → erro. Soma das estações divergente do total → métricas daquela experiência ocultas. `parseArenaQueue` passa a devolver `stationId`.
4. **UI:** no card de cada experiência, ao lado de "N pessoas aguardando", a métrica "N atendimentos concluídos" (somente com dado real) e a lista compacta de estações ("Estação A · Disponível · 5 concluídos"). Indisponível em tom secundário; `available` nunca vira "livre" ou "ocupada". Com uma entrada corrente (card compacto), a lista vira um resumo de uma linha. Sem botão por estação. Paleta, ícones e hierarquia aprovados preservados; elementos novos como funções de apresentação sem hooks, sem alterar a ordem dos `useState`.
5. **G1:** `setNotice(null)` no ramo de sucesso de `syncSilent`, como em `refresh`, com teste comportamental.

## 3. Pontos registrados para o Bloco B (não implementados)

- **Ponto complementar do responsável:** quando o ingresso termina `unconfirmed`, `arenaQueueService` devolve `after ?? before`, e a `RealArenaScreen` aplica `result.state` e marca `syncStale = false`. É preciso distinguir o estado oficialmente relido do fallback anterior.
- Retirada voluntária da fila interna (C-15) pelo endpoint existente, sem reconstruir o backend.

## 4. Pendências fora desta rodada

Bloco C completo (push e alertas unificados), decisões D-05 a D-13 do Anexo A, integração PostgreSQL autorizada do agregado, homologação física.

## 5. Implementação da rodada 1

### 5.1 Backend — `GET /events/:eventId/experiences` (aditivo)

- `experiences.types.ts`: `completedCount: number` em `ExperienceState` e em `ExperienceStationState`, com a semântica documentada (sessões `completed`; não são pessoas nem conquistas do titular).
- `experiences.service.ts`: nova CTE `completed_by_station` na **mesma** consulta do catálogo (`service_sessions` com `status = 'completed'` das experiências do evento, `GROUP BY ss.station_id`) e `LEFT JOIN` por estação. Coluna `stationCompletedCount` (`NULL` quando a experiência não tem estação; `'0'` para estação sem conclusões). Total da experiência = soma das estações. A validação de inteiro seguro (`safeCount`) é a mesma de `waitingCount` e cobre também a soma; valor inválido aborta a transação, como antes. Titularidade, 404 genérico, snapshot `REPEATABLE READ READ ONLY`, ordem, `waitingCount` e `acceptingNewQueueEntries` inalterados. Sem consulta adicional, rota, tabela, índice ou migration.
- `experiences.controller.ts`: mapeamento explícito de `completedCount` na experiência e em cada estação; nenhum outro campo novo é exposto.

### 5.2 App — parser, apresentação e Minha Arena

- `services/arenaQueueService.js`:
  - `parseArenaExperiences` preserva `observedAt` (ISO válido; ausente → `null`), `stations[]` (`id` UUID único em todo o catálogo, `label` não vazio, `available` booleano, `completedCount`) e `completedCount` da experiência. Contagem ausente → `null`, nunca zero; contagem presente e inválida → erro, como os demais campos.
  - Totais só são exibidos quando coerentes (experiência = soma das estações, todas com contagem). Caso contrário, as métricas daquela experiência ficam ocultas e as demais não são afetadas.
  - `parseArenaQueue` devolve também `stationId` da chamada própria.
- `utils/arenaQueuePresentation.js`: `formatCompletedCount` ("8 atendimentos concluídos"), `formatStationAvailability` ("Disponível"/"Indisponível"), `formatStationLine` ("Estação A · Disponível · 5 concluídos") e `formatStationSummary` ("2 estações · 1 disponível").
- `screens/arena/RealArenaScreen.js`:
  - Abaixo de "N pessoas aguardando", a linha "N atendimentos concluídos" (ícone `check` existente), somente com dado real.
  - Novo `ArenaExperienceStations`, função de apresentação **sem hooks** no mesmo arquivo. O harness de testes só transpila o arquivo da tela, por isso nada de módulo JSX separado. Ele lista as estações com o marcador já existente (`statusDot`, verde = disponível, cinza = indisponível) e, com uma entrada corrente (card compacto), mostra só o resumo de uma linha. O texto da estação indisponível mantém o cinza secundário de leitura: a pré-visualização mostrou que `text.disabled` ficava ilegível no fundo escuro, o mesmo problema de "texto auxiliar apagado" tratado na VISUAL-01.
  - Sem botão por estação: o ingresso segue único por experiência. Sem "livre"/"ocupada"; nenhum dado de terceiros.
  - Ordem e quantidade dos `useState` inalteradas.
- **G1:** `setNotice(null)` no ramo de sucesso de `syncSilent`, como `refresh` já faz. O aviso de ingresso não reaparece quando a fila some por conclusão, ausência ou remoção.

### 5.3 Decisões aplicadas nesta rodada

D-02 (sessões `completed`; rótulo "atendimentos concluídos") e D-03 (ausente → oculto; incoerente → oculto) conforme as direções aprovadas. **`observedAt` é preservado no parser, mas não exibido** (D-04 continua em aberto; não foi criado texto novo de atualização). Identidade visual preservada: mesmas cores, ícones e tipografia, sem novos cards nem redesenho.

## 6. Arquivos alterados (base `86d58af`)

| Arquivo | Tipo |
|---|---|
| `backend/src/events/experiences.types.ts` | alterado |
| `backend/src/events/experiences.service.ts` | alterado |
| `backend/src/events/experiences.controller.ts` | alterado |
| `backend/test/unit/experiences.test.ts` | alterado (fixture com contagem por estação; parâmetros da SQL; 5 testes novos `P02-A`) |
| `backend/test/unit/experiences-http.test.ts` | alterado (fixture com `completedCount`; 1 teste novo `P02-A`) |
| `backend/test/integration/experiences.integration.test.ts` | alterado (chaves e contagens do cenário existente; 1 teste novo `P02-A`, **não executado**) |
| `app/services/arenaQueueService.js` | alterado |
| `app/utils/arenaQueuePresentation.js` | alterado |
| `app/screens/arena/RealArenaScreen.js` | alterado |
| `app/tests/participante02Catalogo.test.cjs` | novo (parser, textos, renderização e G1 comportamental) |
| `docs/PARTICIPANTE_02_IMPLEMENTACAO.md` | novo (este relatório) |
| `qa-evidence/PARTICIPANTE_02-changes.diff` | novo (patch cumulativo; não se inclui) |

Nenhuma alteração em migrations, schema, journal, `app.json`, manifestos ou lockfiles, autenticação, HTTP compartilhado, serviços Staff/Admin ou arquivos críticos da bridge. Os testes `participante02aFilaVisual` (inclusive o 02A-12, "sem contadores fictícios") não foram alterados: sem contagem do servidor, nenhuma métrica é exibida.

## 7. Validação

### 7.1 Inspeção estática

| Verificação | Resultado |
|---|---|
| Parse sintático (`@babel/parser`; `typescript` + `decorators-legacy` nos `.ts`, `jsx` nos `.js`) dos 10 arquivos de código e teste alterados | 10/10 OK |
| `git diff --check` | sem erros |
| Patch: `git apply --check -R` na working tree; `git apply` numa cópia limpa de `86d58af` (`git archive`), com comparação byte a byte | OK nos dois sentidos; arquivos idênticos |

### 7.2 Campanha interna — 03/12/2026 (autorizada pelo Heliom; executada pelo Agent, não por Luna Medium)

**Ambiente:** macOS 12, Node `v22.23.5`/npm `10.9.9` (o backend declara `>=24.15.0`). Cópia limpa de `86d58af` (`git archive`) + este patch, idêntica arquivo a arquivo à working tree; `node_modules` do clone por link simbólico (lockfiles inalterados; nada instalado). Backend com ambiente sintético sem banco: `NODE_ENV=test`, `DOTENV_CONFIG_PATH=/dev/null`, `DOTENV_CONFIG_OVERRIDE=false`, `DATABASE_URL`, `DATABASE_DIRECT_URL` e `EVENTS_TEST_DATABASE_URL` = `postgresql://127.0.0.1:55439/arenago_unit_no_connection` (sem listener), quatro `*_IDEMPOTENCY_TTL_SECONDS=60`. Nenhuma conexão PostgreSQL, migration, seed ou rede externa.

| Suíte / verificação | Comando | Exit | Resultado |
|---|---|---:|---|
| Catálogo (unitário) | `tsx --test --test-reporter=tap test/unit/experiences.test.ts` | 0 | **11/11** (6 existentes + 5 `P02-A`) |
| Catálogo (HTTP) | `tsx --test --test-reporter=tap test/unit/experiences-http.test.ts` | 0 | **11/11** (10 + 1 `P02-A`) |
| Backend unitário completo | `tsx --test --test-reporter=tap test/unit/*.test.ts` | 0 | **1428/1428**, 0 falhas, ignorados ou cancelados |
| Typecheck de produção | `tsc --project tsconfig.json --noEmit --incremental false` | 0 | OK |
| Typecheck de testes | `tsc --project tsconfig.test.json --preserveSymlinks` | 0 | OK (`--preserveSymlinks` só por causa do link de `node_modules`; ver Anexo A §9) |
| Lint | `npm run lint` | 1 | **1 erro anterior, fora desta task:** `test/integration/participations-creation.integration.test.ts:150` (`preserve-caught-error`), introduzido pelo commit `757eb77` (ADMIN-10.1) e presente em `86d58af`. Nenhum arquivo desta task acusou erro. Não corrigido para preservar o trabalho do Admin; comunicar à frente Admin. |
| Build local | `npm run build` | 0 | OK (`dist/` só na cópia) |
| App — teste novo | `node --test --test-reporter=tap tests/participante02Catalogo.test.cjs` | 0 | **11/11** (parser, textos, renderização e G1) |
| App completo | `node --test --test-reporter=tap tests/*.test.cjs` | 0 | **1395/1395**, 0 falhas, ignorados ou cancelados (inclui os 11 novos; reexecutado sobre o código final) |
| QA independente | `npm test` em `qa/regression` | 0 | **52/52** |

**Origem do erro de lint (evidência de que já existia na baseline).** ESLint rodado só no arquivo `backend/test/integration/participations-creation.integration.test.ts`, em cópias limpas (`git archive`) de três commits:

| Commit | Resultado |
|---|---|
| `757eb77^` (pai do ADMIN-10.1) | exit 0, sem erro |
| `757eb777` (ADMIN-10.1) | exit 1: `` 150:27 error There is no `cause` attached to the symptom error being thrown  preserve-caught-error `` |
| `86d58af` (baseline desta rodada) | exit 1: o mesmo erro, na mesma linha |

`git blame` atribui as linhas 148–152 (`rollbackLocker`, `throw new AggregateError(...)` dentro do `catch (rollbackError)`) a `757eb777`. Esta rodada não altera o arquivo (`git diff 86d58af` sobre ele: vazio).

**Pré-visualização visual (evidência complementar, não substitui o aparelho).** A `RealArenaScreen` real foi renderizada com `react-native-web` (bundle `esbuild` local; só serviços de rede e autenticação simulados) e capturada no Chrome headless em 390 px, em três cenários: sem fila, com totais e estações; na fila, com o card compacto e o resumo "2 estações · 1 disponível"; backend sem contagem, com a métrica oculta. A captura foi entregue ao responsável em arquivo separado, fora do repositório. Ela confirma paleta, cards, selos, ícones e hierarquia aprovados, sem redesenho.

**Não executados:** integração PostgreSQL do agregado (exige autorização específica e banco dedicado), homologação em aparelho físico.

### 7.3 Evidência

`qa-evidence/PARTICIPANTE_02-changes.diff`: delta desde `86d58afa7343de9c43187f8bc1f2f2588f6a323f`, com arquivos alterados e novos (incluindo este relatório) e sem o próprio patch. Gerado sem staging (`git diff` + `git diff --no-index` para os arquivos novos).

### 7.4 Parecer da rodada

**Bloco A — implementado e aprovado na validação automatizada interna (§7.2).** Pendentes para o aceite do bloco: integração PostgreSQL autorizada do agregado (`experiences*.integration.test.ts`) e conferência no aparelho. Blocos B e C não iniciados.

---

## Anexo A — Diagnóstico técnico inicial (seção 13.4), entregue em 03/12/2026


**Data:** 03/12/2026
**Responsável pela task:** Heliom (Frontend e Backend)
**Agent:** Claude Code (Claude Opus 5.5), no clone macOS do Heliom
**Natureza desta entrega:** diagnóstico e plano. Nenhuma alteração em código, testes, configuração ou documentos do repositório; nenhuma instalação; nenhum acesso a banco, Neon, Expo/EAS ou serviço externo. **Atualização de 03/12:** o Heliom autorizou testes internos; a campanha da base `af76cd3` foi executada numa cópia temporária, fora do repositório (§9).

**Como foi feito:** `git fetch` (atualiza só as referências remotas), exportação somente leitura da árvore de `af76cd3` para uma pasta temporária (`git archive`) e leitura do código real. A pasta de trabalho do Heliom não foi tocada. Os dois arquivos da bridge recebidos são idênticos aos do repositório após normalização CRLF→LF; o SHA-256 LF do patch confere com o handoff (`e4bb23dc8311f3b9c0a7b95960aeeab35dbc43ee2c715f2e48002c50738a562e`).

Caminhos e linhas abaixo referem-se a `af76cd3`.

---

### 1. Branch, HEAD, upstream, situação local e baseline

| Item | Estado verificado |
|---|---|
| Branch local | `feature/heliom-participante-ux`, upstream `origin/feature/heliom-participante-ux` |
| HEAD local | `aa5110a` — **42 commits atrás**, 0 à frente (após o fetch de 03/12) |
| Working tree local | 2 docs alterados sem commit: `docs/PARTICIPANTE_02A_…_IMPLEMENTACAO.md` e `docs/PARTICIPANTE_05A_…_IMPLEMENTACAO.md` (seções "Campanha de validação" de 27/11, já superadas pelo remoto). Sem stash. |
| Upstream remoto | `af76cd3` — confere com o handoff |
| Fast-forward | Possível (`aa5110a` é ancestral de `af76cd3`), **mas `git pull --ff-only` será recusado**: o doc 02A também mudou no remoto. É preciso descartar ou guardar essas duas alterações locais antes. O Agent não faz isso sem autorização (seria descartar trabalho local). |
| `origin/develop` | **Avançou para `86d58af`** (merge da frente Admin: ADMIN-09/10/10.1, 30 arquivos, +1.408/−34). A afirmação "develop = feature em `af76cd3`" já não vale em 03/12. O delta não toca nenhum arquivo previsto nesta task. Toca `participations.service.ts` (+6/−3) e `event-closure.projection.ts` (+3), que esta task não edita. |
| `origin/feature/admin-analytics` | `7fab1b6` (03/12, ADMIN-08): **cria a migration `0009_experience_templates`** e altera `arena-structure.schema.ts` (coluna `experiences.experience_template_id`, com `icon_key` no template). Ainda não está na `develop`. |
| `origin/feature/staff-06-homologacao` | `a8f5950` (03/12): sem migration; altera telas/serviços Staff e Admin. Registra `app/eas.json` ausente e o build instalável como **BLOQUEADO** (REM-01). |
| **Baseline efetiva proposta** | **`af76cd3`**, como no handoff. O delta da `develop` é examinado antes do merge final, sem incorporação agora. |

Observações de governança (não corrigidas, porque são arquivos compartilhados):
- Em `af76cd3`, o `AGENTS.md` da raiz contém o **pedido** de atualização da política ("Atualizar exclusivamente o arquivo `AGENTS.md`…", com §8 "Execução desta atualização"), e não a política resultante. As regras continuam legíveis (Luna Medium valida; Git proibido ao agente; PostgreSQL só com autorização por campanha), mas convém o responsável confirmar se esse é o texto pretendido.
- `app/CLAUDE.md` contém só `@AGENTS.md`, mas `app/AGENTS.md` não existe. Este Agent segue o `AGENTS.md` da raiz e o handoff.

---

### 2. Matriz por bloco: já existe / consumo parcial / falta / apenas validar

#### Bloco A — catálogo, estações e contadores

| Item | Estado | Evidência |
|---|---|---|
| `GET /events/:eventId/experiences` com `observedAt`, `acceptingNewQueueEntries`, `waitingCount`, `stations[{id,label,available}]` | **Já existe** | `experiences.service.ts:57-73` (SQL, snapshot `REPEATABLE READ READ ONLY` em `:110`); `experiences.controller.ts:25-27` |
| Mapeamento explícito no controller | **Já existe**: campo novo é descartado se não for mapeado | `experiences.controller.ts:25-27` |
| `completedCount` por experiência e por estação | **Falta implementar** | Não existe em `experiences.types.ts`, no service nem no controller |
| Índice para o agregado | **Apenas validar** | `ix_service_sessions_experience_status_called (experience_id, status, called_at)` em `participations.schema.ts:98-121` |
| Parser do catálogo no App | **Consumo parcial**: descarta `stations[]` e `observedAt` | `app/services/arenaQueueService.js:6-23` |
| ID da estação na chamada própria | **Consumo parcial**: valida `station.id` (`:38`), mas retorna só `stationLabel` e `serviceSessionId` | `arenaQueueService.js:42-46` |
| Exibição de estações e totais na Minha Arena | **Falta implementar**. A 02A registrou "sem contadores" por falta de dados (doc 02A §6.6). Esta task substitui essa decisão. | `RealArenaScreen.js:567-612` |
| Estados carregando, erro, desatualizado e vazio | **Já existe**: apenas validar com os campos novos | `RealArenaScreen.js:451-478, 562-566` |

#### Bloco B — filas, chamadas e atendimentos

| Item | Estado | Evidência |
|---|---|---|
| Admissão e reconciliação (PARTICIPANTE-01) | **Já existe**: preservar | `ParticipationContext.js:26-38, 83-91` |
| Espera externa: posição, chamada e polling de 5 s | **Já existe**: validar | `HomeFlowScreen.js:18-125` (detecção de chamada `:32-35`, polling `:73-86`) |
| Ingresso interno, posição, chamada com estação | **Já existe**: validar | `arenaQueueService.js:74-150`; `RealArenaScreen.js:324-375, 480-530` |
| **Retirada da fila interna (C-15)** | **Backend: já existe e completo.** `POST P/queue-entries/:queueEntryId/withdraw`, com `Idempotency-Key`; cancela a sessão `pending` na mesma transação (`queue-withdrawal.service.ts:152-161`); códigos `QUEUE_ENTRY_NOT_CURRENT`, `EVENT_OPERATION_ENDED`, `PARTICIPATION_NOT_ACTIVE`. **App: falta implementar.** Nenhum consumidor (`grep withdraw` em `app/` só encontra um rótulo de histórico); o coordenador retorna só `{ read, join }`. | `participant-queue.controller.ts:46-58`; `arenaQueueService.js:152` |
| Desistir da espera externa (`POST P/cancel`) | **Não existe no App.** A `ExternalQueueScreen` não tem ação; `participationActionService.js` só cobre `finish` e `evaluation`. | Decisão D-06 (§6) |
| Conclusão, ausência e remoção refletidas | **Já existe** via polling. **Lacuna comprovada (G1):** ver §4. | `RealArenaScreen.js:220-279, 463` |
| Nova passagem e nova chamada da mesma pessoa | **Já existe**: a chave do alerta inclui `serviceSessionId`; validar | `queueAlertService.js:24-27` |
| Corte, residual, pausa, indisponibilidade | **Já existe**: botão some e o selo "ENCERRADA" aparece conforme o catálogo; o servidor revalida. Validar. | `RealArenaScreen.js:568, 590-609` |
| Estados terminais e retorno contextual | **Já existe**: preservar | `HomeFlowScreen.js:137-211` |
| `ActiveArenaScreen` e `ArenaQueueScreen` (fluxos demonstrativos) | Fora do escopo; não tocar | `HomeFlowScreen.js:213-218` |

#### Bloco C — sincronização, feedback e push

| Item | Estado | Evidência |
|---|---|---|
| Polling de 5 s em primeiro plano (externo e Arena) | **Já existe** | `HomeFlowScreen.js:73-86`; `RealArenaScreen.js:308-312` |
| Retomada de foreground, suspensão, época de sessão, guardas contra resposta tardia | **Já existe** | `ParticipationContext.js:44-66`; `RealArenaScreen.js:63-112, 147-298` |
| Vibração na chamada **interna** | **Já existe**, em memória e **por instância da tela** (some quando a tela desmonta) | `RealArenaScreen.js:113-130`; `queueAlertService.js` |
| Vibração na chamada **externa** | **Falta implementar**: a `ExternalQueueScreen` só muda o texto | `HomeFlowScreen.js:101-119` |
| Deduplicação única (polling + foreground + push) por `(type, occurrenceId)` | **Falta implementar** | — |
| Porta `StaffCallPublisher`, no-op e publicação pós-commit | **Já existe** (bridge) | `staff-notifications/staff-call-publisher.ts`, `staff-call-publication.module.ts` |
| Registro de instalações, schema, endpoints | **Falta implementar** | — |
| Adaptador, transporte, tickets e receipts | **Falta implementar** | — |
| `expo-notifications`, configuração nativa, EAS | **Falta tudo**: `app/package.json` sem `expo-notifications`; `app.json` sem `ios.bundleIdentifier`, `android.package`, `extra.eas.projectId` e plugin de notificações; `eas.json` ausente (confirmado também no doc STAFF-06) | `app/package.json`; `app/app.json` |

---

### 3. Plano do Bloco A: agregado SQL, HTTP, parser e UI

**SQL (mesma consulta, sem ida extra ao banco).** Acrescentar uma CTE à consulta existente em `experiences.service.ts:57-73`:

```sql
completed_by_station AS (
  SELECT ss.station_id, count(*)::text AS completed_count
  FROM service_sessions ss
  JOIN experiences ex ON ex.id = ss.experience_id
  WHERE ex.event_id = ${eventId} AND ss.status = 'completed'
  GROUP BY ss.station_id
)
-- … LEFT JOIN completed_by_station c ON c.station_id = s.id
```

- Conta **sessões** `completed`, e não pessoas, entradas ou chamadas. `pending`, `absent` e `canceled` ficam fora. Um replay não cria sessão nova (unicidade por `queue_entry_id`), logo não incrementa.
- O agregado é feito antes do join, então a contagem não se multiplica (mesmo padrão de `waiting_counts`). As linhas continuam sendo experiência × estação.
- Total da experiência = soma das estações, no TypeScript. É exato porque `service_sessions.station_id` é `NOT NULL` com FK composta `(station_id, experience_id) → stations(id, experience_id)`, e não há caminho de exclusão de estação no código. Estação indisponível mantém o histórico. Experiência sem estação → `completedCount: 0` e `stations: []`.
- Mesma validação de inteiro seguro já usada para `waitingCount` (`:79-81`).
- Continua no snapshot RR/RO e com 404 genérico. O número de consultas não muda. Plano de execução (EXPLAIN) só em banco dedicado autorizado; nenhum índice novo sem medição.

**HTTP.** `ExperienceState.completedCount: number` e `ExperienceStationState.completedCount: number` em `experiences.types.ts`; mapeamento explícito dos dois campos no controller (`:25-27`). Mudança aditiva, sem rota nova, tabela ou migration.

**Parser (App).** `parseArenaExperiences` passa a preservar `observedAt` (ISO válido) e `stations[]`: `id` UUID único em todo o catálogo, `label` não vazio, `available` booleano, `completedCount` opcional. **Campo ausente → `null`** (métrica oculta, nunca zero). Campo presente e inválido → erro, como hoje. **Proposta:** se a soma das estações divergir do total da experiência, ocultar as métricas daquela experiência em vez de derrubar a tela. `parseArenaQueue` passa a retornar também `stationId`. Catálogo e fila continuam tratados como snapshots distintos.

**Proposta visual mínima (sem redesenho):**
- Na linha de métricas do card (`waitingRow`, `RealArenaScreen.js:584-587`), ao lado de "N aguardando": ícone `check` + **"N atendimentos concluídos"**. A redação evita confusão com conquistas do titular; não usar "Concluídas" nem "você concluiu".
- Abaixo do cabeçalho do card, uma lista compacta de estações, uma linha cada: **"Estação A · Disponível · 5 concluídos"**. Estação indisponível em cinza, com "Indisponível" (nunca "Livre" ou "Ocupada"; sem `occupied`).
- Nenhum botão por estação. "Entrar na fila" continua único por experiência.
- Com o card compacto (pessoa já na fila), a lista vira um resumo de uma linha, por exemplo "2 estações · 1 disponível".
- `observedAt`: **proposta**: usar só no estado desatualizado, como "Últimos dados confirmados às HH:MM", no fuso do evento (`utils/eventTime.js`). Decisão D-04.
- Paleta e ícones existentes (`participantColors`, `LineIcon`), sem cores novas.

**Restrição técnica:** os testes da Minha Arena simulam `useState` pela ordem das chamadas (`autoQueueSync.test.cjs:461+`, `participante02aFilaVisual.test.cjs:32`). Os elementos novos ficam em componentes próprios (`screens/arena/components/`), sem acrescentar ou reordenar hooks na `RealArenaScreen`. Se um estado novo for inevitável, ele entra no fim da lista.

---

### 4. Retirada C-15 e demais lacunas operacionais

**C-15: o backend está pronto; falta só o App.** Desenho proposto:
1. `withdraw(context, queueEntryId)` no coordenador de `arenaQueueService.js`, compartilhando o mesmo `flight` de `join` (uma operação por vez).
2. Intenção persistida **antes** do POST, em chave própria do SecureStore (`arenago.queue.withdraw.<userId>`: `userId`, `participationId`, `queueEntryId`, `key`), sem tokens.
3. POST com `Idempotency-Key` e `outcomeUnknownOnNetworkError: true`, seguido sempre de `read()`:
   - a entrada atual deixou de ser `queueEntryId` → retirada confirmada; limpar a intenção;
   - a mesma entrada continua → resultado não confirmado; manter a intenção e oferecer "Conferir / repetir a mesma tentativa" (mesma chave, nunca uma nova);
   - `QUEUE_ENTRY_NOT_CURRENT` → a entrada já tinha sido encerrada por outra via; limpar a intenção, reler e usar mensagem neutra, sem afirmar retirada ou conclusão.
4. A resposta de uma entrada antiga não altera a entrada nova: o vínculo é pelo `queueEntryId` da URL e pela comparação depois do `read()`.
5. Nunca retirar ao sair da tela, perder a rede ou fazer logout: só pelo botão explícito.
6. UI: ação secundária **"Sair desta fila"** no card da fila, com confirmação contextual. Em espera: "Você continua na Arena e pode entrar em outra fila." Chamado: "Sua chamada para a Estação X será cancelada." A ação fica visualmente distinta de "Sair da Arena" (`dangerOutline`, `:628-638`). A posição exata depende do responsável (D-05). `finish()` passa a bloquear também com retirada pendente (hoje bloqueia só com `pendingIntent` de ingresso, `:378`).

**G1 — aviso de sucesso obsoleto (reproduzido em teste em 03/12, §9).** `syncSilent` (`RealArenaScreen.js:246-250`) atualiza o estado mas não limpa `notice`, e o aviso aparece quando `!entry` (`:463`). Sequência: entrar na fila ("Entrada na fila confirmada pelo servidor.", oculto enquanto há entrada) → o Staff conclui ou marca ausência → o polling zera a entrada → **o aviso antigo de sucesso reaparece**. Isso contraria o §13.2 ("Não fabricar feedback de sucesso ao desaparecer uma fila corrente"). Correção proposta: amarrar o aviso ao `id` da entrada que o originou (ou limpá-lo na transição para `null`), com teste dedicado.

**G2 — chamada externa sem vibração.** Ver Bloco C.

**G3 — desistência da espera externa ausente no App.** Decisão D-06.

**G4 — alerta interno por instância de tela.** Some ao desmontar e não conversa com outras vias. Será resolvido pelo coordenador único do Bloco C.

---

### 5. Notificações: provider, instalações, segurança, transporte, deduplicação e infraestrutura

#### 5.1 Integração com a bridge (sem tocar nas transações Staff)
- Novo `ParticipantCallPublisher` em `backend/src/staff-notifications/`. O `publish()` só coloca a ocorrência numa fila em memória limitada e retorna na hora.
- O provider muda **no próprio `StaffCallPublicationModule`**, via `useFactory` com `PUSH_PROVIDER=expo|none`, **padrão `none` (no-op)**. Assim o teste da bridge que exige no-op (`staff-call-publication.test.ts:97`) continua válido em teste e desenvolvimento, e o push só liga onde for configurado. O módulo importa só `DatabaseModule`, que não importa `EventsModule` nem `ParticipationsModule`; não há ciclo.
- Nenhuma edição em `call-next.service.ts`, `staff-entry-call.service.ts`, `staff-entry.service.ts`, `mutation-session.ts`, `join-idempotency.ts` ou `participations.service.ts`.

#### 5.2 Instalações (contrato proposto)
- `PUT /me/push-installations/:installationId` com `{platform, provider:"expo", projectId, token}` → `200 {installationId, status:"active"}`, sem devolver o token. É idempotente. O titular e a sessão vêm do principal autenticado (`mutationSession`: `userId` + `sessionId`), nunca do corpo.
- `DELETE /me/push-installations/:installationId` → `204` sempre, sem revelar se o registro existe. Só desativa a linha da própria conta **e** da sessão atual.
- **Vínculo por sessão (recomendado).** O banco já garante **uma sessão não revogada por usuário** (`uq_sessions_one_unrevoked_user`, `access.schema.ts:39`); o login revoga as sessões anteriores (`auth.service.ts:324`); o refresh mantém o mesmo `session_id` (`auth.service.ts:906`). Elegibilidade de envio = instalação ativa **e** sessão não revogada e não expirada. Consequências:
  - logout online, ou novo login em qualquer aparelho, desliga o push daquela instalação **no servidor**, mesmo sem DELETE;
  - na prática, **uma instalação ativa por conta**, coerente com a política de sessão única;
  - DELETE ou PUT tardio de uma sessão antiga é recusado pelo guard (sessão revogada).
- **Mesmo aparelho, outra conta:** o PUT da conta B com o mesmo `installationId` ou o mesmo token transfere a linha numa transação (`FOR UPDATE`). A conta A perde o vínculo e um DELETE tardio de A não acha nada.
- **Logout offline:** a sessão continua válida no servidor até expirar ou até o próximo login. A janela residual fica documentada; o texto genérico do alerta não expõe dados, e o App ignora alerta de outra conta (§5.4).
- **Schema proposto (`push_installations`, migration aditiva):** `id uuid PK` (installationId aleatório guardado no SecureStore), `user_id` FK, `session_id` FK, `provider` CHECK, `platform` CHECK (`ios`/`android`), `project_id`, `token text`, `token_hash char(64)`, `status` (`active`/`revoked`), `revocation_reason`, `created_at`, `updated_at`, `last_seen_at`. Índice único parcial `token_hash WHERE status='active'`; índice `(user_id) WHERE status='active'`.
- **Proteção do token:** fica em texto no banco (o envio precisa dele) e nunca aparece em logs, respostas ou evidências; o hash serve para unicidade e diagnóstico. **Recomendação:** ligar a "segurança reforçada de push" do Expo (access token exigido para enviar). Sem ela, quem tiver o token consegue enviar notificação ao aparelho. É credencial: o responsável configura no ambiente (`EXPO_ACCESS_TOKEN`), nunca pelo chat.

#### 5.3 Transporte e política de envio (melhor esforço)
- **Sem dependência nova no backend:** o Node ≥ 24.15 (`backend/package.json`) tem `fetch` nativo para a API HTTP do Expo Push. `package.json` e lockfile do backend não mudam.
- Worker no mesmo processo. **Limites propostos:** fila de 500 ocorrências, concorrência 4, timeout HTTP de 5 s, no máximo 2 retentativas (backoff de 1 s e 4 s, só em 429, 5xx ou timeout), validade de 120 s contada pelo relógio do PostgreSQL desde `calledAt`. Fila cheia descarta e registra só um código, sem dados.
- **Revalidação antes de cada tentativa (uma consulta de leitura):** a ocorrência continua `pending` (`external_entry_calls` ou `service_sessions`) e pertence a `recipientUserId`; a participação está no estado esperado; a instalação está ativa com sessão válida. Uma retentativa nunca recria a chamada.
- Payload: `data {"v":1,"type":…,"occurrenceId":…}`; texto "Você tem uma chamada na ArenaGO. Abra o aplicativo para conferir."; Android `channelId` próprio com prioridade alta; `ttl` de 120 s. Sem nome, posição, estação ou IDs de conta.
- Tickets: `DeviceNotRegistered` revoga a instalação. **Receipts:** proposta de **não consultar na 1ª entrega** (exigiria timer de cerca de 15 min, que se perde no restart, ou persistência). Decisão D-08.
- Deduplicação no servidor: conjunto em memória `type:occurrenceId:installationId` com TTL. A bridge só publica criação nova; o transporte ainda pode duplicar.
- **Sem outbox:** uma queda entre o COMMIT e a publicação perde o sinal; o polling cobre. Durabilidade exigiria editar as transações críticas, o que é mudança arquitetural a coordenar.

#### 5.4 App: permissão, recepção, navegação e deduplicação
- `pushInstallationService.js`: `installationId` no SecureStore; pedido de permissão **em contexto** (D-09), nunca bloqueando o uso; PUT ao autenticar e ao trocar token (`addPushTokenListener`); DELETE de melhor esforço **antes** do logout. Isso exige um gancho no `authService`/`AuthContext`, que são compartilhados: o `logout()` incrementa a época e apaga o access token antes do POST (`authService.js:1201-1225`), e o logout é chamado de cerca de 10 telas (Auth, Perfil, Admin e Staff). Por isso o ponto único tem de ser o `AuthContext`, e não cada tela.
- **Coordenador único de sinais de chamada**, no `ParticipationProvider`: chave `userId:epoch:type:occurrenceId`, memória limitada (LRU), isolada por conta e época. Polling, notificação em primeiro plano e toque passam por ele: **uma vibração por ocorrência**, e uma chamada nova legítima vibra de novo. Mantém a supressão na carga inicial e na retomada sem esconder a chamada vigente. Passa a cobrir também a **chamada externa** (G2). Sem persistência entre reinícios: depois de reiniciar, vale a comparação com a ocorrência oficial pendente, e um alerta antigo não casa. Também não é preciso instalar o AsyncStorage, que hoje não está no App.
- **Recepção:** em primeiro plano, `setNotificationHandler` não mostra banner quando o App está ativo e a tela já exibe a chamada. **Toque** (inclusive inicialização a frio, via `getLastNotificationResponseAsync`): esperar autenticação e restauração → validar `v`/`type`/UUID → `GET /participations/current` (e `GET P/queue` quando for interna) → comparar com `externalEntryCall.callId` ou `currentQueueEntry.serviceSession.id` → só então levar à aba Início (a `HomeFlowScreen` já escolhe a tela pelo estado). Ocorrência resolvida, outra conta ou falha de GET: nenhuma navegação para chamada falsa; na falha, aviso de indisponibilidade temporária.

#### 5.5 Infraestrutura física (bloqueios reais)
| Requisito | Situação em `af76cd3` |
|---|---|
| `expo-notifications` compatível com Expo `~58.0.23` | Ausente. Instalar com `npx expo install` exige autorização e mexe em `package.json`/lockfile, compartilhados com a STAFF-06. |
| `app.json`: `ios.bundleIdentifier`, `android.package`, plugin `expo-notifications`, `extra.eas.projectId` | Ausentes. `slug: "app"` genérico. |
| `eas.json` e build de desenvolvimento/preview | Ausente. A STAFF-06 marca REM-01 (build instalável + API HTTPS) como **BLOQUEADO**. |
| Credenciais FCM v1 (Firebase) e APNs (Apple Developer pago) | Desconhecidas. Coordenar com o responsável. |
| Expo Go | Não serve para validar push remoto: é preciso build de desenvolvimento. Conferir na documentação do SDK 58 antes de configurar. |

---

### 6. Arquivos previstos, riscos de conflito e decisões

#### 6.1 Arquivos

| Arquivo | Bloco | Tipo | Coordenação |
|---|---|---|---|
| `backend/src/events/experiences.{types,service,controller}.ts` | A | alterado | Heliom (reservado no handoff) |
| `backend/test/unit/experiences.test.ts`, `experiences-http.test.ts`; `test/integration/experiences*.integration.test.ts` | A | alterado | SQL real só com autorização |
| `app/services/arenaQueueService.js`, `app/utils/arenaQueuePresentation.js` | A/B | alterado | — |
| `app/screens/arena/RealArenaScreen.js` | A/B/C | alterado | Hooks: não reordenar |
| `app/screens/arena/components/*` (cards, estações, ação de retirada) | A/B | novo | — |
| `app/services/arenaQueueIntentStorage.js` (ou arquivo novo para a retirada) | B | alterado/novo | — |
| `app/services/queueAlertService.js`, `app/context/ParticipationContext.js`, `app/screens/home/HomeFlowScreen.js` | C | alterado | Participante |
| `app/services/pushInstallationService.js`, `pushNotificationReceiver.js` | C | novo | — |
| `app/services/authService.js` ou `app/context/AuthContext.js` (DELETE antes do logout) | C | alterado | **Compartilhado** (auth) |
| `app/App.js` / `app/navigation/MainTabs.js` (navegação no toque) | C | alterado | **Compartilhado** |
| `app/package.json`, `package-lock.json`, `app.json`, `eas.json` | C | alterado/novo | **Compartilhado com a STAFF-06** |
| `backend/src/staff-notifications/staff-call-publication.module.ts` | C | alterado | Ponto de troca documentado pela bridge |
| `backend/src/staff-notifications/{participant-call-publisher,push-dispatch,expo-push.transport,push-call-eligibility,push-installations.*}.ts` | C | novo | Heliom |
| `backend/src/database/schema/push-installations.schema.ts` + `schema/index.ts` | C | novo/alterado | **`index.ts` compartilhado** (o Admin alterou) |
| `backend/drizzle/00NN_push_installations.sql`, `meta/_journal.json`, snapshot | C | novo/alterado | **`0009` já usado pela admin-analytics**: número e ordem a definir |
| `backend/src/app.module.ts`, `.env.example`, `src/config/*` | C | alterado | **Compartilhado** (1 import; `PUSH_PROVIDER`, `EXPO_ACCESS_TOKEN` sem valor) |
| `backend/test/unit/staff-call-publication.test.ts` + testes novos de push | C | alterado/novo | Reexecutar a bridge |
| `docs/PARTICIPANTE_02_IMPLEMENTACAO.md`, `qa-evidence/PARTICIPANTE_02-changes.diff` | todos | novo | Criados só após a aprovação deste plano |

#### 6.2 Riscos de conflito
- **Admin (ADMIN-08):** migration `0009` + `arena-structure.schema.ts` + `schema/index.ts`. Esta task não altera `arena-structure.schema.ts`, mas a migration de instalações disputa a numeração e o journal.
- **STAFF-06:** `app.json`, `package.json`/lockfile, `eas.json`, perfis de build e API HTTPS remota.
- **INFRA-01:** guardas de banco de teste e runner de integração. Não integrar a branch; usar só o procedimento autorizado.
- **Develop (`86d58af`):** delta Admin sem sobreposição com os arquivos previstos. Revisar de novo antes do merge final.

#### 6.3 Decisões que exigem aprovação

| # | Decisão | Proposta do Agent |
|---|---|---|
| D-01 | Sincronizar o clone: descartar ou guardar as alterações locais dos docs 02A/05A e avançar para `af76cd3` | Guardar como patch fora do repo e então fazer fast-forward; o Heliom executa |
| D-02 | Semântica e rótulo dos totais | Sessões `completed`; "atendimentos concluídos" (evento), nunca conquista pessoal |
| D-03 | Campo ausente ou incoerente | Ausente → oculto; soma incoerente → métricas da experiência ocultas |
| D-04 | Uso de `observedAt` | Só no estado desatualizado ("Últimos dados confirmados às HH:MM") |
| D-05 | Posição e texto da ação "Sair desta fila" | Ação secundária dentro do card da fila, com confirmação contextual |
| D-06 | Desistência da espera externa (`POST P/cancel`) | Deixar para a PARTICIPANTE-03 (jornada de saída), salvo pedido contrário |
| D-07 | Provider e segurança | Expo Push com access token (segurança reforçada); ativação por `PUSH_PROVIDER`, padrão `none` |
| D-08 | Entrega e receipts | Melhor esforço; limites do §5.3; sem consulta de receipts na 1ª entrega |
| D-09 | Momento do pedido de permissão | Na primeira entrada em fila (externa ou interna), com explicação curta |
| D-10 | Vínculo e expiração das instalações | Por sessão; uma instalação ativa por conta; revogação implícita pela sessão |
| D-11 | Migration: número, ordem de merge e aplicação | Escrever só após D-10 e definir a numeração com Admin/STAFF-06; aplicação em banco só com autorização |
| D-12 | Arquivos compartilhados (auth, navegação, `app.module.ts`, `.env.example`, manifestos) | Mudanças mínimas e aditivas, avisadas antes de cada rodada |
| D-13 | Texto do `AGENTS.md` na raiz | Responsável confirma a política vigente |

---

### 7. Sequência de implementação e matriz de testes e evidências

| Etapa | Depende de | Pode começar sozinha? |
|---|---|---|
| 0. Relatório `PARTICIPANTE_02_IMPLEMENTACAO.md` com este plano | Aprovação | — |
| A1. Agregado SQL + tipos + controller + testes unitários/HTTP | D-02 | **Sim** |
| A2. Parser + componentes da Minha Arena + testes | D-03/D-04; parser tolera backend antigo | **Sim**, em paralelo com A1 |
| B1. Correção G1 (aviso obsoleto) | — | **Sim** |
| B2. Retirada C-15 (coordenador, intenção, UI) | D-05 | **Sim** |
| C1. Coordenador único de alertas + vibração externa | — | **Sim** (sem dependência nativa) |
| C2. Instalações + adaptador + transporte simulado | D-07, D-08, D-10, D-11 | Código sim; **migration só após D-11** |
| C3. `expo-notifications`, `app.json`, EAS, recepção e navegação | D-09, D-12, STAFF-06 (REM-01), credenciais | **Não**: bloqueado por infraestrutura |
| C4. Homologação física Android/iOS | C3 + build instalado + API HTTPS | **Não** |

| Área | Evidência prevista | Tipo |
|---|---|---|
| Agregado | Zero real; completed/absent/canceled/pending; 2 estações; várias esperas sem multiplicação; repetição legítima; replay sem incremento; estação indisponível com histórico; isolamento entre eventos; 404 para outro titular/evento | Unitário + HTTP simulado; **SQL real só com autorização** (`experiences*.integration.test.ts`) |
| Parser e Minha Arena | IDs, totais e estações preservados; ausência ≠ zero; `available` ≠ ocupação; carregando/vazio/erro/desatualizado; ordem de hooks preservada | `app/tests` (node:test) |
| Fila interna e C-15 | Ingresso; posição; chamada com `stationId`; retirada em espera e chamado; resultado incerto com a mesma chave; `QUEUE_ENTRY_NOT_CURRENT`; entrada antiga × nova; nada de retirada em blur/logout; G1 | `app/tests` |
| Fila externa | Waiting, chamada sem ativação, confirmação, ausência/reinserção, remoção, D06, vibração única | `app/tests` |
| Sincronização | Foco, background/foreground, resposta tardia, troca de conta, revogação | `app/tests` (suítes atuais + novos casos) |
| Registro e segurança | Titularidade pela sessão; token repetido; troca de token; troca de conta; DELETE tardio; logout; expiração; permissão negada; nenhum token em log | Unitário + HTTP simulado; SQL real autorizado para constraints |
| Publicador e transporte | Dois tipos; destino correto; erro/rejeição sem efeito no Staff; `DeviceNotRegistered`; retentativas limitadas; revalidação; padrão no-op | Unitário com transporte falso + **reexecução das 6 suítes da bridge** |
| Recepção e push | Foreground, background, App fechado; toque após autenticação; polling + push duplicados; nova chamada; toque tardio; outra conta; falha de GET | Unitário com módulo falso; **físico pendente de C3/C4** |
| Staff × Participante | 2 operadores/estações; chamada externa + confirmação; interna + conclusão; total atualizado; nova passagem; ausência/remoção; corte | Manual com build instalado (INT-02 da STAFF-06) |

Toda execução de testes, lint, typecheck e build só com autorização explícita do responsável (etapa equivalente a Luna Medium). Campanha PostgreSQL só com banco dedicado, preflight e guardas.

---

### 8. Modelo recomendado e GO/NO-GO por bloco

**Modelo.** No fluxo do Heliom, o Agent é o Claude Code (Opus 5.5). A seleção de modelo não pode ser verificada pelo próprio Agent; a escolha é do responsável. Equivalências pela política do `AGENTS.md`: implementação de A, B e C1 no nível "Sol High"; **revisão crítica independente nível "Astra/Sol High"** para C2 (tokens, titularidade, revogação, concorrência na troca de conta) e para a retirada C-15 (idempotência e resultado incerto); validações rotineiras somente na etapa autorizada de execução.

| Bloco | Parecer de início | Condição |
|---|---|---|
| A (backend + App) | **GO** | Aprovar D-02 a D-04; sem migration nem dependência |
| B (G1 + C-15) | **GO** | Aprovar D-05; backend sem mudança |
| C1 (alertas unificados + vibração externa) | **GO** | Sem dependência nativa |
| C2 (instalações + adaptador + transporte simulado) | **GO parcial** | Código e testes com transporte falso após D-07/D-08/D-10; **migration NO-GO até D-11** |
| C3/C4 (push nativo e físico) | **NO-GO** | Bloqueado: `expo-notifications`, `app.json`, `eas.json`, credenciais FCM/APNs, build instalável e API HTTPS (REM-01) |
| Task completa | **NO-GO para homologação integral** | Push físico pendente de infraestrutura; não há promessa de data |

Depois da aprovação, o Agent cria o relatório da task, começa pelo Bloco A e segue incrementalmente, sem staging, commit, push, merge ou acesso a banco.

---

### 9. Campanha de validação da base `af76cd3` — 03/12/2026

**Autorização:** testes internos liberados pelo Heliom em 03/12. Executados pelo Agent (Claude Code), **não** por Luna Medium no fluxo Codex.

**Ambiente:** macOS 12 (Intel), Node `v22.23.5` / npm `10.9.9`. O backend declara `engines.node >=24.15.0`; o runner executou sem erro em Node 22, mas a diferença de versão fica registrada. Árvore exportada de `af76cd3` com `git archive` para uma pasta temporária. `node_modules` reaproveitados por link simbólico do clone local; os três lockfiles (`app`, `backend`, `qa/regression`) são idênticos entre o clone e `af76cd3`, e nada foi instalado. Backend com o ambiente sintético documentado na bridge: `NODE_ENV=test`, dotenv no dispositivo nulo, as três URLs para `127.0.0.1:55439/arenago_unit_no_connection` (sem listener confirmado antes), quatro TTLs de 60 s. Nenhuma conexão PostgreSQL, migration, seed, rede externa ou alteração no clone.

| Suíte / verificação | Comando | Exit | Resultado |
|---|---|---:|---|
| App completo | `node --test --test-reporter=tap tests/*.test.cjs` (em `app/`) | 0 | **1365/1365**, 0 falhas/ignorados (556,7 s) |
| Backend unitário completo | `tsx --test --test-reporter=tap test/unit/*.test.ts` | 0 | **1401/1401**, 0 falhas/ignorados (203,5 s) |
| QA independente | `npm test` (em `qa/regression/`) | 0 | **52/52** |
| Typecheck de produção | `tsc --project tsconfig.json --noEmit --incremental false` | 0 | OK |
| Typecheck de testes | `npm run typecheck:test` | 2 | TS2883 em `test/integration/event-closure-fixture.ts:157`, apontando para `@types/superagent` **fora** da árvore exportada. É artefato do link simbólico (`declaration: true`). |
| Typecheck de testes (controle) | `tsc --project tsconfig.test.json --preserveSymlinks` | 0 | OK: confirma que o TS2883 é do ambiente da cópia, não do código |
| Lint | `npm run lint` | 0 | OK |
| Build local | `npm run build` | 0 | OK (`dist/` só na cópia temporária) |

Suítes do escopo, rodadas isoladamente (todas exit 0): `experiences` 6/6, `experiences-http` 10/10, `queue-withdrawal` 35/35, `participant-queue-http` 17/17. Bridge: `call-next` 50/50, `staff-call-publication` 11/11, `staff-entry-call` 17/17, `staff-http` 11/11, `staff-entry-http` 5/5, `mutation-session-http` 54/54 = **148/148**, o mesmo total do documento da bridge.

Esses números estabelecem a **linha de base** da PARTICIPANTE-02. Os 1.401 do backend incluem os testes da bridge e não devem ser somados aos 2.800 históricos da STAFF-05.

**Reprodução do G1.** Teste temporário `zz_g1_aviso_obsoleto.test.cjs` (criado só na cópia; não faz parte do repositório nem do patch), no mesmo padrão de mocks de `autoQueueSync.test.cjs:1547`. Sequência: entrar na fila (confirmado) → polling traz a chamada → polling traz `currentQueueEntry: null` (conclusão pelo Staff). As verificações intermediárias passam: aviso oculto com a entrada presente, "Chegou sua vez!" exibido, entrada nula. **A última falha na base:** o nó `arena-queue-notice` volta a exibir "Entrada na fila confirmada pelo servidor.". Defeito confirmado.

**Correção candidata validada (cópia separada, não aplicada ao repositório).** Uma linha: `setNotice(null)` no ramo de sucesso de `syncSilent` (`RealArenaScreen.js`, após `:248`), espelhando o que `refresh` já faz em `:178`. Sem novo hook e sem mudar a ordem dos `useState`. Resultado: reprodução do G1 + `autoQueueSync`, `participante02aFilaVisual`, `participante02aEventHeader`, `homeFlow`, `homeReturnEvaluation` e `participationActionScreens` = **100/100**, exit 0. A mesma seleção sem a correção (e sem a reprodução) dá 99/99. A suíte completa do App com a correção não foi executada; deve rodar quando a correção entrar no Bloco B.

**Não executado:** integração PostgreSQL (não há PostgreSQL no Mac, e exige autorização por campanha), testes em aparelho físico, push e build nativo.
