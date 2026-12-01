# ArenaGo — STAFF-05 | Concorrência e regras operacionais críticas

## 1. Objetivo e escopo

Verificar e corrigir pontualmente a corretude das operações Staff sob concorrência de múltiplos operadores, estações compartilhando a mesma fila FIFO, alterações de disponibilidade, cortes temporais, encerramentos, revogação de autorização e instabilidade de rede/armazenamento. O backend permanece autoridade única sobre ordem, estados, horários, permissões e resultados. Fora de escopo: STAFF-06, arquitetura C2, recuperação automática/excepcional da HOMOL-05, novas migrations, `SKIP LOCKED`, lock global ou redesenho de autenticação/UI.

## 2. Estado inicial do repositório

- **Branch de trabalho:** `feature/staff-05-concorrencia`, criada a partir de `origin/develop` (`22215f2166ff2e5c04bcd50a158f4051cd2e9f5b`, integração das STAFF-03 e STAFF-04), com working tree inicialmente limpo.
- **Branch anterior do Staff:** `feature/staff-operacional-v2` (`96ef4ba38c11d8a7fe7fbad8c96665d51a870219`), árvore idêntica à `develop` na abertura da task.
- Resultados históricos anteriores (App 1.109, Backend 1.353 etc.) **não** validam as alterações da STAFF-05.

## 3. Regras de negócio aplicáveis

Preservadas integralmente: **D01, D04, D05, D06, D07, D09** e complementos **C-01, C-02, C-03, C-08, C-11, C-12, C-14, C-15** ([Panorama §3.5–3.6](./PANORAMA_ARENAGO_IMPLEMENTACAO.md)). Não foi criada segunda transição administrativa sobre encerramento controlado já iniciado (mantido comportamento vigente `409 EVENT_ALREADY_CLOSED`).

## 4. Implementações existentes (confirmadas por inspeção estática)

- **Estações e atendimento:** `events FOR SHARE → experiences FOR UPDATE → stations FOR UPDATE → participations / queue_entries / service_sessions FOR UPDATE`; FIFO estrito sem `SKIP LOCKED`; relógio `clock_timestamp()` avaliado no comando SQL decisivo pós-locks; idempotência transacional por namespace/fingerprint; revalidação de sessão/papel antes do `COMMIT`.
- **Controle de Entrada e D06:** `events FOR UPDATE → participations waiting FOR UPDATE → external_entry_calls FOR UPDATE`; índices únicos parciais (`uq_external_calls_pending_event`, `uq_external_calls_pending_participation`) e triggers imutáveis/diferidos da migration `0008`.
- **Encerramentos:** `AdminCloseService` e `EventClosureService` com locks ordenados e execução idempotente.
- **App:** isolamento por conta/sessão/evento/estação/epoch/revision; nenhuma seleção local de participante (`call-next` envia `{}`); bloqueio conservador de `dispatching` preservado (HOMOL-05).

## 5. Correções implementadas (5 iniciais + 3 complementares)

| ID | Prioridade | Problema identificado | Solução implementada | Arquivo |
|---|---|---|---|---|
| `STAFF05-BUG-01` | P0 | `setExternalQueueEnabledWithTx` truncava `arena_entered_at` em ms enquanto `called_at`/`joined_at` guardam microssegundos; chamada + desativação D06 no mesmo ms violava `ck_external_calls_resolution` (`resolved_at >= called_at`) gerando HTTP 500. | Preservada a precisão exata em microssegundos (`updated_at=d.at` com `clock_timestamp()`, sem truncar nem arredondar para cima ou introduzir tolerância artificial) copiada em `participations.arena_entered_at = (SELECT updated_at FROM events ...)`. | [participations.service.ts](../backend/src/participations/participations.service.ts) |
| `STAFF05-LOCK-01` | P1 | `ParticipationLifecycleService.write` reservava `idempotency_operations` (lock `FOR KEY SHARE` em `users`) **antes** de `events FOR UPDATE`, em ordem inversa à de `createParticipation` e `AdminRoleManagementService` (`events FOR UPDATE → users`). | Movido `SELECT id FROM events WHERE id=... FOR UPDATE` para **antes** de `reserveIdempotencyOperationWithTx`, alinhando integralmente ao protocolo de ordem global de locks. | [participation-lifecycle.service.ts](../backend/src/participations/participation-lifecycle.service.ts) |
| `STAFF05-APP-01` | P1 | `StationConfirmModal` permanecia aberto com estado obsoleto quando outro operador resolvia/substituía a chamada, quando o evento encerrava ou quando a leitura ficava `stale`. | Efeito de invalidação fecha automaticamente o modal, exibe aviso de estado alterado (`feedback: { kind: 'blocked' }`), não envia mutação e relê o estado oficial. | [StaffStationOperationalScreen.js](../app/screens/staff/StaffStationOperationalScreen.js) |
| `STAFF05-APP-02` | P1 | Leitura `/operational-state` já em voo ao abrir o modal podia marcar `stale` com polling pausado, deixando `"CONFIRMAR OPERAÇÃO"` sem ação. | `open()` incrementa `generation.current`/`pollSeq.current` e zera `pollingFlight.current`, descartando leituras anteriores ao modal. | [StaffStationOperationalScreen.js](../app/screens/staff/StaffStationOperationalScreen.js) |
| `STAFF05-APP-03` | P2 | `effectiveAvailability` priorizava `view.data.availability` antigo em vez de `station.availability === 'unavailable'` atualizado pelo polling de `/stations`. | `effectiveAvailability` prioriza `station.availability === 'unavailable'`. | [StaffStationOperationalScreen.js](../app/screens/staff/StaffStationOperationalScreen.js) |
| `STAFF05-APP-04` *(1.1)* | P2 | Quando `/stations` retornava `200` válido sem a estação selecionada, `activeStationMetaRef` preservava os metadados antigos e impedia desmontar a subtela. | Limpa `activeStationMetaRef.current = null` quando `ready && stationError !== 'stale' && experienceError !== 'stale' && (!station || !stationExperience)`, exibindo `'Estação indisponível'` sem confundir falhas `stale` (503/rede) com remoção. | [StaffEventsNavigator.js](../app/screens/staff/StaffEventsNavigator.js) |
| `STAFF05-APP-05` *(1.2)* | P2 | `evaluateEntryDialog` não invalidava o modal do Controle de Entrada quando `event.effectivePhase === 'closed'`. | `evaluateEntryDialog` passa a invalidar o modal se `event.effectivePhase === 'closed'` (em efeito reativo, `dialogVisible` e `confirm()`), preservando intacto o estado `'closing'` (margem residual com ausência/remoção permitidas). | [StaffEntryControlRealScreen.js](../app/screens/staff/StaffEntryControlRealScreen.js) |
| `STAFF05-APP-06` *(1.3)* | P2 | Precondição `fetchStaffStations` com HTTP `404` não acionava `onAuthError` imediato na guarda paralela. | `createPreconditionAuthGuard` aceita `{ treatNotFoundAsDenied: true }` especificamente nas chamadas a `fetchStaffStations`, acionando `onAuthError('denied')` imediato e mantendo `503`/rede como erro transitório. | [staffOperationsService.js](../app/services/staffOperationsService.js) |

