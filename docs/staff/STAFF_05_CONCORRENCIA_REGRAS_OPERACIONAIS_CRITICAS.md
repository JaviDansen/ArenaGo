# ArenaGo — STAFF-05 | Concorrência e regras operacionais críticas

**Estado em 02/12/2026:** validação automatizada e PostgreSQL aprovados; homologação manual reportada pelo responsável como 5/5 aprovada. O encerramento acadêmico da STAFF-05 está concluído no escopo definido; a situação de commit/push é registrada na seção 19. Permanecem para STAFF-06 as verificações físicas complementares ali delimitadas. As seções anteriores preservam o histórico das tentativas e correções.

## 1. Objetivo e escopo

Verificar e corrigir pontualmente a corretude das operações Staff sob concorrência de múltiplos operadores, estações compartilhando a mesma fila FIFO, alterações de disponibilidade, cortes temporais, encerramentos, revogação de autorização e instabilidade de rede/armazenamento. O backend permanece autoridade única sobre ordem, estados, horários, permissões e resultados. Fora de escopo: STAFF-06, arquitetura C2, recuperação automática/excepcional da HOMOL-05, novas migrations, `SKIP LOCKED`, lock global ou redesenho de autenticação/UI.

## 2. Estado inicial do repositório

- **Branch de trabalho:** `feature/staff-05-concorrencia`, criada a partir de `origin/develop` (`22215f2166ff2e5c04bcd50a158f4051cd2e9f5b`, integração das STAFF-03 e STAFF-04), com working tree inicialmente limpo.
- **Branch anterior do Staff:** `feature/staff-operacional-v2` (`96ef4ba38c11d8a7fe7fbad8c96665d51a870219`), árvore idêntica à `develop` na abertura da task.
- Resultados históricos anteriores (App 1.109, Backend 1.353 etc.) **não** validam as alterações da STAFF-05.

## 3. Regras de negócio aplicáveis

Preservadas integralmente: **D01, D04, D05, D06, D07, D09** e complementos **C-01, C-02, C-03, C-08, C-11, C-12, C-14, C-15** ([Panorama §3.5–3.6](../geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md)). Não foi criada segunda transição administrativa sobre encerramento controlado já iniciado (mantido comportamento vigente `409 EVENT_ALREADY_CLOSED`).

## 4. Implementações existentes (confirmadas por inspeção estática)

- **Estações e atendimento:** `events FOR SHARE → experiences FOR UPDATE → stations FOR UPDATE → participations / queue_entries / service_sessions FOR UPDATE`; FIFO estrito sem `SKIP LOCKED`; relógio `clock_timestamp()` avaliado no comando SQL decisivo pós-locks; idempotência transacional por namespace/fingerprint; revalidação de sessão/papel antes do `COMMIT`.
- **Controle de Entrada e D06:** `events FOR UPDATE → participations waiting FOR UPDATE → external_entry_calls FOR UPDATE`; índices únicos parciais (`uq_external_calls_pending_event`, `uq_external_calls_pending_participation`) e triggers imutáveis/diferidos da migration `0008`.
- **Encerramentos:** `AdminCloseService` e `EventClosureService` com locks ordenados e execução idempotente.
- **App:** isolamento por conta/sessão/evento/estação/epoch/revision; nenhuma seleção local de participante (`call-next` envia `{}`); bloqueio conservador de `dispatching` preservado (HOMOL-05).

## 5. Correções implementadas (5 iniciais + 3 complementares)

| ID | Prioridade | Problema identificado | Solução implementada | Arquivo |
|---|---|---|---|---|
| `STAFF05-BUG-01` | P0 | `setExternalQueueEnabledWithTx` truncava `arena_entered_at` em ms enquanto `called_at`/`joined_at` guardam microssegundos; chamada + desativação D06 no mesmo ms violava `ck_external_calls_resolution` (`resolved_at >= called_at`) gerando HTTP 500. | Preservada a precisão exata em microssegundos (`updated_at=d.at` com `clock_timestamp()`, sem truncar nem arredondar para cima ou introduzir tolerância artificial) copiada em `participations.arena_entered_at = (SELECT updated_at FROM events ...)`. | [participations.service.ts](../../backend/src/participations/participations.service.ts) |
| `STAFF05-LOCK-01` | P1 | `ParticipationLifecycleService.write` reservava `idempotency_operations` (lock `FOR KEY SHARE` em `users`) **antes** de `events FOR UPDATE`, em ordem inversa à de `createParticipation` e `AdminRoleManagementService` (`events FOR UPDATE → users`). | Movido `SELECT id FROM events WHERE id=... FOR UPDATE` para **antes** de `reserveIdempotencyOperationWithTx`, alinhando integralmente ao protocolo de ordem global de locks. | [participation-lifecycle.service.ts](../../backend/src/participations/participation-lifecycle.service.ts) |
| `STAFF05-APP-01` | P1 | `StationConfirmModal` permanecia aberto com estado obsoleto quando outro operador resolvia/substituía a chamada, quando o evento encerrava ou quando a leitura ficava `stale`. | Efeito de invalidação fecha automaticamente o modal, exibe aviso de estado alterado (`feedback: { kind: 'blocked' }`), não envia mutação e relê o estado oficial. | [StaffStationOperationalScreen.js](../../app/screens/staff/StaffStationOperationalScreen.js) |
| `STAFF05-APP-02` | P1 | Leitura `/operational-state` já em voo ao abrir o modal podia marcar `stale` com polling pausado, deixando `"CONFIRMAR OPERAÇÃO"` sem ação. | `open()` incrementa `generation.current`/`pollSeq.current` e zera `pollingFlight.current`, descartando leituras anteriores ao modal. | [StaffStationOperationalScreen.js](../../app/screens/staff/StaffStationOperationalScreen.js) |
| `STAFF05-APP-03` | P2 | `effectiveAvailability` priorizava `view.data.availability` antigo em vez de `station.availability === 'unavailable'` atualizado pelo polling de `/stations`. | `effectiveAvailability` prioriza `station.availability === 'unavailable'`. | [StaffStationOperationalScreen.js](../../app/screens/staff/StaffStationOperationalScreen.js) |
| `STAFF05-APP-04` *(1.1)* | P2 | Quando `/stations` retornava `200` válido sem a estação selecionada, `activeStationMetaRef` preservava os metadados antigos e impedia desmontar a subtela. | Limpa `activeStationMetaRef.current = null` quando `ready && stationError !== 'stale' && experienceError !== 'stale' && (!station || !stationExperience)`, exibindo `'Estação indisponível'` sem confundir falhas `stale` (503/rede) com remoção. | [StaffEventsNavigator.js](../../app/screens/staff/StaffEventsNavigator.js) |
| `STAFF05-APP-05` *(1.2)* | P2 | `evaluateEntryDialog` não invalidava o modal do Controle de Entrada quando `event.effectivePhase === 'closed'`. | `evaluateEntryDialog`, `disabled`, `runDirect` e `open()` passam a bloquear novas mutações em `effectivePhase === 'closed'`, preservando leitura, auto-reconhecimento e margem residual temporal legítima (`status = 'open'` após `officialEndsAt`, distinta de `closing`). | [StaffEntryControlRealScreen.js](../../app/screens/staff/StaffEntryControlRealScreen.js) |
| `STAFF05-APP-06` *(1.3)* | P2 | Precondição `fetchStaffStations` com HTTP `404` não acionava `onAuthError` imediato na guarda paralela. | `createPreconditionAuthGuard` aceita `{ treatNotFoundAsDenied: true }` especificamente nas chamadas a `fetchStaffStations`, acionando `onAuthError('denied')` imediato e mantendo `503`/rede como erro transitório. | [staffOperationsService.js](../../app/services/staffOperationsService.js) |

### Análise de ordem de locks após `STAFF05-LOCK-01`

| Operação | Ordem anterior | Ordem atual | Recursos compartilhados |
|---|---|---|---|
| `ParticipationLifecycleService.write` (`cancel` / `finish`) | `users (FOR KEY SHARE via reserve)` → `events (FOR UPDATE)` → `experiences` → `stations` → `participations` → `queue_entries` → `service_sessions` | **`events (FOR UPDATE)` → `users (KEY SHARE / FOR SHARE)`** → `experiences` → `stations` → `participations` → `queue_entries` → `service_sessions` | `events`, `users`, `experiences`, `stations`, `participations`, `queue_entries`, `service_sessions` |
| `ParticipationsService.createParticipation` / `AdminRoleManagementService` / escritores Staff (`CallNext`, `Complete`, `Absent`, `StaffEntryCall`, `AdminClose`) | `events (FOR UPDATE / FOR SHARE)` → recursos do domínio → `users` | Inalterada (`events` sempre antes de `users`) | `events`, `users` |

A reordenação elimina o ciclo cruzado (`users → events` vs `events → users`) mantendo integralmente a atomicidade transacional, FIFO, idempotência e revalidação de autorização até `COMMIT`. (Ajustada a asserção de ordem em [participation-lifecycle.test.ts](../../backend/test/unit/participation-lifecycle.test.ts) de `reserve < event` para `event < reserve`.)

## 6. Testes comportamentais e transacionais preparados

- **App (comportamentais com harness real e `react-test-renderer`):**
  - [staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs): 3 novas suítes cobrindo resolução/substituição concorrente de chamada com modal aberto, alteração de disponibilidade para `INDISPONÍVEL`, descarte de polling `503` em voo recuperando `"CONFIRMAR OPERAÇÃO"`, `404` em `/stations` acionando `onAccessDenied` imediato (0 POSTs) e `503` temporário preservando estação/acesso.
  - [staffEntryControlScreen.test.cjs](../../app/tests/staffEntryControlScreen.test.cjs): suíte cobrindo margem residual temporal (`status = 'open'` após corte oficial) separada do bloqueio de novas mutações em `effectivePhase === 'closed'` (`0 POSTs`).
  - [staffEventDiscovery.test.cjs](../../app/tests/staffEventDiscovery.test.cjs): suíte cobrindo estação mantida sob `503` (`stale`) e desmontada para `'Estação indisponível'` sob `200` oficial sem a estação.
- **Backend unitários:**
  - [staff-entry.test.ts](../../backend/test/unit/staff-entry.test.ts): regressão SQL `STAFF-05 BUG-01` validando `updated_at=d.at` sem `date_trunc` e `arena_entered_at` copiado de `events.updated_at`.
  - [participation-lifecycle.test.ts](../../backend/test/unit/participation-lifecycle.test.ts): ordem `events FOR UPDATE → reserveIdempotencyOperationWithTx → participations`.
- **Backend integração PostgreSQL dedicada (preparada — NÃO executada):**
  - [staff05-concurrency.integration.test.ts](../../backend/test/integration/staff05-concurrency.integration.test.ts): exercita com duas conexões concorrentes independentes (`Pool`) os 8 cenários prioritários (2 estações com ≥2 e 1 esperando, 2 chamadas na mesma estação, 2 chamadas na Entrada, resoluções terminais concorrentes Estação + Entrada, chamada vs disponibilidade, ciclo de vida `finish` vs `complete` sem deadlock, `D06` vs `call-next`, e revalidação `clock_timestamp()` após espera de lock).

## 7. Especificação do ambiente PostgreSQL dedicado (aguardando autorização)

| Parâmetro | Especificação obrigatória |
|---|---|
| **Destino proposto** | PostgreSQL local `127.0.0.1:55432` |
| **Nome do banco de testes** | `arenago_staff_homolog_20261111` (**não** usar `arenago_events_test`, pois registros de `external_entry_calls` são imutáveis após `COMMIT` pelos triggers da migration `0008` e inviabilizariam o preflight vazio das suítes Admin) |
| **Role / credencial** | `arenago_staff_homolog` (fornecida de forma segura pelo responsável no momento da execução, nunca registrada em logs/código) |
| **Isolamento** | Dados sintéticos criados por UUID aleatório exclusivo de execução |
| **Preparação e limpeza** | Exige migrations `0001`–`0008` já aplicadas (sem executar migrations/seeds na suíte). `after()` remove exclusivamente pelos UUIDs da execução as linhas mutáveis sem tocar registros históricos nem emitir `TRUNCATE`/`DROP` ou `DELETE` em `external_entry_calls` |
| **Guardas** | Exige `NODE_ENV=test`, `STAFF05_POSTGRES_CONCURRENCY_TEST=authorized-local`, `assertSafeStaffEntryCallsSchemaDatabase`, igualdade estrita de `DATABASE_URL`, `DATABASE_DIRECT_URL` e `EVENTS_TEST_DATABASE_URL`, sem parâmetros de redirecionamento e conferência de `current_database()` e `inet_server_port()` |

## 8. Matriz de cobertura (Blocos A–E)

| Cenário | Unitários / HTTP Simulados | PostgreSQL dedicado | Homologação Física (2 aparelhos) | Estado atual / Pendência |
|---|---|---|---|---|
| **A01–A08** (Estações FIFO, concorrência, duplicidade, indisponível, entre experiências) | Cobertos (`call-next`, `staff-http`, App) | `call-next.integration` + `staff05-concurrency` cenários 1, 2 e 5 | Roteiro Seção 10 (itens 1–2) | Execução automatizada e física pendentes |
| **A09–A13** (Resoluções concorrentes e participante) | Cobertos (`complete`, `absent`, `staff-called-removal`, `staffStationOperational`) | `complete/absent.integration` + `staff05-concurrency` cenários 4 e 6 | Roteiro Seção 10 (item 3) | Execução automatizada e física pendentes |
| **A.4** (Disponibilidade da estação) | Coberto (`station-availability`, `staffStationOperational`) | `station-availability-http.integration` + `staff05-concurrency` cenário 5 | Roteiro Seção 10 | Execução automatizada pendente |
| **B01–B08** (Controle de Entrada `callId` e resoluções) | Cobertos (`staff-entry-call`, `staff-entry-http`, App) | `external-entry-calls-schema` + `staff05-concurrency` cenários 3 e 4 | Roteiro Seção 10 (item 5) | Execução automatizada e física pendentes |
| **B.2 & B.3 / D06** (Ausência antes/pós corte, alternância fila externa) | Cobertos (`staff-entry` + regressão `BUG-01`) | `external-queue.integration`, `admin-external-queue` + `staff05-concurrency` cenário 7 | Roteiro Seção 10 (itens 7–8) | Correção `BUG-01` pendente de execução |
| **C01–C10, C.2–C.4** (Cortes, margem residual/zero, encerramentos) | Cobertos (`event-availability`, `event-closure`, `admin-close`) | `event-closure`, `admin-close-http` + `staff05-concurrency` cenário 8 | Roteiro Seção 10 (itens 9–10) | Execução automatizada e física pendentes |
| **D01–D08 e D.2** (Autorização, sessão, troca contexto, modal obsoleto) | Cobertos (`mutation-session`, App: `1.1`, `1.2`, `1.3`, `APP-01/02/03`) | `staff-http`, `mutation-session.integration` | Roteiro Seção 10 (itens 4 e 6) | Novos testes comportamentais App aguardando execução |
| **E** (Idempotência, duplo toque, offline/reconexão, HOMOL-05 conservadora) | Cobertos (`staffEntryControl`, `staffOperationsService.integration`, `roleRoutingIntegration`) | Coberto nos serviços via `staff05-concurrency` | Roteiro Seção 10 (item 11) | Execução automatizada e física pendentes |

## 9. Verificações estáticas executadas vs. validações aguardando autorização

### 9.1 Verificações estáticas realizadas nesta rodada
- Validação sintática (`node --check`) dos arquivos `.cjs` alterados.
- Parse AST (`@babel/parser`, JSX/ESM) de `StaffStationOperationalScreen.js`, `StaffEntryControlRealScreen.js`, `StaffEventsNavigator.js` e `staffOperationsService.js`.
- `git diff --check -- app backend docs`.
- Validação do patch incremental [qa-evidence/STAFF-05-changes.diff](../../qa-evidence/STAFF-05-changes.diff) via `git apply --stat` e `git apply --check --reverse`.

### 9.2 Comandos automatizados pendentes de autorização do responsável

Nenhum teste automatizado, lint, typecheck, build ou comando PostgreSQL foi executado nesta rodada (conformidade com `AGENTS.md`). Após confirmação do agente autorizado pelo responsável (`NODE_ENV=test`):

```powershell
Push-Location app
node --test tests/staffStationOperational.test.cjs tests/staffEntryControlScreen.test.cjs tests/staffEventDiscovery.test.cjs tests/staffEntryControl.test.cjs tests/staffOperationsService.integration.test.cjs tests/roleRoutingIntegration.test.cjs
npm test
Pop-Location

Push-Location backend
npx tsx --test test/unit/staff-entry.test.ts test/unit/participation-lifecycle.test.ts test/unit/staff-entry-call.test.ts test/unit/external-queue.test.ts test/unit/admin-external-queue.test.ts
npm run typecheck:test
npm run lint
npm run build
npm test
Pop-Location
```

*(E, após autorização expressa para o banco local `127.0.0.1:55432/arenago_staff_homolog_20261111` com `STAFF05_POSTGRES_CONCURRENCY_TEST=authorized-local` e as 3 URLs idênticas configuradas de forma segura no processo:)*

```powershell
Push-Location backend
./node_modules/.bin/tsx.cmd --tsconfig tsconfig.test.json --test --test-concurrency=1 test/integration/staff05-concurrency.integration.test.ts
Pop-Location
```

## 10. Homologação manual prioritária (roteiro para Kaled — não executado)

Pré-requisitos: dois aparelhos, duas contas Staff distintas autorizadas no mesmo evento sintético, experiência com duas estações, participantes de teste, backend de homologação autorizado.

1. Duas estações chamando simultaneamente (com ≥2 e com 1 aguardando).
2. Dois operadores tentando chamar na mesma estação.
3. Dois operadores resolvendo o mesmo atendimento.
4. Modal obsoleto: Operador A abre `"Concluir experiência"`; Operador B resolve e chama o próximo -> modal de A fecha automaticamente com aviso e zero mutação, e Estação exibe o estado atualizado (repetir para evento encerrado fechando modal na Entrada e remoção da estação).
5. Chamadas simultâneas e resoluções concorrentes no Controle de Entrada.
6. Revogação de autorização Staff com tela operacional/modal aberto.
7. Ausência externa e interna antes e após o corte oficial.
8. Desativação D06 com participantes aguardando e com chamada externa pendente.
9. Encerramento imediato com chamadas pendentes.
10. Encerramento controlado (preservação interna até o limite, recusa de segunda antecipação).
11. Perda temporária de rede e retomada do aplicativo sem reenvio de `dispatching`.

## 11. Limitações, backlog e parecer final

- **Limitações técnicas:** testes automatizados e suíte PostgreSQL ainda não executados aguardando autorização; ausência de falha em execução isolada não prova exaustivamente todos os entrelaçamentos possíveis em carga; homologação física com dois aparelhos pendente.
- **Backlog já aceito (fora de escopo):** HOMOL-02 física, HOMOL-05 definitiva, arquitetura C2, divergência histórica de 2ª antecipação em encerramento controlado.
- **Parecer final:** **NO-GO provisório** para integração à `develop` até execução e aprovação das suítes automatizadas, dos checks do Backend e da campanha PostgreSQL dedicada mediante sua autorização.

---

## 12. Auditoria Independente — Rodada 1 (R1)

Auditoria realizada sobre o commit `116f3038bb6b93ab1150bf3c7ebce7c98cb7d994` da branch `feature/staff-05-concorrencia` (base `22215f2166ff2e5c04bcd50a158f4051cd2e9f5b`). Evidência incremental separada em [qa-evidence/STAFF-05-audit-R1.diff](../../qa-evidence/STAFF-05-audit-R1.diff), preservando intacto [qa-evidence/STAFF-05-changes.diff](../../qa-evidence/STAFF-05-changes.diff).