### Análise de ordem de locks após `STAFF05-LOCK-01`

| Operação | Ordem anterior | Ordem atual | Recursos compartilhados |
|---|---|---|---|
| `ParticipationLifecycleService.write` (`cancel` / `finish`) | `users (FOR KEY SHARE via reserve)` → `events (FOR UPDATE)` → `experiences` → `stations` → `participations` → `queue_entries` → `service_sessions` | **`events (FOR UPDATE)` → `users (KEY SHARE / FOR SHARE)`** → `experiences` → `stations` → `participations` → `queue_entries` → `service_sessions` | `events`, `users`, `experiences`, `stations`, `participations`, `queue_entries`, `service_sessions` |
| `ParticipationsService.createParticipation` / `AdminRoleManagementService` / escritores Staff (`CallNext`, `Complete`, `Absent`, `StaffEntryCall`, `AdminClose`) | `events (FOR UPDATE / FOR SHARE)` → recursos do domínio → `users` | Inalterada (`events` sempre antes de `users`) | `events`, `users` |

A reordenação elimina o ciclo cruzado (`users → events` vs `events → users`) mantendo integralmente a atomicidade transacional, FIFO, idempotência e revalidação de autorização até `COMMIT`. (Ajustada a asserção de ordem em [participation-lifecycle.test.ts](../backend/test/unit/participation-lifecycle.test.ts) de `reserve < event` para `event < reserve`.)

## 6. Testes comportamentais e transacionais preparados

- **App (comportamentais com harness real e `react-test-renderer`):**
  - [staffStationOperational.test.cjs](../app/tests/staffStationOperational.test.cjs): 3 novas suítes cobrindo resolução/substituição concorrente de chamada com modal aberto, alteração de disponibilidade para `INDISPONÍVEL`, descarte de polling `503` em voo recuperando `"CONFIRMAR OPERAÇÃO"`, `404` em `/stations` acionando `onAccessDenied` imediato (0 POSTs) e `503` temporário preservando estação/acesso.
  - [staffEntryControlScreen.test.cjs](../app/tests/staffEntryControlScreen.test.cjs): suíte cobrindo modal fechado com `0 POSTs` em `effectivePhase === 'closed'` e preservação de `Marcar ausência` em `closing`.
  - [staffEventDiscovery.test.cjs](../app/tests/staffEventDiscovery.test.cjs): suíte cobrindo estação mantida sob `503` (`stale`) e desmontada para `'Estação indisponível'` sob `200` oficial sem a estação.
- **Backend unitários:**
  - [staff-entry.test.ts](../backend/test/unit/staff-entry.test.ts): regressão SQL `STAFF-05 BUG-01` validando `updated_at=d.at` sem `date_trunc` e `arena_entered_at` copiado de `events.updated_at`.
  - [participation-lifecycle.test.ts](../backend/test/unit/participation-lifecycle.test.ts): ordem `events FOR UPDATE → reserveIdempotencyOperationWithTx → participations`.
- **Backend integração PostgreSQL dedicada (preparada — NÃO executada):**
  - [staff05-concurrency.integration.test.ts](../backend/test/integration/staff05-concurrency.integration.test.ts): exercita com duas conexões concorrentes independentes (`Pool`) os 8 cenários prioritários (2 estações com ≥2 e 1 esperando, 2 chamadas na mesma estação, 2 chamadas na Entrada, resoluções terminais concorrentes Estação + Entrada, chamada vs disponibilidade, ciclo de vida `finish` vs `complete` sem deadlock, `D06` vs `call-next`, e revalidação `clock_timestamp()` após espera de lock).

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
- Validação do patch incremental [qa-evidence/STAFF-05-changes.diff](../qa-evidence/STAFF-05-changes.diff) via `git apply --stat` e `git apply --check --reverse`.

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