| Achado | Prioridade | Resolução efetiva aplicada | Testes correspondentes preparados |
|---|---|---|---|
| `STAFF05-AUD-01` | P1 | Removida a invalidação de `generation`/`pollSeq` em `open()` de [StaffStationOperationalScreen.js](../../app/screens/staff/StaffStationOperationalScreen.js); falhas transitórias em voo com modal aberto não marcam `stale`, preservando `401`/`403`/`404` relevantes e a regressão existente (`618–658`). | [staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs) (`STAFF-05 AUD-01 & AUD-06` + linhas `618–658` intactas) |
| `STAFF05-AUD-02` | P1 | `useEffect` de invalidação do modal em [StaffStationOperationalScreen.js](../../app/screens/staff/StaffStationOperationalScreen.js) guarda `openedDashboardPending` e só invalida via `/stations` quando há mudança posterior à abertura, evitando derrubar modal legítimo por painel atrasado com `null`. | [staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs) (`STAFF-05 AUD-02`) |
| `STAFF05-AUD-03` | P2 | Estado `stationAvailabilityOverride` + `effectiveAvailability` unificados em [StaffStationOperationalScreen.js](../../app/screens/staff/StaffStationOperationalScreen.js) para cabeçalho, `callDisabled`, hints e `dispatch()`, disparando `refresh(true)` quando volta a `'available'`. | [staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs) (`STAFF-05 AUD-03 & AUD-04`) |
| `STAFF05-AUD-04` | P2 | Adicionado `eventClosed` (`effectivePhase === 'closed' \|\| status === 'closed'`) em `disabled`/`runDirect`/`open()` de [StaffEntryControlRealScreen.js](../../app/screens/staff/StaffEntryControlRealScreen.js) e em `blocked`/`dispatch()` de [StaffStationOperationalScreen.js](../../app/screens/staff/StaffStationOperationalScreen.js), preservando leitura e recuperação local. | [staffEntryControlScreen.test.cjs](../../app/tests/staffEntryControlScreen.test.cjs) (`STAFF-05 AUD-04/AUD-05`), [staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs) |
| `STAFF05-AUD-05` | P1 | Corrigida a fixture em [staffEntryControlScreen.test.cjs](../../app/tests/staffEntryControlScreen.test.cjs) para separar margem residual temporal (`status = 'open'` pós-corte) de encerramento administrativo/efetivo (`closing`/`closed`), mantendo o contrato do backend inalterado. | [staffEntryControlScreen.test.cjs](../../app/tests/staffEntryControlScreen.test.cjs) (`STAFF-05 AUD-04/AUD-05`) |
| `STAFF05-AUD-06` | P1 | Atualizada a resposta de conclusão simulada em [staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs) com todos os campos exigidos por `parseCompletedSession`, leitura pós-mutação (`pending: null`) e combinações válidas de disponibilidade/atendimento. | [staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs) (`STAFF-05 AUD-01 & AUD-06`) |
| `STAFF05-AUD-07` | P1 | Corrigido PG5 em [staff05-concurrency.integration.test.ts](../../backend/test/integration/staff05-concurrency.integration.test.ts): `userId`, `'station_has_pending_call'`, `'changed'` e conferência persistida de `stations` e `service_sessions`. | `STAFF-05 PG 5` (não executado) |
| `STAFF05-AUD-08` | P1 | Adicionada criação prévia de experiência/estação disponível em PG3, PG4b e PG7 em [staff05-concurrency.integration.test.ts](../../backend/test/integration/staff05-concurrency.integration.test.ts). | `STAFF-05 PG 3`, `PG 4b`, `PG 7` (não executados) |
| `STAFF05-AUD-09` | P1 | Corrigido PG8 em [staff05-concurrency.integration.test.ts](../../backend/test/integration/staff05-concurrency.integration.test.ts): janela `official_ends_at` válida para `ck_events_time`, observação de espera em `pg_locks`, espera determinística até `clock_timestamp() >= operational_deadline_at`, asserção `event_operation_ended` e conferência de `0` mutações persistidas. | `STAFF-05 PG 8` (não executado) |
| `STAFF05-AUD-10` | P1 | Corrigido PG4a (aceita qualquer vencedor terminal legítimo `completed`/`absent`/`removed` + 2 `service_not_pending`) e PG4b (valida exatamente 2 rejeições `ENTRY_CALL_NOT_PENDING` e estados finais em `external_entry_calls`/`participations`). | `STAFF-05 PG 4` (não executado) |
| `STAFF05-AUD-11` | P1 | Ampliado PG6 em [staff05-concurrency.integration.test.ts](../../backend/test/integration/staff05-concurrency.integration.test.ts) para usar caminhos autenticados (`finishAuthenticated` vs `completeAuthenticated`) e subcenário dedicado exercitando `events FOR UPDATE` vs `users FOR UPDATE` + `finishAuthenticated` sem deadlock (`40P01`). | `STAFF-05 PG 6` (não executado) |
| `STAFF05-AUD-12` | P2 | Reforçado PG7 em [staff05-concurrency.integration.test.ts](../../backend/test/integration/staff05-concurrency.integration.test.ts) para validar em SQL `c.resolved_at >= c.called_at`, `p.arena_entered_at = c.resolved_at`, `releasedCount === 2`, todos `active` e `0` pendentes. | `STAFF-05 PG 7` (não executado) |
| **Compatibilidade `test:integration`** | P1 | Adicionado skip automático seguro em [staff05-concurrency.integration.test.ts](../../backend/test/integration/staff05-concurrency.integration.test.ts) quando `STAFF05_POSTGRES_CONCURRENCY_TEST` estiver ausente, sem afrouxar guardas quando definido. | [staff05-concurrency.integration.test.ts](../../backend/test/integration/staff05-concurrency.integration.test.ts) (não executado) |

*(Observação: após o responsável confirmar ou criar um banco PostgreSQL local dedicado e descartável para esta campanha, nenhuma escrita foi executada em banco nesta etapa; o conjunto completo aguarda autorização de execução automatizada e confirmação do destino dedicado.)*

## 13. Integração e correções R2 — 02/12/2026

### 13.1 Integração

HEAD Staff anterior `04dc82189e1af3c068442621cd62c26ae3d5fbb8`; develop incorporada `5a9dc6af62f702521244f2e6274dc627bd2a7d9d`. Merge autorizado `f9b75fbab14c276803243c84420b506a9a756336`, por ort, sem conflitos. A branch Admin permanece em `35b196647f847a58b7a135877980efe567f297bf`.

O merge foi concluído antes das correções. A composição de participations.service.ts preserva admissão idempotente, lookup/abandono e precisão D06. httpClient.js, join-idempotency.ts e participant-admission.controller.ts correspondem à develop incorporada. A ordem evento antes da reserva no ciclo de vida permanece. As correções R2 ficam sem staging e sem commit.

### 13.2 Correções e cobertura preparada

| Achado | Alteração |
|---|---|
| R2-01 | PG7 valida o DTO público de setEnabled, eventId, false, releasedCount=2 e changedAt válido, sem kind. Mantém todas as verificações SQL de liberação, cancelamento da chamada, motivo, ausência de pending e igualdade temporal exata. |
| R2-02 | Mudança de disponibilidade invalida leituras operacionais anteriores. Divergência do painel com modal solicita leitura operacional nova e bloqueia confirmação por ref e botão. A leitura confirmada preserva o modal legítimo ou invalida o alvo resolvido/substituído. Callbacks antigos perdem elegibilidade. 401/403 revogam e 404 utiliza a verificação existente. Falha transitória mantém confirmação bloqueada até cancelar e atualizar. |
| R2-03 | PG6b fixa a conexão concorrente e observa pg_blocking_pids para os dois PIDs antes do lock users. Na ordem antiga, a reserva segura KEY SHARE e esse lock fecha o ciclo; na corrigida, users está livre. Captura imediata de rejeições, rollback antes de drenar promises e liberação das conexões preservam erros relevantes. |
| R2-04 | PG8 prepara todas as entidades e conexões antes da janela de cinco segundos. Exige observar a conexão exata bloqueada ainda dentro do prazo e comprovar vencimento no relógio PostgreSQL antes de liberar o lock. Preserva event_operation_ended, zero sessões e entrada waiting. |

Arquivos R2: StaffStationOperationalScreen.js, StaffStationSections.js, staffStationOperational.test.cjs, staff05-concurrency.integration.test.ts e este documento. O componente compartilhado recebeu somente o estado opcional verifying do modal, com mensagem e botão desabilitado.

Oito regressões App novas usam promises controladas para resposta operacional antiga, retorno à disponibilidade, confirmação bloqueada na verificação, manutenção do modal legítimo, resolução/substituição, callback antigo, erro 503 e recusas 401/403/404. As regressões anteriores permanecem.

PG7 verifica as invariantes no banco, mas não garante falha da implementação antiga em toda execução: dois instantes reais podem cair em milissegundos distintos. A regressão unitária BUG-01 verifica deterministicamente o SQL sem date_trunc e a cópia direta de updated_at. As duas coberturas se complementam.

### 13.3 Compatibilidade e cobertura cruzada reutilizada

- Admissão versus D06 nas duas ordens: cenário E05 de ingresso concorrente em external-queue.integration.test.ts, incluindo ausência de waiting após desligamento.
- Lookup/abandono versus ingresso concluído: participant-admission-intents.test.ts, testes HTTP e integração correspondente, inclusive concorrência da mesma chave e eventos distintos.
- Cancelamento/finalização versus resolução Staff: unitários do ciclo de vida e PG6a autenticado.
- Revogação de sessão/concessão: mutation-session-http.test.ts, staff-http.test.ts e cenários App de autorização.
- Respostas tardias: regressões R2 e regressões existentes do ingresso/cliente HTTP do Participante.

As integrações E05 e de admissão possuem guardas e destinos próprios. Sua execução requer autorização específica e não está incluída automaticamente na campanha física STAFF-05.

### 13.4 Roteiro da próxima validação

Executar com Luna Medium após inspeção de scripts, confirmação de branch e NODE_ENV=test. Isolar URLs e dotenv nos unitários sem imprimir segredos. O harness App depende de Babel em app/node_modules e React/react-test-renderer em qa/regression/node_modules. Não aceitar skips por dependências ausentes nem instalar pacotes automaticamente.

Em app/, executar os comandos individualmente:

```powershell
$env:NODE_ENV = 'test'
node --test tests/staffStationOperational.test.cjs
node --test tests/staffEntryControlScreen.test.cjs
node --test tests/staffEventDiscovery.test.cjs
node --test tests/staffEntryControl.test.cjs
node --test tests/staffOperationsService.integration.test.cjs
node --test tests/roleRoutingIntegration.test.cjs
node --test tests/participante01Revisao02.test.cjs
node --test tests/participante01Revisao03.test.cjs
```

Em backend/, com ambiente isolado:

```powershell
node_modules/.bin/tsx.cmd --test test/unit/staff-entry.test.ts test/unit/participation-lifecycle.test.ts test/unit/staff-entry-call.test.ts test/unit/external-queue.test.ts test/unit/admin-external-queue.test.ts test/unit/participant-admission-intents.test.ts test/unit/participant-admission-intents-http.test.ts test/unit/mutation-session-http.test.ts test/unit/staff-http.test.ts
node_modules/.bin/tsc.cmd --project tsconfig.json --noEmit --incremental false
npm.cmd run typecheck:test
npm.cmd run lint
npm.cmd run build
npm.cmd test
```

Depois, npm.cmd test em app/ e npm.cmd test em qa/regression/. Interromper ampliação na primeira falha. Usar app/ para resolução correta dos plugins Babel. Registrar resultados reais, duração, exit e contagens. Nenhum desses comandos foi executado nesta rodada.

### 13.5 Campanha PostgreSQL pendente

Destino recomendado condicionado à autorização e isolamento: 127.0.0.1:55432/arenago_staff_homolog_20261111, role apropriada e três URLs idênticas fornecidas seguramente. Não foi consultada sua disponibilidade. Confirmar identidade autenticada, migrations 0001–0008 no journal, triggers da 0008 habilitadas, constraints/índices e inventário dos dados preexistentes. O to_regclass da fixture não substitui o preflight.

Sem opt-in, o arquivo usa skip. Qualquer valor definido exige authorized-local, NODE_ENV=test, destino exato e URLs idênticas sem redirecionamento. Pools têm connectionTimeoutMillis, statement_timeout e lock_timeout. PG6b/PG8 usam conexão fixa, observação limitada e captura imediata das promises; rollback precede a drenagem e a liberação.

```powershell
# Em backend/, SOMENTE após autorização física e preflight:
$env:NODE_ENV = 'test'
$env:STAFF05_POSTGRES_CONCURRENCY_TEST = 'authorized-local'
node_modules/.bin/tsx.cmd --tsconfig tsconfig.test.json --test --test-concurrency=1 test/integration/staff05-concurrency.integration.test.ts
```

Nenhuma migration ou seed integra esse comando. A limpeza remove somente UUIDs próprios dos grupos sem chamadas externas. Cenários externos deixam chamadas imutáveis e dependências sintéticas; registrar os resíduos por execução no destino dedicado. Não excluir chamadas históricas, remover triggers ou efetuar limpeza global. Preparação adicional do banco exige autorização separada.

## 14. Campanha automatizada pós-R2 — 02/12/2026

Executor autorizado pelo responsável: GPT-6 Luna Medium. Execução feita pelo Codex após conferência da branch `feature/staff-05-concorrencia`, HEAD `f9b75fbab14c276803243c84420b506a9a756336`, working tree R2 esperado e índice vazio. `NODE_ENV=test` foi usado nos testes. Nenhum arquivo de produção ou teste foi alterado pela campanha; não houve staging, publicação Git, migration, seed ou conexão ao PostgreSQL.

### 14.1 Suítes focadas do App

Os comandos foram executados individualmente dentro de `app/`:

| Comando | Exit | Aprovados | Falhos | Ignorados | Cancelados | Duração externa | Resultado relevante |
|---|---:|---:|---:|---:|---:|---:|---|
| `node --test tests/staffStationOperational.test.cjs` | 1 | 26 | 8 | 0 | 0 | 31,204 ms | Oito falhas: uma asserção anterior à R2 não encontrou `Sem atendimento pendente` após o feedback de conclusão; os sete cenários R2 expiraram aguardando a leitura `/operational-state` (`waitForSignal`, linha 46; acionamento esperado na linha 2769). |
| `node --test tests/staffEntryControlScreen.test.cjs` | 1 | 19 | 1 | 0 | 0 | 5,420 ms | `STAFF-05 AUD-04/AUD-05`, linha 1893: o harness esperava um único handler `Marcar ausência`, mas encontrou zero após a atualização simulada. |
| `node --test tests/staffEventDiscovery.test.cjs` | 1 | 15 | 1 | 0 | 0 | 3,329 ms | `STAFF-05 1.1`, linha 1697: não apareceu o texto esperado `Estação Estação 01` após selecionar a estação. |
| `node --test tests/staffOperationsService.integration.test.cjs` | 0 | 69 | 0 | 0 | 0 | 1,520 ms | Aprovada. |
| `node --test tests/staffEntryControl.test.cjs` | 0 | 43 | 0 | 0 | 0 | 1,077 ms | Aprovada. |
| `node --test tests/roleRoutingIntegration.test.cjs` | 0 | 104 | 0 | 0 | 0 | 64,426 ms | Aprovada; inclui integração Admin/Staff. |
| `node --test tests/participante01Revisao02.test.cjs` | 0 | 24 | 0 | 0 | 0 | 1,355 ms | Aprovada. |
| `node --test tests/participante01Revisao03.test.cjs` | 0 | 52 | 0 | 0 | 0 | 635 ms | Aprovada. |

Consolidado sem duplicar execuções: 362 testes, 352 aprovados, 10 falhos, 0 ignorados e 0 cancelados. As três falhas funcionais do App permanecem sem correção nesta campanha. Nos sete novos casos R2, o sinal de início do GET esperado não foi observado; isso não comprova os resultados de resposta, autorização ou invalidação que vêm depois do GET.

Avisos do App: `react-test-renderer is deprecated`; avisos do React sobre componentes de tela chamados `default`; avisos de atualizações de estado fora de `act(...)`; e aviso de carregamento ESM de `staffOperationsService.js`. Não houve skips por dependência ausente.

### 14.2 Testes focados do Backend

Dentro de `backend/`, foi executado um comando `tsx --test --test-reporter=spec` com 17 arquivos unitários/HTTP existentes: `staff-entry`, `staff-entry-http`, `staff-entry-call`, `participation-lifecycle`, `participation-lifecycle-http`, `external-queue`, `admin-external-queue`, `admin-external-queue-http`, `call-next`, `complete`, `absent`, `station-availability`, `station-availability-http`, `participant-admission-intents`, `participant-admission-intents-http`, `mutation-session-http` e `staff-http` (todos com sufixo `.test.ts`). Exit 1, 9,237 ms: 327 contabilizados, 322 aprovados, 5 falhos, 0 ignorados e 0 cancelados.

Falhas observadas:

- `test/unit/external-queue.test.ts:84`: a asserção esperava `arena_entered_at = $2`; o SQL efetivo usa `(SELECT updated_at FROM events WHERE id = $2)`. A expectativa e o contrato precisam ser reconciliados pelo responsável/modelo de implementação; não foram modificados aqui.
- O runner reportou falha em nível de arquivo para `admin-external-queue-http.test.ts`, `participation-lifecycle-http.test.ts` e `station-availability-http.test.ts`. Cada um contém teste que cria o módulo Nest real, o qual importa `DatabaseModule`; `backend/src/database/database.module.ts` executa `pool.query("SELECT 1")` no `onModuleInit`. Para manter a proibição de acesso ao banco, as URLs do processo de teste foram substituídas por destino local sintético na porta 55439, sem listener. O reporter não exibiu a exceção interna desses três casos; eles não comprovam falha funcional no PostgreSQL nem aprovação das verificações de DI.
- `mutation-session-http.test.ts` também foi reportado como falha de arquivo no comando agregado, embora construa um módulo HTTP com providers simulados. Duas repetições diagnósticas com ambiente isolado mantiveram o erro genérico `test failed`, sem stack interno. Uma execução diagnóstica separada sem `DATABASE_URL` terminou com erro de configuração (`environment.ts:43`, variável obrigatória ausente); essa execução não integra a contagem da campanha e não caracteriza defeito funcional.

O arquivo `admin-external-queue-http.test.ts` foi repetido para recuperar detalhes do reporter, primeiro com `--test-reporter=spec` e depois `--test-reporter=tap`: em cada repetição, 7 aprovados e 1 falho (o arquivo de DI), sem ignorados/cancelados, exits 1; durações externas de 2,312 ms e 2,411 ms. Essas repetições são diagnósticas e não são adicionadas ao consolidado de 327.

O tipo de falha de `external-queue.test.ts` é contratual/asserção SQL. O grupo de falhas em nível de arquivo é de execução/configuração do harness sob a restrição de não conectar ao banco; a causa interna do caso `mutation-session-http` permanece indeterminada. Nenhum valor de credencial foi registrado ou exibido. Não foi acessado PostgreSQL real.

### 14.3 Typechecks, lint e build

Executados em `backend/`:

| Comando | Exit | Resultado | Duração externa |
|---|---:|---|---:|
| `node_modules/.bin/tsc.cmd --project tsconfig.json --noEmit --incremental false` | 0 | Typecheck de produção aprovado | 5,139 ms |
| `npm.cmd run typecheck:test` | 0 | Typecheck de testes aprovado, incluindo `staff05-concurrency.integration.test.ts` | 8,686 ms |
| `npm.cmd run lint` | 0 | ESLint aprovado | 7,026 ms |
| `npm.cmd run build` | 0 | Build local aprovado | 8,181 ms |

Esses resultados são checks de compilação/análise; não substituem os testes falhos nem executam a campanha física PostgreSQL.

### 14.4 Regressões não executadas e campanha física

As regressões completas do App, Backend e QA não foram iniciadas porque as suítes focadas falharam. Também não foi executado `npm run test:integration`, o teste `staff05-concurrency.integration.test.ts`, qualquer migration ou seed.

Levantamento local sem conexão: `psql`, `pg_ctl` e `initdb` não estão resolvidos no PATH; o serviço Windows `postgresql-x64-18` está em execução e a porta 55432 está em escuta. Isso não comprova a identidade do banco ou que seja dedicado/descartável. A porta e o nome são fixados na guarda da fixture em `127.0.0.1:55432/arenago_staff_homolog_20261111`; não usar a instância existente antes de autorização e preflight autenticado. Outro cluster descartável em porta diferente não passa na guarda atual. Não se deve parar, reconfigurar ou reutilizar o serviço existente nesta task.

Para campanha física futura, permanecem necessários autorização específica e preflight read-only autenticado confirmando host, porta, `current_database()`, URLs idênticas `DATABASE_URL`, `DATABASE_DIRECT_URL`, `EVENTS_TEST_DATABASE_URL`, migrations 0001–0008 aplicadas, inventário preexistente, constraints/índices e triggers habilitados da 0008. A fixture requer `NODE_ENV=test` e `STAFF05_POSTGRES_CONCURRENCY_TEST=authorized-local`; o comando, somente após essas confirmações, é o da seção 13.5.

Na migration 0008 devem ser verificados os seis triggers (`protect_external_entry_call`, `resolve_external_call_on_participation`, `check_external_call_integrity`, `check_external_call_participation`, `check_external_call_event`, `prevent_external_calls_truncate`), as constraints de estado/resolução e os três índices (`uq_external_calls_pending_event`, `uq_external_calls_pending_participation`, `ix_external_calls_participation_time`). A fixture contém oito cenários PG1–PG8. PG3, PG4 e PG7 criam chamadas externas sintéticas imutáveis; são esperadas três chamadas e seus registros dependentes (evento, participação/entrada, ator/sessão, idempotência/auditoria aplicáveis), preservados pelos triggers. A limpeza apaga somente UUIDs dos grupos sem chamadas externas; não há `DELETE` de `external_entry_calls`, `TRUNCATE` ou `DROP`. Confirmar o inventário antes e registrar os resíduos após uma execução autorizada.

### 14.5 Parecer desta campanha

- **Validação automatizada focada: REPROVADA/BLOQUEADA.** O App teve 10 falhas; o Backend teve 5 falhas, incluindo uma asserção de SQL. Typechecks, lint e build passaram.
- **Regressões completas App/Backend/QA: não executadas**, condicionadas à resolução das falhas focadas.
- **Campanha PostgreSQL: NO-GO nesta rodada**, sem autorização específica e com identidade do serviço atual não comprovada.
- **Homologação física: NO-GO.**
- **Integração definitiva na `develop`: NO-GO.** A STAFF-05 não está aprovada para integração final.

As evidências desta execução pertencem à campanha de validação pós-R2; os patches históricos permanecem preservados. Nenhuma correção foi feita automaticamente. A próxima ação deve corrigir/explicar as expectativas e fixtures falhas e substituir, nos testes HTTP, qualquer bootstrap que tente conexão real por provider controlado, sem enfraquecer contratos. Depois, repetir apenas as suítes afetadas antes de autorizar regressões completas.

### 13.6 Evidência e parecer

Os patches STAFF-05-changes.diff e STAFF-05-audit-R1.diff permanecem históricos intactos. STAFF-05-audit-R2.diff é incremental desde o merge f9b75fb, exclui o próprio patch e contém somente R2 e este registro.

Foram realizadas inspeções de contratos/diff, análise sintática AST e verificações Git/evidência. Testes, lint, typecheck, build e PostgreSQL permanecem sem execução nesta rodada. GO para a próxima campanha focada com Luna Medium; campanha física requer autorização própria. Integração definitiva e encerramento dependem das validações e da homologação.

Resultados estáticos efetivos: os quatro arquivos JS/CJS/TS alterados foram aceitos pelo parser AST; git diff --check em app/backend/docs, git apply --stat e git apply --reverse --check da evidência passaram. O índice ficou vazio após o merge. Os dois patches históricos têm blobs idênticos a 04dc821; os bytes locais correspondem ao filtro de checkout CRLF do Git. Seus SHA-256 de blob permanecem 3849deab4f4eed9a2d19865f3091646926070c73e44be483b9087d53e94d9cba e 4e26bfe8911e82290315e9c90e9d0ce2ef1bc6272bc1a9f66280d36af80194bb, respectivamente. A diferença dos hashes brutos locais decorre exclusivamente dos finais de linha do checkout.

## 15. Correção das falhas pós-R2 — 02/12/2026

Rodada de implementação e inspeção estática, sem testes, lint, typecheck, build ou acesso a banco. Branch e HEAD continuam `feature/staff-05-concorrencia` / `f9b75fbab14c276803243c84420b506a9a756336`. Os números da seção 14 permanecem resultados históricos da árvore anterior às correções abaixo, não aprovação desta árvore. Nenhuma alteração adicional de produção foi necessária; as alterações permanentes R1/R2 existentes foram preservadas, inclusive PG6b, PG7 e PG8.

### 15.1 Diagnóstico das 15 falhas reportadas

| Grupo / quantidade | Causa encontrada por inspeção | Classificação e correção | Estado |
|---|---|---|---|
| A1 / 7 | `createStationHarness` recebe `initialStation`; os sete casos novos passavam `station`, argumento ignorado. O painel começava com `pendingServiceSessionId:null`; o rerender também enviava null, sem alteração de dependência para disparar o efeito R2. | Fixture R2: usar `initialStation` com a chamada original, confirmar modal aberto e manter promises controladas, timeout limitado, callback anterior, 401/403/404 e zero POSTs. | Causa comum identificada; execução pendente. |
| A2 / 1 | `CurrentServiceCard` exibe `Nenhum participante chamado` quando pending é null; `Sem atendimento pendente` pertence ao painel de estações, não a essa tela. | Asserção textual desatualizada: exigir o texto exato real, ausência da ação Concluir e presença de Chamar próximo, além do POST único e feedback de confirmação já exigidos. | Correção preparada; execução pendente. |
| B / 1 | Segundo snapshot tinha chamada pendente e `canCall:true`. `parseEntryState` exige `canCall === (canManage && externalQueueEnabled && !pendingCall && waiting.length > 0)`, rejeitando esse payload. | Fixture incompatível: `canCall:false`; preservados margem residual, modal anterior ao fechamento, callback obsoleto, bloqueio closed e limite de um POST. | Correção preparada; execução pendente. |
| C / 1 | O harness usa `StationStub`, que emite `StationOp:eventId:experienceId:stationId`; não emite `Estação Estação 01`. | Asserção incompatível com o harness: exigir a tripla exata antes/depois de 503, e sua ausência após 200 que remove a estação. Proteção de identidade e desmontagem reforçada. | Correção preparada; execução pendente. |
| D / 1 | D06 copia `events.updated_at` diretamente no PostgreSQL para preservar microssegundos; a expectativa parametrizava um Date/ISO e pertence ao contrato anterior. | Asserção SQL desatualizada: exigir subconsulta exata, parâmetros `[active,eventId,eventId,waiting]`, atribuição `updated_at=d.at` e ausência de truncamento/arredondamento. | Correção preparada; execução pendente. |
| E / 4 arquivos | Fixtures não configuravam todas as políticas TTL obrigatórias da composição: falta EVALUATION nos módulos Events e no módulo HTTP de sessão; lifecycle não configurava sequer seu TTL participante. `NestFactory` com `abortOnError` padrão e logger desligado encerra o processo em falha de provider, ocultando a causa. | Configuração de testes preexistente: novo helper instala/restaura quatro TTLs sintéticos; `abortOnError:false` propaga falhas ao runner. Guarda em `Pool.prototype.connect` impede conexão física e falha explicitamente caso algum caminho tente abrir banco. | Lacunas concretas corrigidas; a execução deve confirmar se eram as únicas causas das quatro falhas genéricas. |

Localizações: A1/A2 em `app/tests/staffStationOperational.test.cjs` (cenários AUD-01/AUD-06 e loop R2); B em `staffEntryControlScreen.test.cjs` (segundo snapshot AUD-04/AUD-05); C em `staffEventDiscovery.test.cjs` (STAFF-05 1.1); D em `backend/test/unit/external-queue.test.ts` (primeiro teste); E em `admin-external-queue-http.test.ts`, `participation-lifecycle-http.test.ts`, `station-availability-http.test.ts`, `mutation-session-http.test.ts` e `helpers/http-unit-environment.ts`.

Retificação expressa da interpretação anterior da seção 14: no Nest 12.1.3 instalado, `NestFactory.create()` instancia providers, mas não chama `app.init()` nem `listen()` automaticamente. Os três testes de DI chamam apenas create/get/close e verificam `Pool.totalCount === 0`. Portanto, a presença de `DatabaseModule` não prova tentativa de SELECT 1 e não foi demonstrado que a URL sintética causou aquelas falhas. `DatabaseLifecycle.onModuleInit` executaria SELECT 1 apenas se init/listen fosse chamado. O código do Nest em `node_modules/@nestjs/core/nest-factory.js` mostra a criação separada da inicialização da aplicação. Os HTTPs simulados usam seus próprios módulos com serviços substituídos e listen apenas em loopback. A guarda de conexão no helper protege também qualquer futura inicialização indevida.

Os quatro arquivos HTTP e as lacunas de configuração também estão presentes na versão Git anterior ao merge e/ou na develop incorporada; não foram introduzidos pelo delta R2. Os novos casos A1 foram adicionados pela R2. B/C e D já tinham expectativas incompatíveis na árvore integrada. Não há comprovação de defeito operacional de produção a partir dessas falhas. A classificação anterior de todas as falhas App como funcionais fica substituída por esta análise, sem apagar os resultados executados.

### 15.2 Preservação e validação preparada

Não foram removidos testes, introduzidos skips ou alterados parsers, permissões, idempotência, locks, cortes, intervalo de polling ou código operacional. O helper altera apenas TTLs do processo filho de testes, restaura valores anteriores e restaura o mock de connect no teardown. Mantém controllers, serviços, políticas e módulos reais dos testes de composição. Uma falha de DI será apresentada como falha do teste, sem catch genérico ou autorização simulada.

Após seleção manual de Luna Medium, reexecutar primeiro as três suítes App que falharam, dentro de `app/`, com `NODE_ENV=test`:

```powershell
node --test tests/staffStationOperational.test.cjs
node --test tests/staffEntryControlScreen.test.cjs
node --test tests/staffEventDiscovery.test.cjs
```

Em `backend/`, com `NODE_ENV=test`, dotenv isolado em arquivo temporário vazio, override false e URL sintética apenas para satisfazer o schema de ambiente (nunca usar credencial real):

```powershell
node_modules/.bin/tsx.cmd --test test/unit/external-queue.test.ts test/unit/admin-external-queue-http.test.ts test/unit/participation-lifecycle-http.test.ts test/unit/station-availability-http.test.ts test/unit/mutation-session-http.test.ts
```

Se esses comandos passarem sem skips, confirmar os demais focados da seção 13.4 e as famílias adicionais da seção 14.2. Depois executar `npm.cmd test` em app/, backend/ e qa/regression/; em backend/ executar `node_modules/.bin/tsc.cmd --project tsconfig.json --noEmit --incremental false`, `npm.cmd run typecheck:test`, `npm.cmd run lint` e `npm.cmd run build`. Cada comando exige inspeção e isolamento conforme AGENTS. Não executar `test:integration` ou qualquer campanha PostgreSQL nesta autorização. Os 352/322 aprovados históricos não são uma expectativa numérica obrigatória para a nova campanha; arquivos antes encerrados prematuramente poderão revelar mais testes.

**Parecer estático: GO para nova validação focada com Luna Medium.** Sem nova aprovação automatizada nesta rodada. Se houver outra falha de inicialização, `abortOnError:false` agora permite obter a exceção concreta antes de qualquer correção adicional. PostgreSQL, homologação física e merge definitivo continuam pendentes.

### 15.3 Evidência acumulada

`STAFF-05-audit-R2.diff` continua incremental desde `f9b75fb`, inclui as correções locais anteriores, as fixtures desta rodada, o helper HTTP e este documento, excluindo o próprio patch. `STAFF-05-changes.diff` e `STAFF-05-audit-R1.diff` não são regenerados. O hash corretamente transcrito da versão anterior da evidência R2 era `ba43c3564f9c19a57f8f4f9869e1ebe3800acfa5ac9fd20ea244fe465847e7b7`; o espaço da resposta anterior era erro de apresentação. O SHA-256 da nova evidência deve ser obtido do próprio arquivo e informado na entrega, sem autorreferência dentro do patch.

Verificações desta rodada: parser AST aceitou os 12 arquivos JS/CJS/TS locais envolvidos (incluindo o novo helper); `git diff --check` passou. A evidência acumulada deve conter 13 arquivos (12 rastreados e o novo helper), sem o próprio patch. A composição anterior de produção e a fixture PostgreSQL permanecem incluídas por serem alterações R2 anteriores, não alterações funcionais adicionais desta correção. A inspeção sintática não substitui typecheck ou execução dos testes.

## 16. Revalidação automatizada final — 02/12/2026

Execução autorizada pelo responsável com GPT-6 Luna Medium. Branch/HEAD conferidos: `feature/staff-05-concorrencia` / `f9b75fbab14c276803243c84420b506a9a756336`; índice vazio e 12 arquivos rastreados mais dois não rastreados conforme seção 15. As dependências dos harnesses foram resolvidas nos diretórios corretos. O `NODE_ENV=test` foi usado nos runners. Nenhum arquivo do projeto foi alterado pelos testes; os únicos ajustes desta consolidação são este registro e a evidência R2 atualizada.

O App foi executado dentro de `app/`. As suítes Backend foram executadas dentro de `backend/`, com dotenv apontando para arquivo temporário vazio, `DOTENV_CONFIG_OVERRIDE=false`, três URLs iguais e sintéticas apontando para `127.0.0.1:55439` (sem listener) e, nos testes HTTP, quatro TTLs sintéticos de 60 segundos. O helper de testes HTTP protege `Pool.connect`; os HTTPs simulados usam loopback. O script `backend` `test` executa apenas `test/unit/*.test.ts`; o script PostgreSQL `test:integration` não foi executado. A regressão QA é independente e não acessa banco.

### 16.1 Suítes focadas

| Diretório / comando | Exit | Aprovados | Falhos | Ignorados | Cancelados | Duração externa |
|---|---:|---:|---:|---:|---:|---:|
| `app/` — `node --test tests/staffStationOperational.test.cjs` | 0 | 34 | 0 | 0 | 0 | 11.994 ms |
| `app/` — `node --test tests/staffEntryControlScreen.test.cjs` | 0 | 20 | 0 | 0 | 0 | 5.600 ms |
| `app/` — `node --test tests/staffEventDiscovery.test.cjs` | 0 | 16 | 0 | 0 | 0 | 3.530 ms |
| `app/` — `node --test tests/staffEntryControl.test.cjs` | 0 | 43 | 0 | 0 | 0 | 1.124 ms |
| `app/` — `node --test tests/staffOperationsService.integration.test.cjs` | 0 | 69 | 0 | 0 | 0 | 1.901 ms |
| `app/` — `node --test tests/roleRoutingIntegration.test.cjs` | 0 | 104 | 0 | 0 | 0 | 92.426 ms |
| `app/` — `node --test tests/participante01Revisao02.test.cjs` | 0 | 24 | 0 | 0 | 0 | 1.635 ms |
| `app/` — `node --test tests/participante01Revisao03.test.cjs` | 0 | 52 | 0 | 0 | 0 | 719 ms |
| `backend/` — `tsx --test test/unit/external-queue.test.ts` | 0 | 6 | 0 | 0 | 0 | 1.244 ms |
| `backend/` — `tsx --test test/unit/admin-external-queue-http.test.ts` | 0 | 10 | 0 | 0 | 0 | 2.714 ms |
| `backend/` — `tsx --test test/unit/participation-lifecycle-http.test.ts` | 0 | 29 | 0 | 0 | 0 | 2.592 ms |
| `backend/` — `tsx --test test/unit/station-availability-http.test.ts` | 0 | 9 | 0 | 0 | 0 | 2.556 ms |
| `backend/` — `tsx --test test/unit/mutation-session-http.test.ts` | 0 | 54 | 0 | 0 | 0 | 2.547 ms |
| `backend/` — `tsx --test test/unit/staff-entry.test.ts` | 0 | 19 | 0 | 0 | 0 | 1.455 ms |
| `backend/` — `tsx --test test/unit/participation-lifecycle.test.ts` | 0 | 81 | 0 | 0 | 0 | 1.546 ms |
| `backend/` — `tsx --test test/unit/staff-entry-call.test.ts` | 0 | 17 | 0 | 0 | 0 | 1.465 ms |
| `backend/` — `tsx --test test/unit/admin-external-queue.test.ts` | 0 | 24 | 0 | 0 | 0 | 1.338 ms |
| `backend/` — `tsx --test test/unit/participant-admission-intents.test.ts` | 0 | 11 | 0 | 0 | 0 | 1.405 ms |
| `backend/` — `tsx --test test/unit/participant-admission-intents-http.test.ts` | 0 | 8 | 0 | 0 | 0 | 2.673 ms |
| `backend/` — `tsx --test test/unit/staff-http.test.ts` | 0 | 11 | 0 | 0 | 0 | 2.693 ms |

As três suítes App reprovadas na campanha anterior foram aprovadas. Os sete casos `STAFF-05 R2` (same, resolved, replaced, transient, 401, 403 e 404) alcançaram e passaram as asserções comportamentais; não houve timeout ou skip. As duas famílias de testes complementares do App também passaram. Total focado distinto: App 362/362 e Backend 279/279; esses números são subconjuntos das regressões completas abaixo e não devem ser somados a elas.

### 16.2 Regressões completas e checks

| Diretório / comando | Exit | Aprovados | Falhos | Ignorados | Cancelados | Duração externa / observação |
|---|---:|---:|---:|---:|---:|---|
| `app/` — `npm.cmd test` | 0 | 1.365 | 0 | 0 | 0 | 124.993 s |
| `backend/` — primeira `npm.cmd test`, sem TTL global completo | 1 | 1.341 | 8 | 0 | 0 | 24.703 s; falhas no nível dos arquivos HTTP/DI listados abaixo |
| `backend/` — `npm.cmd test`, com quatro TTLs sintéticos | 0 | 1.375 | 0 | 0 | 0 | 22.481 s |
| `qa/regression/` — `npm.cmd test` | 0 | 52 | 0 | 0 | 0 | 6.717 s |
| `backend/` — `tsc.cmd --project tsconfig.json --noEmit --incremental false` | 0 | — | — | — | — | 5.994 s |
| `backend/` — `npm.cmd run typecheck:test` | 0 | — | — | — | — | 10.345 s |
| `backend/` — `npm.cmd run lint` | 0 | — | — | — | — | 7.697 s |
| `backend/` — `npm.cmd run build` | 0 | — | — | — | — | 9.352 s |

A primeira regressão Backend falhou nos arquivos `admin-close-http`, `admin-schedule-http`, `evaluation-read-http`, `experience-queue-control-http`, `experiences-http`, `participant-queue-http`, `queue-entry-di` e `staff-queries-http`. A reprodução isolada de `admin-close-http` mostrou 6/7 com falha de composição DI; ao definir os quatro TTLs sintéticos, o mesmo arquivo passou 8/8. A hipótese de configuração de TTL incompleta foi confirmada nesse arquivo e a regressão completa, repetida com os quatro valores de teste, passou 1.375/1.375. A primeira tentativa fica registrada como falha de configuração de execução, não como resultado final da suíte; não se afirma que as sete falhas restantes foram reproduzidas individualmente.

Avisos observados no App: depreciação de `react-test-renderer`, nomes `default` em componentes de navegação, atualizações React fora de `act(...)` em uma suíte focada e aviso `MODULE_TYPELESS_PACKAGE_JSON` para `staffOperationsService.js`. Não foram bloqueantes. Nenhum aviso relevante de Backend ou QA foi reportado. Não houve falhas, skips ou cancelamentos nos resultados finais.

Total das três regressões completas, sem dupla contagem: **2.792/2.792 aprovados**, zero falhas, ignorados ou cancelados. Typechecks, lint e build aprovados. Não houve acesso a PostgreSQL/Neon, execução de migrations ou seeds, nem staging ou operações Git de publicação.

### 16.3 Parecer e evidência

**Validação automatizada local: APROVADA.** **GO condicionado para avançar à campanha PostgreSQL dedicada**, após autorização específica e preflight autenticado e read-only que confirme o banco dedicado, URLs idênticas, migrations, triggers, fixtures e preservação de dados, conforme AGENTS.md e seção 13.5. A campanha física não foi executada e não está aprovada por este resultado.

`STAFF-05-audit-R2.diff` foi atualizado como patch acumulado desde `f9b75fb`, incluindo este registro, excluindo a si próprio e preservando os patches históricos original e R1. Integridade conferida após a atualização com `git diff --check`, `git apply --stat` e `git apply --reverse --check`; o SHA-256 atualizado é registrado no relatório da campanha.

## 17. Campanha PostgreSQL dedicada — preflight local bloqueado — 02/12/2026

A campanha PostgreSQL foi autorizada pelo responsável somente para `127.0.0.1:55432/arenago_staff_homolog_20261111`, role `arenago_staff_homolog`, condicionada a um preflight read-only aprovado. Branch/HEAD conferidos: `feature/staff-05-concorrencia` / `f9b75fbab14c276803243c84420b506a9a756336`; índice vazio; working tree com as 12 alterações rastreadas e dois arquivos não rastreados já registrados. As dependências locais dos executáveis PostgreSQL e `tsx` estão presentes.

### 17.1 Verificações locais sem conexão SQL

O serviço Windows `postgresql-x64-18` está ativo e seu binário aponta para `C:\Program Files\PostgreSQL\18\data`; o listener TCP `127.0.0.1:55432` pertence ao processo do serviço. Os binários locais `psql`, `pg_ctl`, `initdb` e `pg_controldata` são PostgreSQL 18.6. A leitura da configuração confirma `listen_addresses=127.0.0.1`, `port=55432`, `password_encryption=scram-sha-256` e regras `pg_hba.conf` para loopback TCP com SCRAM-SHA-256. Nenhuma regra local de `trust` foi encontrada nas regras TCP consultadas. Isso identifica o cluster local e a proteção de transporte, mas não prova a identidade, isolamento, schema ou conteúdo do banco-alvo.

A fixture `staff05-concurrency.integration.test.ts` foi inspecionada: exige `NODE_ENV=test`, opt-in `STAFF05_POSTGRES_CONCURRENCY_TEST=authorized-local`, três URLs idênticas e a combinação exata host/porta/banco; o `before()` confere banco, porta e a presença da tabela de chamadas. Os oito testes PG1–PG8 e a limpeza foram inspecionados estaticamente. A limpeza seleciona somente UUIDs registrados pela própria fixture sem chamada externa; as linhas protegidas de `external_entry_calls` e respectivas entidades sintéticas podem permanecer. Isso não substitui o preflight catalogal completo exigido nesta campanha.

### 17.2 Bloqueio de proveniência de credenciais e estado

Nenhuma variável de processo de conexão PostgreSQL estava disponível. Não há `.pgpass` nem destino correspondente no Windows Credential Manager. O arquivo `backend/.env` foi avaliado somente em memória, sem exibir valores: as três URLs não correspondem ao host, porta, banco e role autorizados e **não foram usadas**. `app/.env` e `backend/.env.neon.local` não foram abertos nem usados. Portanto, a origem de uma credencial local autorizada para `arenago_staff_homolog` não pôde ser estabelecida.

Por regra da task, a execução foi interrompida antes de qualquer conexão SQL. Não foram executadas consultas de identidade, `BEGIN READ ONLY`, inspeção de journal/tabelas/índices/constraints/triggers, nem qualquer teste PG1–PG8. Nenhum dado do banco foi lido ou alterado; não houve migration, seed, escrita, limpeza, transação ou conexão de banco a encerrar. As informações de `pg_controldata` identificam apenas o cluster, não o banco autorizado, e não são tratadas como confirmação de `current_database()`.

### 17.3 Condição mínima para retomada

O responsável precisa disponibilizar a credencial da role local autorizada por uma origem temporária e segura acessível ao executor, limitada ao processo, ou executar manualmente o preflight autenticado e fornecer seu relatório sanitizado. Não usar `backend/.env`, `.env.neon.local`, `app/.env` ou credenciais de outros ambientes. Após obter a proveniência, retomar pelo preflight em transação read-only; só prosseguir aos testes se banco, role, host, porta, versão, estado de isolamento, journal 0001–0008, tabelas, índices, constraints `ck_events_time`, triggers e permissões forem aprovados. Nenhuma alteração ou execução de teste é liberada por esta constatação local.

**Estado da campanha PostgreSQL STAFF-05: BLOQUEADA antes da conexão por falta de credencial local autorizada com proveniência verificável.** A identidade física do serviço e a configuração loopback/SCRAM foram conferidas; a identidade SQL e a finalidade exclusiva do banco não foram comprovadas. O patch R2 acumulado registra este resultado sem incluir credenciais, URLs, dados pessoais ou identificadores privados.

## 18. Campanha PostgreSQL dedicada e preparação da homologação manual — 02/12/2026

### 18.1 Preflight e campanha física — execução manual pelo responsável

O responsável executou manualmente o procedimento PowerShell após os ajustes operacionais. As dificuldades da primeira tentativa foram atribuídas ao script PowerShell e resolvidas sem mudanças no código do ArenaGo. O preflight foi confirmado com `PREFLIGHT-STAFF05-PASS`; nenhuma credencial foi registrada nesta documentação.

Resultado sanitizado do preflight informado pelo responsável: banco `arenago_staff_homolog_20261111`, role `arenago_staff_homolog`, host `127.0.0.1`, porta `55432`, PostgreSQL 18.6. A role foi verificada como sem privilégios administrativos. As oito migrations e seus hashes corresponderam aos arquivos locais; tabelas, índices, constraints, triggers e privilégios necessários à fixture foram aprovados. A consulta foi read-only. Estes resultados são evidência fornecida pelo responsável; não foram obtidos por conexão executada pelo Codex.

O arquivo dedicado `backend/test/integration/staff05-concurrency.integration.test.ts` foi executado pelo responsável com o runner e concorrência definidos no projeto. Resultado reportado:

| Cenário | Resultado | Duração individual | Comprovação exercitada pela fixture |
|---|---:|---:|---|
| PG1 — chamadas concorrentes em duas estações e FIFO estrito | Aprovado | 540,2799 ms | Duas chamadas simultâneas, seleção FIFO com múltiplos aguardando e caso com apenas um restante. |
| PG2 — disputa na mesma estação | Aprovado | 24,3638 ms | No máximo uma sessão pendente após chamadas concorrentes. |
| PG3 — chamadas concorrentes no Controle de Entrada | Aprovado | 101,2713 ms | Uma chamada externa pendente e rejeição da operação concorrente. |
| PG4 — resoluções terminais concorrentes | Aprovado | 163,1322 ms | Um único vencedor terminal legítimo, rejeições concorrentes e coerência da projeção. |
| PG5 — chamada versus disponibilidade da estação | Aprovado | 33,8583 ms | Um resultado serializado coerente entre a chamada e a alteração de disponibilidade. |
| PG6 — ciclo autenticado e ordem de locks | Aprovado | 154,8199 ms | Contenção observada nos caminhos exercitados e conclusão sem deadlock nesse cenário específico. |
| PG7 — D06 após chamada pendente | Aprovado | 78,8392 ms | Liberação coletiva (`releasedCount = 2`), chamada cancelada e invariantes temporais reportadas como aprovadas. |
| PG8 — prazo durante espera por lock | Aprovado | 5.033,8064 ms | Bloqueio observado, vencimento antes da liberação, `event_operation_ended` e ausência da sessão indevida. |

Resumo real fornecido: `tests 8`, `pass 8`, `fail 0`, `cancelled 0`, `skipped 0`, `todo 0`; duração total 7.173,6021 ms; `CAMPANHA_EXIT_CODE=0`. O postflight read-only foi concluído. A execução foi manual pelo responsável, não pelo Codex.

Os tempos e resultados comprovam os cenários específicos executados pela fixture e não demonstram ausência universal de deadlocks nem prontidão para produção. Nenhuma outra suíte PostgreSQL foi executada ou aprovada por este resultado.

### 18.2 Conferência estática dos resíduos reportados

As contagens read-only reportadas pelo responsável foram:

| Tabela | Antes | Depois | Variação |
|---|---:|---:|---:|
| `users` | 0 | 11 | +11 |
| `events` | 0 | 3 | +3 |
| `external_entry_calls` | 0 | 3 | +3 |
| `audit_logs` | 0 | 6 | +6 |
| `sessions` | 0 | 11 | +11 |

A inspeção estática da fixture confirma três grupos intencionalmente retidos porque exercitam chamadas externas imutáveis: PG3, PG4b e PG7. Cada grupo tem um evento; seus dois operadores Staff e participantes somam 4 + 3 + 4 = 11 usuários/sessões; cada grupo deixa uma `external_entry_calls`. Os registros associados protegidos não são removidos pela limpeza. A fixture limpa apenas IDs próprios dos grupos sem chamadas externas, e não executa `DELETE` de `external_entry_calls`, `TRUNCATE` ou limpeza global. As seis linhas de auditoria informadas são compatíveis com as operações dos três grupos, considerando chamadas, resolução e liberação da fila.

Essa conferência é estática, baseada no código da fixture e nas contagens fornecidas. O Codex não acessou o banco para validar os valores, identificar outros resíduos ou consultar tabelas adicionais. Não foi realizada limpeza posterior; o histórico imutável das chamadas externas foi preservado conforme a autorização.

### 18.3 Consolidação automatizada

Resultados acumulados das campanhas finais aprovadas, sem somar novamente suítes focadas que integram as regressões completas:

| Campanha | Aprovados | Falhos | Ignorados | Cancelados |
|---|---:|---:|---:|---:|
| App | 1.365 | 0 | 0 | 0 |
| Backend unitário | 1.375 | 0 | 0 | 0 |
| QA independente | 52 | 0 | 0 | 0 |
| PostgreSQL STAFF-05 | 8 | 0 | 0 | 0 |
| **Total** | **2.800** | **0** | **0** | **0** |

Typecheck de produção, typecheck de testes, lint e build também foram aprovados nas campanhas correspondentes. O consolidado distingue validações executadas anteriormente pelo Codex e a campanha PostgreSQL executada manualmente pelo responsável. Não foram repetidos testes, lint, typechecks ou build nesta atualização documental.

### 18.4 Roteiro mínimo de homologação manual

Usar somente ambiente de homologação autorizado, API e Expo compatíveis com a branch validada, dados sintéticos e duas contas Staff distintas com acesso ao mesmo evento. Preparar dois dispositivos/sessões separados para que as ações concorrentes ocorram sem compartilhar estado de interface. Configurar uma experiência com duas estações disponíveis e participantes sintéticos aguardando. Não reutilizar dados reais nem repetir a campanha automatizada.

#### Indispensável para encerramento da STAFF-05

| Cenário e preparação | Passos | Resultado esperado / aprovação |
|---|---|---|
| Concorrência entre duas estações: experiência com duas estações e pelo menos dois participantes ordenados na fila | Em dois dispositivos Staff, acionar a chamada quase simultaneamente, uma estação por dispositivo; depois repetir com apenas um participante restante. | Não há duplicidade; cada sessão ocupa uma estação; a ordem respeita FIFO. Com um único participante, somente uma chamada é criada e a outra estação mostra fila vazia. |
| Disputa pela mesma estação: uma estação e pelo menos dois participantes | Acionar “Chamar próximo” em ambos os dispositivos quase simultaneamente para a mesma estação. | Uma única sessão pendente é criada; o outro operador recebe feedback operacional coerente, sem segunda chamada para a estação. |
| Resolução concorrente e modal obsoleto: uma chamada pendente | Abrir a resolução da mesma chamada nos dois dispositivos. Confirmar em um; tentar resolver pelo modal já aberto no outro. | Existe um único estado terminal legítimo; a segunda sessão atualiza/rejeita sem duplicar efeitos e o modal obsoleto não conclui uma operação incompatível. |
| Controle de Entrada concorrente: evento com fila externa ativa e ao menos dois participantes aguardando | Acionar “Chamar próximo” nas duas sessões; depois, para uma chamada pendente, competir entre confirmação, ausência e remoção em dispositivos separados. | Só uma chamada externa pendente é criada; somente uma resolução terminal é aceita; projeção da participação e chamada permanecem coerentes. |
| Disponibilidade versus chamada: estação disponível e participante interno aguardando | Em dispositivos distintos, executar chamada e tornar a estação indisponível quase simultaneamente. | Um dos resultados serializados vence; estado da estação e sessão permanecem coerentes, sem sessão pendente em estação indisponível. |

Critério geral de aprovação: observar feedback em ambas as sessões, atualização/polling do estado, ausência de duplicidade e consistência final da UI. Registrar apenas evento sintético, horários, resultado e capturas sem dados pessoais. Não inferir garantias além dos comportamentos observados.

#### Pode ser consolidado com a homologação final da STAFF-06

| Cenário | Preparação e passos | Resultado esperado |
|---|---|---|
| Revogação de acesso, se o ambiente oferecer fluxo administrativo autorizado | Com sessão Staff aberta, revogar a concessão pelo fluxo normal em outra sessão e tentar atualizar/operar. | A tela perde acesso e as ações posteriores são recusadas; não há mutação após revogação. Se não for possível revogar com segurança, registrar como não executado e planejar para STAFF-06. |
| Retorno após navegação/retomada de aplicativo | Navegar para fora e voltar; opcionalmente alternar o app para segundo plano e retomá-lo, sem repetir mutações. | Contexto e autorização são revalidados; o estado exibido corresponde ao servidor. |

Esses itens adicionais não substituem os cinco cenários indispensáveis. Não é necessário repetir manualmente as 2.800 aprovações automatizadas nem refazer os oito ensaios PostgreSQL físicos.

### 18.5 Parecer e evidência

**Campanha automatizada App/Backend/QA: APROVADA. Campanha PostgreSQL dedicada STAFF-05: APROVADA pelo resultado manual reportado, 8/8. GO para a homologação manual funcional descrita acima.** O fechamento formal da STAFF-05 permanece condicionado ao registro dos cenários indispensáveis e à decisão do responsável. Isso não equivale a prontidão para produção.

`STAFF-05-audit-R2.diff` deve permanecer como patch incremental acumulado desde `f9b75fb`, incluindo este registro e excluindo o próprio patch. Os patches históricos original e R1 permanecem preservados; hashes e aplicação reversa devem ser conferidos após a atualização.

## 19. Encerramento formal da STAFF-05 — 02/12/2026

### 19.1 Aprovação e proveniência

O responsável reportou a conclusão e aprovação dos cinco cenários indispensáveis de homologação funcional. Essa evidência é manual, fornecida pelo responsável; não foi executada nem observada pelo Codex:

| Cenário | Resultado reportado |
|---|---|
| Concorrência entre duas estações | Aprovado |
| Concorrência na mesma estação | Aprovado |
| Resolução concorrente e modal obsoleto | Aprovado |
| Concorrência no Controle de Entrada | Aprovado |
| Chamada versus disponibilidade | Aprovado |

Não foram fornecidos horários, nomes de contas, modelos de dispositivos ou identificadores de registros; nenhum desses detalhes é atribuído à homologação.

### 19.2 Consolidação final

| Validação | Resultado | Proveniência |
|---|---:|---|
| Regressão completa App | 1.365/1.365, sem falhas, skips ou cancelamentos | Execução anterior pelo Codex, documentada na seção 16 |
| Regressão unitária completa Backend | 1.375/1.375, sem falhas, skips ou cancelamentos | Execução anterior pelo Codex, documentada na seção 16 |
| Regressão QA independente | 52/52, sem falhas, skips ou cancelamentos | Execução anterior pelo Codex, documentada na seção 16 |
| Campanha PostgreSQL dedicada PG1–PG8 | 8/8, sem falhas, skips ou cancelamentos | Execução manual reportada pelo responsável, seção 18 |
| Homologação manual funcional indispensável | 5/5 aprovados | Confirmação manual reportada pelo responsável, seção 19.1 |

Total automatizado: **2.800/2.800**, contando App, Backend unitário, QA e os oito testes PostgreSQL uma única vez. Typecheck de produção, typecheck de testes, lint e build foram aprovados nas execuções já registradas. As suítes focadas são subconjuntos e não são somadas novamente. As falhas e bloqueios das tentativas anteriores permanecem no histórico; a aprovação refere-se às campanhas finais aprovadas, não apaga as tentativas anteriores.

Os doze achados R1 (`STAFF05-AUD-01` a `STAFF05-AUD-12`) estão registrados na tabela de remediação da seção 12. As quatro correções R2 (`R2-01` a `R2-04`) estão detalhadas na seção 13.2. As correções de fixtures, harness, configuração sintética dos TTLs e asserções de SQL que surgiram durante as campanhas estão preservadas nas seções 14–16. A revalidação final do App/Backend/QA e a campanha PostgreSQL concluíram sem falhas nos resultados finais registrados.

A develop foi integrada na feature pelo merge `f9b75fbab14c276803243c84420b506a9a756336` antes das alterações R2, conforme o histórico Git. O conjunto de correções, testes, documentação e evidência STAFF-05 foi publicado seletivamente em `origin/feature/staff-05-concorrencia` no commit `210cd019c4da75e0579c66bf346512889538a1e4`. Esta atualização registra o estado de publicação; seu próprio commit documental e a confirmação do push final constam no relatório desta task. Não houve merge definitivo na develop.

### 19.3 Limites, resíduos e pendências

A aprovação cobre os cenários e ambientes efetivamente exercitados. Ela não demonstra ausência universal de deadlocks, prontidão para produção ou comportamento em toda topologia/dispositivo. Permanecem para a STAFF-06 as verificações físicas complementares de revogação de acesso e retomada do aplicativo, além das pendências já planejadas para essa task. Essas atividades não impedem o encerramento acadêmico da STAFF-05 definido nesta entrega.

As contagens pós-campanha informadas pelo responsável e a análise estática de seus resíduos estão na seção 18.2. Os três registros de `external_entry_calls` e entidades dependentes deliberadamente preservados permanecem no banco dedicado, protegidos pela imutabilidade da migration 0008. Nenhuma limpeza adicional foi realizada ou autorizada nesta task.

HOMOL-05 definitiva e C2 continuam fora do escopo e não são reabertas nem declaradas resolvidas por esta aprovação. A STAFF-05 está **CONCLUÍDA E APROVADA NO ESCOPO ACADÊMICO DEFINIDO**, sem declaração de prontidão universal para produção.

### 19.4 Evidências

`STAFF-05-changes.diff` e `STAFF-05-audit-R1.diff` permanecem preservados sem modificação. `STAFF-05-audit-R2.diff` é atualizado para refletir cumulativamente, desde `f9b75fb`, as alterações R2 e esta consolidação, sem incluir a si próprio. Os hashes finais e as verificações de integridade são informados no relatório de execução. Nenhuma credencial, URL autenticada ou dado pessoal da homologação é incorporado aos arquivos publicados.
