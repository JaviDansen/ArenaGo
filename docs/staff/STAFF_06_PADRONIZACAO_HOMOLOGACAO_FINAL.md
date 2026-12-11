# ArenaGo — STAFF-06 | Padronização Final, Auditorias R1/R2 e Homologação Física

## 1. Objetivo e Escopo

Consolidar o acabamento visual e de usabilidade do módulo Staff, corrigir integralmente os achados das **Auditorias Técnicas Independentes R1 (`AUD06-01` a `AUD06-06`) e R2 (`AUD06-07` a `AUD06-11`)**, documentar com precisão os procedimentos seguros de validação focada e **HOMOL-02** em PostgreSQL real, individualizar os cenários críticos na matriz de homologação e preparar a versão candidata para homologação física visando a apresentação na **UNDB em 04/12/2026**.

Fora de escopo: reconstrução do módulo Staff, criação de novas regras de negócio, criação de colunas/tabelas/migrations de banco, alterações em Admin ou Participante (`PARTICIPANTE-02`), implementação de transporte push/FCM/APNs/workers/outbox em `StaffCallPublisher`, alteração em `test-db-guard.ts`, alteração em código de produção na R2, `HOMOL-05` definitiva, arquitetura `C2` ou declarações de prontidão para produção.

---

## 2. Estado Auditado e Linhagem no Repositório

- **Branch de trabalho:** `feature/staff-06-homologacao`.
- **Commit inicial auditado na R1:** `d206e2c804d06326e1731300936cbdd21017a723` (entrega inicial da STAFF-06).
- **Commit da R1 auditado na R2:** `a8f595079596ca3a3130318e5bc8fab4fecb5947` (`AUD06-01` a `AUD06-06`).
- **Base confirmada em `develop`:** `86d58afa7343de9c43187f8bc1f2f2588f6a323f` (`merge: integra STAFF-05 da develop na branch administrativa`).
- **Histórico de referência na `develop`:**
  - `210cd019c4da75e0579c66bf346512889538a1e4`: encerramento funcional `STAFF-05`.
  - `bb5501d3929a8c072e5fe67b4e8dfeeb259add8c`: encerramento documental `STAFF-05`.
  - `ba7c9916d2d73c1183cc252ab5c7b6b2ac9e0dca`: `STAFF-PUSH-BRIDGE` (`StaffCallPublisher` no-op integrada).
  - `af76cd3b9737d3334ba49892774f1d76c9f9ff69`: merge definitivo da `STAFF-05` + bridge na `develop`.
- **Evidências no repositório:**
  - [qa-evidence/STAFF-06-changes.diff](../../qa-evidence/STAFF-06-changes.diff): preservada **intacta** (entrega inicial da STAFF-06).
  - [qa-evidence/STAFF-06-audit-R1.diff](../../qa-evidence/STAFF-06-audit-R1.diff): preservada **intacta** (correções da Auditoria R1).
  - [qa-evidence/STAFF-06-audit-R2.diff](../../qa-evidence/STAFF-06-audit-R2.diff): patch incremental da Auditoria R2 gerado a partir de `a8f595079596ca3a3130318e5bc8fab4fecb5947` (excluindo a si próprio).

---

## 3. Referências Consultadas

- [AGENTS.md](../../AGENTS.md) e [app/CLAUDE.md](../../app/CLAUDE.md)
- [PANORAMA_ARENAGO_IMPLEMENTACAO.md](../geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md)
- [STAFF_04_SINCRONIZACAO_FEEDBACK_SEGURO.md](STAFF_04_SINCRONIZACAO_FEEDBACK_SEGURO.md)
- [STAFF_05_CONCORRENCIA_REGRAS_OPERACIONAIS_CRITICAS.md](STAFF_05_CONCORRENCIA_REGRAS_OPERACIONAIS_CRITICAS.md)
- [STAFF_PUSH_BRIDGE_IMPLEMENTACAO.md](STAFF_PUSH_BRIDGE_IMPLEMENTACAO.md)
- Backend Staff: [staff-queries.service.ts](../../backend/src/events/staff-queries.service.ts), [staff-queries.controller.ts](../../backend/src/events/staff-queries.controller.ts), [admin-configuration.projection.ts](../../backend/src/events/admin-configuration.projection.ts), [staff-queries.test.ts](../../backend/test/unit/staff-queries.test.ts), [staff-queries-http.test.ts](../../backend/test/unit/staff-queries-http.test.ts), [staff-queries-http.integration.test.ts](../../backend/test/integration/staff-queries-http.integration.test.ts) e [test-db-guard.ts](../../backend/test/integration/test-db-guard.ts).
- App Staff: [staffEventsService.js](../../app/services/staffEventsService.js), [StaffEventsNavigator.js](../../app/screens/staff/StaffEventsNavigator.js), [StaffEntryControlRealScreen.js](../../app/screens/staff/StaffEntryControlRealScreen.js), [StaffEntrySections.js](../../app/screens/staff/components/StaffEntrySections.js), [StaffStationOperationalScreen.js](../../app/screens/staff/StaffStationOperationalScreen.js), [StaffStationSections.js](../../app/screens/staff/components/StaffStationSections.js), [app/app.json](../../app/app.json), [staffEventDiscovery.test.cjs](../../app/tests/staffEventDiscovery.test.cjs), [staffEntryControlScreen.test.cjs](../../app/tests/staffEntryControlScreen.test.cjs) e [staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs).

---

## 4. Acabamento Visual e Correções Técnicas (`AUD06-01`, `AUD06-02`, `AUD06-03`)

### 4.1. `AUD06-01` — Integração real de `events.timezone` de ponta a ponta

- **Problema identificado na auditoria:** `StaffEntryControlRealScreen` já repassava `event?.timezone` para `EntryCurrentCallCard`, porém `GET /api/v1/staff/events` não expunha `timezone` e `parseStaffEvents` descartava quaisquer campos além de `id`, `name`, `status` e `effectivePhase`.
- **Correção aplicada (estritamente aditiva e sem migrations):**
  - **Backend ([staff-queries.service.ts](../../backend/src/events/staff-queries.service.ts) e [staff-queries.controller.ts](../../backend/src/events/staff-queries.controller.ts)):** `listEvents` passou a selecionar `p.timezone` diretamente da projeção existente `configurationProjection(...)` (coluna `events.timezone` já validada no banco), retornando `{ id, name, timezone, status, effectivePhase }` com `Cache-Control: no-store`, preservando o isolamento de concessões e bloqueio de campos privados (`accessCode`, `userId`).
  - **App ([staffEventsService.js](../../app/services/staffEventsService.js)):** `parseStaffEvents` passou a preservar `timezone` quando presente (validando string não vazia com `trim()`) e manter compatibilidade retroativa caso o campo esteja ausente em cargas antigas.
  - **Navegação e Tela ([StaffEventsNavigator.js](../../app/screens/staff/StaffEventsNavigator.js) e [StaffEntryControlRealScreen.js](../../app/screens/staff/StaffEntryControlRealScreen.js)):** confirmado que o objeto `event` completo é repassado do seletor/armazenamento até `StaffEntryControlRealScreen` e daí como `timeZone={event?.timezone}` para `EntryCurrentCallCard`.

### 4.2. `AUD06-02` — Fallback explícito e seguro de fuso horário + testes ponta a ponta

- **Problema identificado na auditoria:** quando `timeZone` não era informado ou falhava em `Intl.DateTimeFormat`, `formatEntryCallTimestamp` em [StaffEntrySections.js](../../app/screens/staff/components/StaffEntrySections.js) recorria silenciosamente a `date.getHours():date.getMinutes()` (horário local do aparelho), aparentando ser o horário oficial do evento.
- **Correção aplicada:**
  - Quando `options?.timeZone` é uma string IANA válida suportada por `Intl.DateTimeFormat`, formata `Chamado às HH:MM` nesse fuso oficial (ex.: `2026-11-19T15:05:00.000Z` em `America/Sao_Paulo` -> `Chamado às 12:05`; em `UTC` -> `Chamado às 15:05`).
  - Quando `timeZone` está ausente, vazio ou inválido/não suportado, retorna **explicitamente** `Chamado às HH:MM (UTC)` via `getUTCHours()`/`getUTCMinutes()`, garantindo comportamento determinístico independente do fuso do dispositivo e nunca apresentando horário local como oficial.
- **Cobertura de testes preparada (aguardando execução autorizada):**
  - Backend unitário e HTTP ([staff-queries.test.ts](../../backend/test/unit/staff-queries.test.ts), [staff-queries-http.test.ts](../../backend/test/unit/staff-queries-http.test.ts)) e integração PostgreSQL ([staff-queries-http.integration.test.ts](../../backend/test/integration/staff-queries-http.integration.test.ts), linha 130).
  - App descoberta/propagação ([staffEventDiscovery.test.cjs](../../app/tests/staffEventDiscovery.test.cjs)): validação de `parseStaffEvents` (com `timezone`, sem `timezone`, rejeição de inválidos) e propagação de `timezone` via `StaffEventsNavigator` até a tela de Controle de Entrada.
  - App Controle de Entrada ([staffEntryControlScreen.test.cjs](../../app/tests/staffEntryControlScreen.test.cjs)): `15:05Z -> 12:05` (`America/Sao_Paulo`), `15:05` (`UTC`), `15:05 (UTC)` sem `timeZone` e com `timeZone` inválido, além de cenário completo com `StaffEntryControlRealScreen` recebendo `event` produzido por `parseStaffEvents`.

### 4.3. `AUD06-03` — Cobertura comportamental de `StationConfirmModal` na tela real

- **Implementação preservada:** [StaffStationSections.js](../../app/screens/staff/components/StaffStationSections.js) manteve intacta a exibição do cartão `Participante selecionado` (`dialog.observed.pending.displayName`) para `complete`, `absent` e `remove_called`.
- **Cobertura comportamental adicionada em [staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs) (harness real `createStationHarness`):**
  - Abertura pela tela real `StaffStationOperationalScreen` para `Concluir experiência`, `Marcar ausência` e `Remover da fila`, comprovando que `Participante selecionado` e o nome originalmente selecionado constam dentro do `Modal`.
  - Omissão da caixa `Participante selecionado` para ações sem alvo pendente (`call` / estação livre) e quando `displayName` está ausente ou vazio.
  - Invalidação e fechamento do modal após resolução concorrente substituída por nova chamada (`Ana Clara` substituída por `Carlos Eduardo`), sem nunca substituir o nome no modal aberto e mantendo zero mutações no clique antigo.
  - Preservação do nome original (`Ana Clara`) e do bloqueio (`disabled === true` em `CONFIRMAR OPERAÇÃO`) enquanto o diálogo permanece em `verifying`.

### 4.4. Auditoria Técnica R2 (`AUD06-07` a `AUD06-11`) — Correções de Fixtures e Documentação

Sem qualquer alteração em código de produção (implementação funcional de `timezone`, fallback `UTC` e `StationConfirmModal` preservada integralmente após parecer positivo na R2):

- **`AUD06-07` ([staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs)):** corrigido o subcaso de atendimento pendente com `displayName` inválido (`''`, `'   '`, `null`, `undefined`). Como `parseStaffStationState` em [staffOperationsService.js](../../app/services/staffOperationsService.js) rejeita nomes ausentes/vazios/apenas espaços, o teste agora valida a rejeição da resposta (`'Não foi possível consultar a estação.'`), ausência de botões de conclusão/ausência/remoção, ausência de `'Em atendimento'` / `'Participante selecionado'`, ausência de modal aberto e `0` mutações. Preservado o teste isolado de `StationConfirmModal` que valida omissão da caixa quando o nome está ausente.
- **`AUD06-08` ([staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs)):** corrigido o subcaso de atualização sem pendência para disparar a leitura oficial via `await h.triggerPoll()` após atualizar a prop `station` do painel, validando somente depois dessa leitura oficial a ausência de atendimento pendente, a presença de `'Chamar próximo'`, ausência de modal aberto e `0` mutações.
- **`AUD06-09` ([staffEventDiscovery.test.cjs](../../app/tests/staffEventDiscovery.test.cjs)):** corrigida a fixture de `entry-control` no teste de propagação de `timezone` para usar `canCall: false` compatível com `waitingCount: 0, waiting: [], pendingCall: null` (em conformidade com `parseEntryState`), verificando previamente que o painel carrega estado válido (`'Sem chamada pendente'` / `'FILA ATIVA'`) sem erro de parsing antes de navegar ao Controle de Entrada.
- **`AUD06-10` (Seções 6.2 e 7.2 deste documento):** revisada a descrição do cenário `MAT-10` em estrita conformidade com as regras **D07** e **D09** da `STAFF-05`, e corrigida a referência aos novos contadores da `PARTICIPANTE-02` para explicitar `completedCount` de atendimentos concluídos por experiência e estação.
- **`AUD06-11` (Seções 5 e 10 deste documento):** completada a preparação da campanha focada (App + Backend isolado com `127.0.0.1:55439/arenago_unit_no_connection`, pré-requisitos, typechecks, lint, build local e escopo PostgreSQL combinado em `arenago_events_test`).

---

## 5. Bloco B (`AUD06-04` / `AUD06-11`) — Procedimento Seguro da `HOMOL-02` em PostgreSQL Real

### 5.1. Escopo exato dos testes PostgreSQL

- **Banco dedicado obrigatório:** `127.0.0.1:55432/arenago_events_test`, validado estritamente pela barreira [test-db-guard.ts](../../backend/test/integration/test-db-guard.ts) (preservada sem alterações) e pelas linhas 16–22 de [staff-queries-http.integration.test.ts](../../backend/test/integration/staff-queries-http.integration.test.ts). Este banco é **distinto** de `arenago_staff_homolog_20261111` (referenciado em rodadas anteriores da STAFF-05).
- **Contagem estaticamente confirmada para o filtro `HOMOL-02 PostgreSQL` em [staff-queries-http.integration.test.ts](../../backend/test/integration/staff-queries-http.integration.test.ts): exatamente `2` testes selecionados:**
  1. `HOMOL-02 PostgreSQL resumo por experiência conta somente waiting e coincide com getQueue` (linha 398).
  2. `HOMOL-02 PostgreSQL resumo e autorização usam o mesmo snapshot` (linha 428).
- **Teste de descoberta PostgreSQL separado afetado por `AUD06-01` (na mesma suíte):**
  - `descoberta PostgreSQL isola concessões por conta e reflete revogação` (linha 130): passou a validar a chave adicional `"timezone"` e seu valor `"America/Sao_Paulo"` em `GET /api/v1/staff/events`. Deve ser executado separadamente (ou em campanha conjunta quando autorizado pelo responsável) via filtro `--test-name-pattern='^descoberta PostgreSQL'`.

### 5.2. Todos os 13 pré-requisitos obrigatórios antes da execução

1. **Autorização explícita do responsável** para esta campanha específica em PostgreSQL real.
2. **Instância PostgreSQL local ativa** escutando em `127.0.0.1:55432`.
3. **Role/usuário dedicado** com credenciais válidas e permissão de leitura/escrita apenas nas tabelas do schema no banco `arenago_events_test`.
4. **`NODE_ENV=test`** explicitamente configurado na sessão do comando.
5. **Três variáveis de conexão idênticas:** `DATABASE_URL`, `DATABASE_DIRECT_URL` e `EVENTS_TEST_DATABASE_URL` apontando exatamente para `postgresql://<role>:<senha>@127.0.0.1:55432/arenago_events_test` (sem parâmetros de query, hash ou TLS remoto; conforme linhas 16–22 do teste).
6. **Arquivo dotenv isolado de teste** (ou variáveis em sessão isolada sem ler `.env` de desenvolvimento/produção e sem imprimir segredos em logs; a própria suíte define `DOTENV_CONFIG_PATH = os.devNull` antes de carregar `EventsModule`).
7. **Quatro variáveis sintéticas de idempotência/TTL** coerentes com o ambiente de testes (`STAFF_IDEMPOTENCY_TTL_SECONDS="60"`, `PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS="60"`, `EVALUATION_IDEMPOTENCY_TTL_SECONDS="60"`, `ADMIN_IDEMPOTENCY_TTL_SECONDS="60"` — as duas primeiras já atribuídas internamente pelo arquivo e `EVALUATION_IDEMPOTENCY_TTL_SECONDS` lida por `EventsModule` via `EvaluationWriteIdempotencyPolicy`).
8. **Variáveis de ambiente requeridas pelos módulos carregados** em [environment.ts](../../backend/src/config/environment.ts) (`JWT_SECRET` e `JWT_TEMP_SECRET` sintéticos e distintos com ao menos 32 caracteres em sessão isolada, ou uso consciente dos defaults de teste distintos em ambiente não produtivo; não definir credenciais externas de e-mail se desnecessário ao fluxo).
9. **Confirmação prévia da identidade do banco autenticado:** verificar host `127.0.0.1`, porta `55432` e `SELECT current_database()` retornando literalmente `arenago_events_test`.
10. **Conferência prévia de schema e permissões sem automatizar migrations:** confirmar que migrations, tabelas (`events`, `experiences`, `stations`, `users`, `sessions`, `user_roles`, `participations`, `queue_entries`, `service_sessions`, `idempotency_operations`, `participation_profile_snapshots`, `questionnaire_versions`), constraints e permissões necessárias já existem no banco dedicado; **nunca** rodar migrations ou seeds automaticamente.
11. **Revisão da limpeza seletiva das fixtures:** confirmar que o bloco `after` da suíte (linhas 43–67) remove apenas os IDs sintéticos registrados em `ids.events`, `ids.users` e `ids.versions` dentro de transação explícita, sem `TRUNCATE`, `DROP`, `DELETE` global ou resets.
12. **Preservação de registros preexistentes:** garantir que eventuais registros históricos (incluindo contas Admin ou dados prévios do banco de teste) permaneçam intactos antes e depois da campanha.
13. **Restauração limpa do ambiente após a execução:** limpar variáveis de ambiente temporárias da sessão PowerShell após coletar o resultado TAP e encerrar a validação.

### 5.3. Comandos TAP autorizáveis para o responsável

```powershell
# 1) HOMOL-02 (exatamente 2 testes selecionados) — somente após cumprir os 13 pré-requisitos:
Push-Location backend
./node_modules/.bin/tsx.cmd --tsconfig tsconfig.test.json --test --test-concurrency=1 --test-reporter=tap --test-name-pattern='^HOMOL-02 PostgreSQL' test/integration/staff-queries-http.integration.test.ts
Pop-Location

# 2) Descoberta Staff com contrato timezone (1 teste selecionado) — opcional na mesma campanha autorizada:
Push-Location backend
./node_modules/.bin/tsx.cmd --tsconfig tsconfig.test.json --test --test-concurrency=1 --test-reporter=tap --test-name-pattern='^descoberta PostgreSQL' test/integration/staff-queries-http.integration.test.ts
Pop-Location
# 3) Execução combinada recomendada na mesma campanha PostgreSQL autorizada (2 HOMOL-02 + 1 descoberta):
Push-Location backend
./node_modules/.bin/tsx.cmd --tsconfig tsconfig.test.json --test --test-concurrency=1 --test-reporter=tap --test-name-pattern='^(HOMOL-02 PostgreSQL|descoberta PostgreSQL)' test/integration/staff-queries-http.integration.test.ts
Pop-Location
```

- **Regra explícita de escopo PostgreSQL:** a futura campanha PostgreSQL em `arenago_events_test` **deverá abranger os dois testes `HOMOL-02` e o teste de descoberta PostgreSQL que valida `timezone`** (acima). **Nunca** utilizar `arenago_staff_homolog_20261111` como substituto de `arenago_events_test`.
- **Situação nesta rodada:** nenhuma conexão ou consulta ao PostgreSQL/Neon foi realizada durante a STAFF-06, R1 ou R2; os cenários PostgreSQL permanecem `PENDENTE` de execução autorizada.

---

## 6. Bloco C (`AUD06-06`) — Ambiente de Apresentação e Separação de Jornadas

### 6.1. Estado do projeto Expo e pré-requisitos de distribuição física

- **Inspeção de [app/app.json](../../app/app.json):** `name: "app"`, `slug: "app"`, `version: "1.0.0"`, `orientation: "portrait"`, permissões de câmera configuradas (`QR Code` de acesso aos eventos). Arquivo `app/eas.json`: **ausente** neste checkout.
- **Dependências externas ao escopo desta rodada (responsável):**
  - URL de API remota HTTPS pública compatível (não usar `localhost` nem IP local inseguro em dispositivo fora da rede Metro).
  - Build instalável (APK Android / IPA) para validação física em dispositivo real — **Expo Go, Metro local, emulador e Jest/Node tests não substituem o aplicativo instalado**.
  - Massa sintética preparada no ambiente candidato (evento aberto e pronto com `timezone` configurado, 2 contas Staff distintas, 2 contas Participante de teste, experiência com 2 estações e 2ª experiência para isolamento).

### 6.2. Separação clara de jornadas: existente vs `PARTICIPANTE-02` (Heliom)

Para evitar bloqueio indevido da homologação do fluxo atual enquanto a entrega `PARTICIPANTE-02` avança em paralelo, a validação integrada é dividida em duas frentes independentes:

1. **Jornada Operacional Staff × Participante Existente (9 passos — homologável ANTES de `PARTICIPANTE-02`):**
   - Passo 1: Participante autenticado ingressa no evento.
   - Passo 2: Participante entra na fila externa (quando habilitada).
   - Passo 3: Staff aciona `Chamar próximo` no Controle de Entrada (`POST .../entry-control/call-next`).
   - Passo 4: Staff confirma entrada presencial (`confirm_call`) conferindo horário oficial no fuso do evento.
   - Passo 5: Participante passa ao estado ativo na Arena (`participations` / `status='active'`).
   - Passo 6: Participante ingressa na fila interna de uma experiência (`queue_entries` / `waiting`).
   - Passo 7: Staff da estação seleciona `Chamar próximo` (`POST .../stations/:stationId/call-next`), verificando contagem na fila e disponibilidade.
   - Passo 8: Staff confirma conclusão (`complete`), ausência (`absent`) ou remoção (`remove_called`) conferindo `Participante selecionado` no `StationConfirmModal`.
   - Passo 9: Ambos os aplicativos sincronizam automaticamente o estado resultante via **polling** HTTP `no-store`.
   *(Esta jornada já existe no código atual da `develop` + `feature/staff-06-homologacao` e pode ser homologada imediatamente assim que houver build instalado + API remota HTTPS).*

2. **Dependências da Entrega `PARTICIPANTE-02` (Heliom — pós-integração):**
   - Novos contadores `completedCount` de atendimentos concluídos por experiência e estação (derivados de `service_sessions.status = 'completed'`), distintos dos contadores de espera já existentes (`waitingCount`).
   - Melhorias visuais da fila/estação na experiência do Participante.
   - Envio remoto real de notificações push (`StaffCallPublisher` concreto substituindo o no-op atual da `STAFF-PUSH-BRIDGE`).
   - Vibração física e deduplicação de alertas no dispositivo do Participante (`external_entry_called`, `station_called`).
   - Recebimento de notificações em segundo plano / tela bloqueada.
   - Validação ponta a ponta no candidato integrado final reunindo Staff + `PARTICIPANTE-02`.

---

## 7. Matriz de Homologação Final (`AUD06-05`)

### 7.1. Registros históricos de base (não reexecutados na STAFF-06)

| Origem histórica | Commit de referência | Escopo registrado | Resultado histórico documentado | Situação na STAFF-06 |
|---|---|---|---|---|
| **STAFF-05** (encerramento funcional/documental) | `210cd01` / `bb5501d` | Regressão App (1.365/1.365), Backend (1.375/1.375), QA (52/52), PG (8/8), homologação local dupla estação/modal obsoleto/entrada/disponibilidade (5/5) | `APROVADO` à época na `STAFF-05` | Histórico de referência *(não reexecutado nesta branch)* |
| **STAFF-PUSH-BRIDGE** | `ba7c991` / `af76cd3` | Contrato `StaffCallPublisher` no-op e pontos de publicação após `COMMIT` | Integrado à `develop` sem regressão reportada à época | Histórico de referência *(inalterado na STAFF-06)* |

### 7.2. Validações estáticas, automatizadas e funcionais da entrega `STAFF-06` + `R1` + `R2`

| ID | Cenário individualizado | Ambiente / Pré-condição | Resultado esperado | Evidência | Resultado obtido | Status |
|---|---|---|---|---|---|---|
| `AUT-01` | Checagens estáticas `STAFF-06` + `R1` + `R2` (`node --check`, `@babel/parser`, `git diff --check`, `git apply --reverse --check`) | Checkout `feature/staff-06-homologacao` | Sem erros de sintaxe, JSX, TS ou integridade dos patches | [STAFF-06-changes.diff](../../qa-evidence/STAFF-06-changes.diff), [STAFF-06-audit-R1.diff](../../qa-evidence/STAFF-06-audit-R1.diff) e [STAFF-06-audit-R2.diff](../../qa-evidence/STAFF-06-audit-R2.diff) | Executado nesta rodada R2 com saída verificada sem erros | `APROVADO` |
| `AUT-02` | Testes unitários/HTTP do Backend (`staff-queries.test.ts`, `staff-queries-http.test.ts`) | `backend/` com `NODE_ENV=test` (sem banco) | Contrato `GET /staff/events` retorna `timezone`, `effectivePhase`, `no-store` e preserva isolamento | [staff-queries.test.ts](../../backend/test/unit/staff-queries.test.ts) e [staff-queries-http.test.ts](../../backend/test/unit/staff-queries-http.test.ts) | Não executado nesta rodada *(preparado em TAP para Luna Medium)* | `PENDENTE` |
| `AUT-03` | Testes focados do App (`staffEventDiscovery.test.cjs`, `staffEntryControlScreen.test.cjs`, `staffStationOperational.test.cjs`, `roleRoutingIntegration.test.cjs`) | `app/` com `NODE_ENV=test` | Propagação real de `timezone`, fallback `UTC` explícito e cobertura `StationConfirmModal` passam 100% | Suites CJS em [app/tests/](../../app/tests/staffEntryControlScreen.test.cjs) | Não executado nesta rodada *(preparado em TAP para Luna Medium)* | `PENDENTE` |
| `AUT-04` | `HOMOL-02` contagem inicial exata de `waitingCount` por experiência em PostgreSQL real | `127.0.0.1:55432/arenago_events_test` autorizado | `experienceQueues[].waitingCount` conta apenas `waiting` e coincide com `getQueue` no mesmo snapshot | Teste linha 398 em [staff-queries-http.integration.test.ts](../../backend/test/integration/staff-queries-http.integration.test.ts) | Não executado *(aguardando autorização PG + 13 pré-requisitos)* | `PENDENTE` |
| `AUT-05` | `HOMOL-02` experiência sem estação retorna contagem válida no painel | Evento com experiência sem linhas em `stations` | `GET /stations` inclui `{ experienceId, waitingCount }` mesmo sem estação associada | Teste linhas 14–34 (`unit`) e 400–414 (`PG`) | Não executado nesta rodada *(aguardando autorização)* | `PENDENTE` |
| `AUT-06` | `HOMOL-02` experiência com `0` aguardando | Experiência vazia ou apenas com `called`/`closed` | Retorna `waitingCount: 0` explícito e não omite a experiência | Teste linhas 14–20 (`unit`) e 400–414 (`PG`) | Não executado nesta rodada *(aguardando autorização)* | `PENDENTE` |
| `AUT-07` | `HOMOL-02` múltiplas estações na mesma experiência sem duplicação de contagem | Experiência com 2+ estações e `waiting` compartilhados | `waitingCount` permanece exato sem multiplicar pelo número de estações | Teste linhas 410–414 em [staff-queries-http.integration.test.ts](../../backend/test/integration/staff-queries-http.integration.test.ts) | Não executado nesta rodada *(aguardando autorização)* | `PENDENTE` |
| `MAT-01` | Atualização de `waitingCount` após chamada (`call-next`) e após resolução (`complete`/`absent`/`remove`) | Aparelho físico ou ambiente funcional + 2 operadores | Decremento imediato de `waiting` na chamada e atualização fiel após desfecho | `HOMOL-02`/`03` + polling em [StaffEventsNavigator.js](../../app/screens/staff/StaffEventsNavigator.js) | Não executado nesta rodada *(depende de homologação física/remota)* | `PENDENTE` |
| `MAT-02` | Estado obsoleto (`stale`) versus zero confirmado pelo servidor | Oscilação de leitura ou erro 503/rede após estado pronto | Em erro transitório exibe aviso `stale`/não apaga seleção válida como zero; zero só aparece após `200 OK` | Banner `stale` em `StaffSyncFeedback` + testes em [staffEventDiscovery.test.cjs](../../app/tests/staffEventDiscovery.test.cjs) | Coberto estaticamente; homologação física pendente | `PENDENTE` |
| `MAT-03` | Recuperação automática após refresh manual / retorno de foco (`active`) | Aparelho alternando foco ou acionando `Atualizar...` | Nova leitura `GET` limpa `stale`, sincroniza estações/filas/chamadas e preserva estado legítimo | `revalidateOnReturn` em [StaffEventsNavigator.js](../../app/screens/staff/StaffEventsNavigator.js) | Coberto estaticamente; homologação física pendente | `PENDENTE` |
| `MAT-04` | Isolamento entre contas Staff distintas e entre eventos distintos | 2 contas Staff e 2 eventos separados em API/PG | Conta B não enxerga nem opera eventos/filas do evento A (`404 RESOURCE_NOT_FOUND` / lista isolada); resposta tardia após troca de conta é descartada | Teste linha 130 & 423 (`PG`) + [staffEventDiscovery.test.cjs](../../app/tests/staffEventDiscovery.test.cjs) | Não executado nesta rodada *(aguardando autorização)* | `PENDENTE` |
| `MAT-05` | Revogação de acesso Staff em tela ativa (Admin revoga concessão durante uso) | Fluxo Admin autorizado + app Staff aberto na tela | **Backend recusa** mutações e leituras (`401`/`403`, ou `404` nas rotas por evento conforme contrato); **App limpa dados protegidos ao detectar** a recusa na resposta e bloqueia ações; detecção ocorre mediante **revalidação no próximo polling, consulta, ação ou retomada de foco** (sem push instantâneo de revogação) | `revokeStationAccess` / `reportAccessDenied` + teste PG linha 424 | Coberto estaticamente; validação física ponta a ponta pendente | `PENDENTE` |
| `MAT-06` | Revogação de acesso Staff com modal de confirmação aberto | Modal aberto (`StationConfirmModal` ou `EntryConfirmModal`) antes da revogação | Modal é invalidado/fechado e a mutação é bloqueada quando o App detecta `401`/`403` ou mudança na revalidação/tentativa de confirmação | [StaffStationOperationalScreen.js](../../app/screens/staff/StaffStationOperationalScreen.js) L520–534 e L584–607 | Coberto por código/testes locais; validação física pendente | `PENDENTE` |
| `MAT-07` | Retomada do aplicativo após revogação ocorrida em segundo plano | App minimizado -> Admin revoga acesso -> App retorna ao foco (`active`) | Ao retomar foco, App dispara revalidação obrigatória (`refresh`/polling), recebe recusa do servidor, limpa dados protegidos e impede qualquer operação | `revalidateOnReturn` + `AppState` listeners | Coberto estaticamente; validação física pendente | `PENDENTE` |
| `MAT-08` | Perda e recuperação de conexão durante consulta e navegação | Aparelho físico desligando e religando Wi-Fi/4G | Em tela já carregada, exibe `stale` sem remover estação válida nem reenviar mutações; ao recuperar rede, `GET` restaura estado atualizado | Teste `503` em [staffEventDiscovery.test.cjs](../../app/tests/staffEventDiscovery.test.cjs) + `useStaffPolling` | Coberto em harness local; validação física pendente | `PENDENTE` |
| `MAT-09` | Preservação conservadora de operações com desfecho desconhecido (`dispatching`) | Falha de rede/timeout durante `POST` de chamada ou resolução | Intenção `dispatching` persiste em armazenamento seguro, trava novas mutações até reconciliação e **não realiza replay automático inseguro** | Intenção persistida em [staffOperationsService.js](../../app/services/staffOperationsService.js) | Coberto estaticamente; verificação física em aparelho pendente | `PENDENTE` |
| `MAT-10` | Cortes temporais e encerramentos (**D07**, **D09**, **C-01**, **C-02**, **C-12**) | Evento atingindo corte oficial (`official_ends_at`), margem operacional, fechamento controlado ou `closed` | **Corte oficial (`official_ends_at`, D07):** bloqueia novas admissões no evento, reentradas e novas entradas em filas (`acceptingNewEntries = false`). **Margem operacional (D07/C-02, 0–60 min até `operational_deadline_at`):** preserva **chamadas internas de participantes previamente aguardando** e **resoluções pendentes** na janela autorizada; ausência pós-corte não recoloca na fila (`C-01`). **Chamadas externas (D07/D09/C-12):** sem novas admissões após corte oficial; fechamento controlado antecipado encerra `waiting` externos sem avaliação, preservando `active` e filas/atendimentos internos até `admin_deadline_at`; resoluções externas pendentes seguem o contrato vigente (sem retorno à fila pós-corte). **Encerramento definitivo (`closed`, limite operacional/admin ou imediato D09):** bloqueia chamadas, encerra esperas, cancela pendências sem ausência/conclusão, finaliza participações abertas preservando conclusões e trava mutações no App (`effectivePhase === 'closed'`). | Testes PG linhas 442–467 + testes UI em [staffEntryControlScreen.test.cjs](../../app/tests/staffEntryControlScreen.test.cjs) e [PANORAMA_ARENAGO_IMPLEMENTACAO.md](../geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md) (§3.5–3.6) | Coberto em testes preparados; validação física pendente | `PENDENTE` |
| `REM-01` | Instalação e boot em dispositivo físico real fora da rede Metro | Build instalável (APK/IPA) + API remota HTTPS pública | App instalado abre sem Metro, autentica Staff e carrega eventos com `timezone` oficial | Checklist de apresentação (`app/app.json`, `eas.json` ausente) | Bloqueado aguardando build instalável + URL API remota HTTPS | `BLOQUEADO` *(dependência externa)* |
| `INT-01` | Jornada operacional Staff × Participante existente (9 passos completos) | Build instalado + API remota HTTPS + contas Staff e Participante | Sincronização completa da entrada até conclusão da experiência via polling (homologável **antes** de `PARTICIPANTE-02`) | Roteiro Seção 6.2 (passos 1–9) | Aguardando `REM-01` | `PENDENTE` |
| `INT-02` | Integração completa com `PARTICIPANTE-02` (Heliom) e notificações push | Entrega `PARTICIPANTE-02` + `StaffCallPublisher` concreto + dispositivos | Novos contadores `completedCount` (concluídos por experiência e estação, distintos de `waitingCount`), UI de estação do Participante, push remoto (`external_entry_called`, `station_called`), vibração/deduplicação e recebimento em segundo plano | Roteiro Seção 6.2 (`PARTICIPANTE-02`) | Aguardando entrega `PARTICIPANTE-02` | `PENDENTE` *(escopo Heliom)* |

---

## 8. Roteiro Resumido de Homologação Física Prioritária

1. **P0 — Fluxo principal Staff (build instalado + API HTTPS remota):** autenticar com 2 contas Staff distintas -> conferir `Seleção de Eventos` -> conferir `Painel Operacional` (`HOMOL-02`/`03` com zero, fila ativa e experiência sem estação) -> abrir `Controle de Entrada` (`HOMOL-04`, validar horário no fuso oficial do evento, ex. `America/Sao_Paulo`) -> chamar próximo e confirmar entrada -> abrir `Estação` (`HOMOL-01`), chamar próximo e confirmar conclusão verificando **Participante selecionado** no modal.
2. **P0 — Concorrência, cortes e operações alternativas:** testar ausência pré e pós-corte, remoção externa e interna, indisponibilidade/reativação de estação, divergência/invalidação de modal com 2 operadores e bloqueio pós-encerramento (`closed`).
3. **P0 — Revogação, segundo plano, rede e `dispatching`:** revogar concessão via Admin com tela ativa, com modal aberto e em segundo plano confirmando limpeza na revalidação por polling/consulta/retorno de foco; desligar e religar rede confirmando banner `stale` e bloqueio de replay em `dispatching`.
4. **P0 — Jornadas Staff × Participante:** homologar primeiramente a jornada existente de 9 passos via polling (`INT-01`) e, após integração da entrega de Heliom, homologar o conjunto integrado `PARTICIPANTE-02` + push (`INT-02`).

---

## 9. Arquivos Modificados na `STAFF-06` + Auditorias R1 e R2

- **Entrega inicial `STAFF-06` (`d206e2c`, preservada em [qa-evidence/STAFF-06-changes.diff](../../qa-evidence/STAFF-06-changes.diff)):**
  - `app/screens/staff/components/StaffStationSections.js`
  - `app/screens/staff/components/StaffEntrySections.js`
  - `app/screens/staff/StaffEntryControlRealScreen.js`
  - `app/tests/staffStationOperational.test.cjs`
  - `app/tests/staffEntryControlScreen.test.cjs`
  - `docs/staff/STAFF_06_PADRONIZACAO_HOMOLOGACAO_FINAL.md`
  - `qa-evidence/STAFF-06-changes.diff`
- **Correções da Auditoria Técnica R1 (`a8f5950`, preservadas em [qa-evidence/STAFF-06-audit-R1.diff](../../qa-evidence/STAFF-06-audit-R1.diff)):**
  - [backend/src/events/staff-queries.service.ts](../../backend/src/events/staff-queries.service.ts) (`AUD06-01`)
  - [backend/src/events/staff-queries.controller.ts](../../backend/src/events/staff-queries.controller.ts) (`AUD06-01`)
  - [backend/test/unit/staff-queries.test.ts](../../backend/test/unit/staff-queries.test.ts) (`AUD06-02`)
  - [backend/test/unit/staff-queries-http.test.ts](../../backend/test/unit/staff-queries-http.test.ts) (`AUD06-02`)
  - [backend/test/integration/staff-queries-http.integration.test.ts](../../backend/test/integration/staff-queries-http.integration.test.ts) (`AUD06-02`)
  - [app/services/staffEventsService.js](../../app/services/staffEventsService.js) (`AUD06-01` / `AUD06-02`)
  - [app/screens/staff/components/StaffEntrySections.js](../../app/screens/staff/components/StaffEntrySections.js) (`AUD06-02`)
  - [app/tests/staffEventDiscovery.test.cjs](../../app/tests/staffEventDiscovery.test.cjs) (`AUD06-01` / `AUD06-02`)
  - [app/tests/staffEntryControlScreen.test.cjs](../../app/tests/staffEntryControlScreen.test.cjs) (`AUD06-01` / `AUD06-02`)
  - [app/tests/staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs) (`AUD06-03`)
  - [docs/staff/STAFF_06_PADRONIZACAO_HOMOLOGACAO_FINAL.md](STAFF_06_PADRONIZACAO_HOMOLOGACAO_FINAL.md) (`AUD06-01` a `AUD06-06`)
  - [qa-evidence/STAFF-06-audit-R1.diff](../../qa-evidence/STAFF-06-audit-R1.diff)
- **Correções da Auditoria Técnica R2 (preservadas em [qa-evidence/STAFF-06-audit-R2.diff](../../qa-evidence/STAFF-06-audit-R2.diff)):**
  - [app/tests/staffStationOperational.test.cjs](../../app/tests/staffStationOperational.test.cjs) (`AUD06-07` / `AUD06-08`)
  - [app/tests/staffEventDiscovery.test.cjs](../../app/tests/staffEventDiscovery.test.cjs) (`AUD06-09`)
  - [docs/staff/STAFF_06_PADRONIZACAO_HOMOLOGACAO_FINAL.md](STAFF_06_PADRONIZACAO_HOMOLOGACAO_FINAL.md) (`AUD06-10` / `AUD06-11`)
  - [qa-evidence/STAFF-06-audit-R2.diff](../../qa-evidence/STAFF-06-audit-R2.diff) *(exclui a si próprio no diff; zero alterações em código de produção)*

---

## 10. Preparação Completa da Validação Focada (`AUD06-11` — Luna Medium / Responsável)

### 10.1. App (TAP + pré-verificação `qa/regression`)

1. **Pré-verificação obrigatória das dependências de harness e `react-test-renderer` em `qa/regression`:**
   - **Critério de recusa:** se qualquer teste TAP reportar `# SKIP` por ausência de dependências em `qa/regression`, a campanha **não** pode ser considerada aprovada.

```powershell
# Pré-verificação de dependências em qa/regression (sem alterar arquivos):
node -e "const p=require('./qa/regression/package.json'); const r=require('node:module').createRequire(require('path').resolve('qa/regression/package.json')); ['react','react-test-renderer','@react-navigation/core','@react-navigation/routers'].forEach(pkg=>r.resolve(pkg)); console.log('QA_REGRESSION_DEPS_OK');"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# Suítes focadas do App Staff (reporter TAP):
Push-Location app
node --test --test-reporter=tap tests/staffEventDiscovery.test.cjs tests/staffEntryControlScreen.test.cjs tests/staffStationOperational.test.cjs tests/roleRoutingIntegration.test.cjs
Pop-Location
```

### 10.2. Backend focado (ambiente unitário isolado + TAP + typecheck/lint/build)

- **Suítes unitárias diretamente dependentes de `GET /staff/events`:** `test/unit/staff-queries.test.ts` e `test/unit/staff-queries-http.test.ts`. *(Por inspeção estática em `backend/test/**/*.ts`, não existem outras suítes unitárias acopladas ao payload de `GET /api/v1/staff/events`; na camada de integração PostgreSQL, a suíte correspondente é `test/integration/staff-queries-http.integration.test.ts` linha 130.)*
- **Isolamento obrigatório sem listener/banco:**
  - `NODE_ENV=test`
  - `DATABASE_URL = DATABASE_DIRECT_URL = EVENTS_TEST_DATABASE_URL = 'postgresql://127.0.0.1:55439/arenago_unit_no_connection'`
  - Confirmar ausência de listener em `127.0.0.1:55439` antes de iniciar
  - Dotenv isolado (`DOTENV_CONFIG_PATH = os.devNull`, `DOTENV_CONFIG_OVERRIDE = 'false'`)
  - Quatro TTLs sintéticos de `60` segundos (`STAFF_IDEMPOTENCY_TTL_SECONDS`, `ADMIN_IDEMPOTENCY_TTL_SECONDS`, `PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS`, `EVALUATION_IDEMPOTENCY_TTL_SECONDS`)
  - `JWT_SECRET` e `JWT_TEMP_SECRET` sintéticos e distintos (`>= 32` caracteres) quando definidos explicitamente na sessão
  - Preservação e restauração integral das variáveis de ambiente do processo no bloco `finally`

```powershell
# Verificação prévia de ausência de listener na porta sintética 127.0.0.1:55439:
node -e "const net=require('node:net'); const s=net.connect({host:'127.0.0.1',port:55439}); s.on('connect',()=>{s.destroy(); console.error('PORT_55439_IN_USE'); process.exit(1);}); s.on('error',()=>{console.log('PORT_55439_FREE');});"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$names = @('NODE_ENV','DATABASE_URL','DATABASE_DIRECT_URL','EVENTS_TEST_DATABASE_URL',
  'DOTENV_CONFIG_PATH','DOTENV_CONFIG_OVERRIDE','STAFF_IDEMPOTENCY_TTL_SECONDS',
  'ADMIN_IDEMPOTENCY_TTL_SECONDS','PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS',
  'EVALUATION_IDEMPOTENCY_TTL_SECONDS','JWT_SECRET','JWT_TEMP_SECRET')
$saved = @{}
foreach ($name in $names) { $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
Push-Location backend
try {
  $env:NODE_ENV = 'test'
  $env:DOTENV_CONFIG_PATH = node -p "require('node:os').devNull"
  $env:DOTENV_CONFIG_OVERRIDE = 'false'
  $env:DATABASE_URL = 'postgresql://127.0.0.1:55439/arenago_unit_no_connection'
  $env:DATABASE_DIRECT_URL = $env:DATABASE_URL
  $env:EVENTS_TEST_DATABASE_URL = $env:DATABASE_URL
  foreach ($ttlName in $names | Where-Object { $_ -like '*TTL_SECONDS' }) {
    [Environment]::SetEnvironmentVariable($ttlName, '60', 'Process')
  }
  $env:JWT_SECRET = 'arenago-unit-synthetic-jwt-secret-distinct-key-0001'
  $env:JWT_TEMP_SECRET = 'arenago-unit-synthetic-temp-secret-distinct-key-0002'

  ./node_modules/.bin/tsx.cmd --tsconfig tsconfig.test.json --test --test-reporter=tap test/unit/staff-queries.test.ts test/unit/staff-queries-http.test.ts
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  ./node_modules/.bin/tsc.cmd --project tsconfig.json --noEmit --incremental false
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  npm.cmd run typecheck:test
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  npm.cmd run lint
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  npm.cmd run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') }
  Pop-Location
}
```

### 10.3. PostgreSQL (`arenago_events_test` — campanha autorizada em separado)

Os comandos e os 13 pré-requisitos completos estão na **Seção 5**. A futura campanha autorizada para o banco dedicado `127.0.0.1:55432/arenago_events_test` deverá executar **os 2 testes `HOMOL-02`** e **o teste `descoberta PostgreSQL` que valida `timezone`** (não utilizar `arenago_staff_homolog_20261111` como substituto).

---

## 11. Parecer Técnico Atual (`R2` — Pré-Validação Executada)

| Dimensão avaliada | Parecer | Justificativa |
|---|---|---|
| **Liberação para campanha de validação focada (`Luna Medium`)** | **`GO` para validação focada** | Fixtures R2 corrigidas (`AUD06-07` a `AUD06-09`), documentação alinhada a D07/D09 (`AUD06-10`) e preparação completa dos comandos App/Backend/PG (`AUD06-11`), sem alterações em produção. |
| **Integração `feature/staff-06-homologacao` na `develop` / Apresentação (04/12)** | `NO-GO provisório` | Condicionado à execução com sucesso (0 falhas e 0 skips) das suítes App e Backend preparadas na Seção 10, campanha PostgreSQL autorizada em `arenago_events_test` (2 `HOMOL-02` + 1 `descoberta PostgreSQL`) e homologação física em build instalado com API remota HTTPS. |

## 12. Campanha de Validação Automatizada Final (2026-12-04)

O responsável confirmou manualmente GPT-6 Luna com raciocínio Medium. A campanha executou a validação focada autorizada; o acesso a PostgreSQL permaneceu fora do escopo.

### Estado e preparação

- Branch: `feature/staff-06-homologacao`.
- HEAD local, `origin/feature/staff-06-homologacao` e `FETCH_HEAD`: `6914ad8e43aef2e838a253497438fcaec0047ae8`.
- O working tree estava limpo antes da campanha. O fetch confirmou a igualdade do HEAD local e remoto.
- As dependências `react`, `react-test-renderer`, `@react-navigation/core` e `@react-navigation/routers` resolveram em `qa/regression`; nenhuma dependência foi instalada.
- A porta sintética `127.0.0.1:55439` estava sem listener. O Backend usou `NODE_ENV=test`, URLs sintéticas idênticas, dotenv apontando para o dispositivo nulo, TTLs de 60 segundos e segredos JWT sintéticos distintos. As variáveis temporárias foram restauradas ao estado anterior em `finally`.
- O primeiro início do `tsx` falhou antes dos testes porque `os.userInfo()` retornou `ERR_SYSTEM_ERROR/ENOMEM` neste ambiente Windows. A execução focada foi retomada com preload temporário restrito ao processo filho, fornecendo `process.geteuid()` somente para evitar essa chamada usada pelo `tsx` ao nomear seu diretório temporário. O shim foi removido; código de produção e testes não foram alterados.

### Suítes focadas do App

Comando executado em `app/`: `node --test --test-reporter=tap tests/staffEventDiscovery.test.cjs tests/staffEntryControlScreen.test.cjs tests/staffStationOperational.test.cjs tests/roleRoutingIntegration.test.cjs`.

| Suíte | Resultado |
|---|---|
| `staffEventDiscovery.test.cjs` | Aprovada; incluída no TAP agregado |
| `staffEntryControlScreen.test.cjs` | Aprovada; incluída no TAP agregado |
| `staffStationOperational.test.cjs` | Aprovada; incluída no TAP agregado |
| `roleRoutingIntegration.test.cjs` | Aprovada; incluída no TAP agregado |
| **Total TAP focado** | **181 aprovados, 0 falhos, 0 ignorados, 0 cancelados; exit code 0; 75.297 ms** |

O Node TAP executado em um único processo não forneceu subtotais por arquivo; o exit code zero e o total consolidado confirmam a aprovação das quatro suítes. Foram observados avisos de depreciação de `react-test-renderer` e nomes de componente `default` nos stubs de navegação; não causaram falhas.

### Regressão completa adicional do App

Sob autorização explícita posterior, foi executado em `app/` `node --test --test-reporter=tap tests/*.test.cjs`: **1.390 aprovados, 0 falhos, 0 ignorados, 0 cancelados; exit code 0; 107.190 ms**. Esse resultado é registrado separadamente e não somado ao TAP focado, pois as suítes focadas estão contidas na regressão completa.

### Backend focado

Comando executado em `backend/`: `node_modules/.bin/tsx.cmd --tsconfig tsconfig.test.json --test --test-reporter=tap test/unit/staff-queries.test.ts test/unit/staff-queries-http.test.ts`.

Resultado: **29 aprovados, 0 falhos, 0 ignorados, 0 cancelados; exit code 0; 4.382 ms**. Os testes cobriram timezone, `effectivePhase`, autorização, isolamento, campos privados e `Cache-Control: no-store`. As chamadas HTTP usaram servidor local simulado. Nenhum banco PostgreSQL foi consultado.

A regressão unitária completa do Backend não foi executada: uma tentativa de iniciar essa etapa expandida foi recusada pelo controle de execução antes do início do processo de testes. A campanha focada acima foi executada com sucesso.

### Qualidade do Backend

| Verificação | Código | Duração | Resultado |
|---|---:|---:|---|
| Typecheck de produção (`tsc --project tsconfig.json --noEmit --incremental false`) | 0 | 5.555 ms | Aprovado |
| Typecheck de testes (`npm run typecheck:test`) | 0 | 8.061 ms | Aprovado |
| ESLint (`npm run lint`) | 1 | 9.717 ms | Falhou em `backend/test/integration/participations-creation.integration.test.ts:150:27`, regra `preserve-caught-error` (um erro, zero avisos) |
| Build local (`npm run build`) | 0 | 8.759 ms | Aprovado; sem distribuição ou deploy |

O erro do lint está fora dos arquivos alterados pela STAFF-06. Não houve correção durante a validação.

### Integridade das evidências

Os três patches históricos não foram modificados. Cada patch passou em `git apply --reverse --check` contra o snapshot do respectivo commit filho (`d206e2c`, `a8f5950` e `6914ad8`). `git diff --check` dos commits correspondentes apontou whitespace final em linhas vazias adicionadas nos patches históricos; esses avisos preexistentes foram preservados.

SHA-256:

- `STAFF-06-changes.diff`: `5D91D3DD687F7CD3EBC2299D2C04C30E9A5D069BF880F5C251AC6A281634AD7D`
- `STAFF-06-audit-R1.diff`: `0AC93B3E8D3FF0E072BA56E0DF643F3D290FD27A345F144A5E15E41D5D23918A`
- `STAFF-06-audit-R2.diff`: `E947675B95FAFF1F2B983B7172CB2F1E1DF4F93F34260840BFE964FC610FCD7F`

### Parecer

**NO-GO para executar ou aprovar a campanha PostgreSQL nesta etapa.** Nenhuma conexão foi aberta para PostgreSQL, Neon ou serviço externo. Permanecem necessários autorização específica do responsável e confirmação independente do banco dedicado `127.0.0.1:55432/arenago_events_test`, suas migrations, fixtures e preservação dos dados históricos.

O branch e o HEAD permaneceram inalterados; não houve staging, commit, push, merge, migrations ou alterações em código/testes. O índice Git permaneceu sem staging. Ao final, `backend/.expo/` apareceu como diretório não rastreado, contendo apenas `README.md` e `settings.json` padrão do Expo; foi preservado sem alterações. O lint continua pendente de correção por uma tarefa apropriada.

## 13. Regularização e complemento de usabilidade

### Lint

A base `86d58af` e o R2 `6914ad8` contêm o mesmo blob de `participations-creation.integration.test.ts` (`62ef8b796f7ed38ac92abcb4e21d05e2272a867d`). A `develop` mudou outros cenários do arquivo e trouxe o mesmo `rollbackLocker`. O erro `preserve-caught-error` antecede a STAFF-06.

O `AggregateError` mantém `[primary, rollbackError]` nessa ordem e recebe `{ cause: rollbackError }` como terceiro argumento, conforme a regra ESLint instalada para esse construtor. O caminho de rollback bem-sucedido continua relançando `primary` e a liberação do cliente continua no `finally` do chamador. A correção foi conferida no código da regra. A aprovação do lint depende da execução posterior.

### Histórico do preload da campanha focada

O primeiro processo encerrou antes de executar testes com `SystemError [ERR_SYSTEM_ERROR]: A system error occurred: uv_os_get_passwd returned ENOMEM (not enough memory)`. No Windows daquela execução, `process.geteuid` estava ausente e `os.userInfo()` também falhava em uma chamada isolada. O `tsx` usava esse resultado para montar o nome do diretório temporário.

O arquivo CJS carregado por `NODE_OPTIONS=--require=…` na execução de 29 testes continha exatamente:

```javascript
Object.defineProperty(process,"geteuid",{value:()=>0,configurable:true});
```

O preload definiu uma função ausente. Qualquer código no processo que a chamasse veria um UID efetivo sintético igual a zero. Isso simula o valor retornado pela API JavaScript e pode afetar detecção de plataforma, cache e caminhos que inspecionem identidade. A chamada não muda a conta, o token de acesso, as permissões do Windows ou a identidade HTTP. Na inspeção dos fontes e testes do Backend não apareceu uso de `geteuid` ou `userInfo`. O TAP confirma 29 aprovações naquele ambiente modificado, com a limitação de que a alteração era visível a todo o processo.

O comando posterior para regressão unitária completa preparava o mesmo tipo de shim e foi recusado antes de iniciar. É uma tentativa distinta e não gerou resultados. O preload da execução focada foi removido ao final e `NODE_OPTIONS` foi restaurado. Nesta rodada, a verificação encontrou `NODE_OPTIONS` ausente e zero arquivos temporários com o nome do preload.

Na próxima validação focada, usar um ambiente suportado em que `node -e "require('node:os').userInfo()"` termine com sucesso e executar somente as duas suítes Backend focadas com o runner original. Se esse pré-requisito falhar, registrar o bloqueio de ambiente. Isso também permite confirmar o contrato aditivo desta rodada sem o preload.

### Seleção de Eventos Staff

- A lista agrupa por `effectivePhase` e usa `status` em respostas antigas. Aberto e encerramento residual vêm primeiro. Em cada grupo ativo, o início oficial mais cedo vem primeiro. Agendados e não prontos mantêm suas indicações.
- O HTTP acrescenta `startsAt` e `effectiveClosedAt`, em UTC, preservando os microssegundos da projeção. O último campo usa o primeiro prazo entre `operational_deadline_at` e `admin_deadline_at`, quando esse instante já foi atingido no snapshot que determinou a fase. No fechamento imediato o prazo administrativo coincide com a solicitação. No controlado, vale o prazo residual. No temporal, vale o limite operacional, que pode ser posterior ao fim oficial. A referência representa o fim efetivo segundo a regra, não o momento em que um regularizador gravou o fechamento. Um registro marcado como fechado com prazo ainda futuro recebe `null`, assim como fases ainda ativas.
- O histórico ordena a referência de encerramento da mais recente à mais antiga. Datas ausentes ficam depois das conhecidas e empates usam o ID. O parser aceita respostas antigas sem os novos campos e recusa valores temporais inválidos.
- A tela exibe só o primeiro registro do histórico por padrão. `Ver mais` e `Ver menos` controlam a expansão, mantida durante o polling de 60 s. O estado é vinculado à conta e à sessão verificadas. A guarda existente descarta respostas antigas e oculta os dados na revogação. Os cards, botões e navegação para o painel foram reaproveitados.

### Compatibilidade com a develop

Após o fetch, a STAFF-06 está em `6914ad8e43aef2e838a253497438fcaec0047ae8` e `origin/develop` em `643550c792d19917574fb2e6b8ac42da8de38d09`. A base comum é `86d58afa7343de9c43187f8bc1f2f2588f6a323f`. São três commits exclusivos Staff e quatro exclusivos da develop (`7fab1b6`, `e85bd31`, `46eca9e`, `643550c`).

| Área compartilhada | Inspeção e implicação |
|---|---|
| `AuthContext`, autenticação e `roleRoutingIntegration` | A develop acrescenta matrícula TOTP e sessão de permissões Admin. A identidade verificada, o epoch e a revisão usados pela lista Staff permanecem no contexto. O harness de rotas e o helper de questionário ganharam suporte para fluxos Admin. Usar as versões da develop e verificar roteamento Staff, perda de sessão e isolamento entre papéis. |
| `AdminLiveUI` | A develop habilita a ação de catálogo. Os ícones, cards e estilos usados por Staff conservam suas interfaces. |
| `configurationProjection` e `rollbackLocker` | São os dois arquivos alterados em ambos os lados após a inclusão deste complemento. `git apply --check` do diff desde a base, nos snapshots desses arquivos na develop, passou. Preservar `experience_template_id AS "templateId"` e as mudanças de cenários de participação da develop. O DTO Admin continua selecionando seus campos explicitamente. |
| Dependências | A develop acrescenta `expo-file-system`, `expo-sharing` e `qrcode-generator`. Manter manifests e lockfiles da develop juntos e conferir a resolução no ambiente de validação do responsável. |
| Operações Staff e fixtures | A confirmação de entrada da develop trava o perfil antes da decisão temporal e captura a faixa etária no ingresso. O fixture unitário acompanha essa sequência. Validar `staff-entry-call.test.ts` e a tela de entrada com esses itens juntos. |
| Migrations | A 0009 acrescenta catálogo e vínculo opcional em `experiences`. A 0010 acrescenta propósito e vínculos em tokens TOTP. Nenhuma cria timestamp de fechamento de evento ou altera a consulta Staff selecionada diretamente. Preservar o journal e o schema da develop. |

### Integração manual e validações posteriores

1. Revisar o diff local, a seção 12, a evidência de validação existente e o [patch incremental desta regularização](../../qa-evidence/STAFF-06-regularizacao-changes.diff). O patch parte do R2 e inclui as seções 12 e 13 do relatório. Manter `backend/.expo/` e a custódia privada fora da publicação. Conferir os hashes da seção 12 antes de publicar os artefatos.
2. O responsável publica pelo VSCode os arquivos revisados da Staff e prepara a integração em uma branch a partir do HEAD atualizado da develop. Preservar os três commits históricos e as mudanças Admin. Conferir os dois arquivos em comum e confirmar que lockfiles, fixtures, autenticação e migrations continuam correspondendo à develop. Registrar o HEAD candidato antes da campanha.
3. Com Luna Medium e ambiente isolado, executar lint, typecheck de produção, typecheck de testes e build local. Executar as quatro suítes App da seção 10.1. Depois da integração, incluir `auth.test.cjs` pela mudança em autenticação e usar a versão integrada de `roleRoutingIntegration.test.cjs`, que já faz parte das quatro suítes.
4. Executar as duas suítes Backend focadas da seção 10.2 com o runner original e as unitárias `admin-configuration.test.ts` e `staff-entry-call.test.ts` para a projeção e a confirmação de entrada. Na branch integrada, incluir as unitárias `totp-enrollment-http.test.ts` e `totp-enrollment-service.test.ts` para a composição de autenticação. Acompanhar sucesso, falhas, skips e códigos de saída. Os números da seção 12 pertencem ao R2.

### PostgreSQL e parecer

Campanha PostgreSQL pendente de autorização própria. Em `127.0.0.1:55432/arenago_events_test`, executar somente os três casos existentes de `staff-queries-http.integration.test.ts` com o filtro `^(HOMOL-02 PostgreSQL|descoberta PostgreSQL)`:

- `HOMOL-02 PostgreSQL resumo por experiência conta somente waiting e coincide com getQueue`.
- `HOMOL-02 PostgreSQL resumo e autorização usam o mesmo snapshot`.
- `descoberta PostgreSQL isola concessões por conta e reflete revogação`.

Aplicam-se os 13 pré-requisitos da seção 5. Para validar sobre a develop integrada, conferir também que o banco dedicado corresponde à linhagem da branch até 0010, inclusive a coluna `experiences.experience_template_id` da 0009 e o esquema de matrícula TOTP da 0010. A suíte carrega `EventsModule` e `AuthModule`, embora os três casos não operem o catálogo ou a matrícula. Se schema, identidade, fixtures por ID ou snapshots de dados históricos não estiverem confirmados, interromper a campanha. A preparação de schema, quando necessária, pertence a uma operação autorizada em separado.

**GO para revisão e publicação manual da proposta como alteração pendente de validação. NO-GO para aprovação final da integração ou campanha PostgreSQL nesta etapa.** A revisão desta rodada foi estática. Não foram executados testes, lint, typechecks, build, migrations ou consultas a banco. A seção 12, sua evidência cumulativa, os três patches históricos e `backend/.expo/` foram preservados.

## 14. Validação da develop integrada e regularização do lint

O responsável executou manualmente as campanhas no terminal Windows, sem preload artificial, sobre `develop` em `b8d04bd18d196919798f7daebb35a0eb12a1b677`. A branch estava sete commits à frente de `origin/develop` (`643550c792d19917574fb2e6b8ac42da8de38d09`). A aprovação visual da organização de Eventos Staff foi informada pelo responsável.

| Campanha manual sobre b8d04bd | Aprovados | Falhos | Ignorados | Cancelados | Código | Duração |
|---|---:|---:|---:|---:|---:|---:|
| App integrado focado | 253 | 0 | 0 | 0 | 0 | Não informada |
| Backend integrado focado | 167 | 0 | 0 | 0 | 0 | Não informada |
| Typecheck de produção | — | — | — | — | 0 | 6.666 ms |
| Typecheck de testes | — | — | — | — | 0 | 11.524 ms |
| Build local | — | — | — | — | 0 | 10.025 ms |
| Lint antes da regularização | — | — | — | — | 1 | 8.339 ms |

As duas campanhas manuais somam 420 testes distintos nessa árvore. O lint manual encontrou sete erros e zero avisos, todos em trechos presentes na base administrativa `643550c`, conforme auditoria independente informada pelo responsável. A correção anterior de `rollbackLocker` eliminou o apontamento original de `preserve-caught-error`. Os resultados históricos da seção 12 pertencem a outra árvore.

Nesta rodada foram corrigidos os sete apontamentos sem alteração de regras de negócio. A projeção de experiência omite `templateId` físico nulo por cópia, preservando o objeto de entrada. As validações de modelos inspecionam pontos de código para manter os mesmos limites e recusas de controle e surrogate isolado. A proteção CSV conserva os prefixos ASCII e fullwidth após espaços, controles e invisíveis, além de proteger qualquer célula iniciada por tabulação, CR ou LF. O `AggregateError` da limpeza ADMIN-08 conserva as duas exceções e recebe a falha de rollback em `cause`. O helper de transação propaga o resultado ou os erros depois de liberar o cliente, preservando ordem e identidade de falha única.

O Codex executou nesta árvore modificada `npm.cmd run lint`, `tsc.cmd --project tsconfig.json --noEmit --incremental false` e `npm.cmd run typecheck:test`. Os três comandos terminaram com código 0. Os tempos observados foram cerca de 8,6 s, 7,0 s e 10,2 s, respectivamente. Foram preparados testes focados adicionais para Unicode, CSV e transações. Eles ainda não foram executados. `os.userInfo()` falhou no ambiente Codex no preflight da campanha anterior e nenhum preload foi usado nesta rodada.

As suítes diretamente afetadas para execução manual são `backend/test/unit/admin-configuration.test.ts`, `admin-experience-templates.test.ts`, `admin-general-bi.test.ts` e `fixture-lock-transaction.test.ts`. `admin-general-bi.test.ts` cobre a exportação CSV. Executá-las com o ambiente sintético isolado da seção 10.2, após confirmar `os.userInfo()` no terminal do responsável. Registrar contagens, skips e duração. O build de b8d04bd foi aprovado manualmente antes destas alterações de lint e permanece pendente de execução na nova árvore se exigido como gate de publicação.

Relatórios TAP brutos locais ficam fora do Git. A evidência desta campanha está em [STAFF-06-validacao-integrada.md](../../qa-evidence/STAFF-06-validacao-integrada.md). A regularização possui [patch incremental próprio](../../qa-evidence/STAFF-06-lint-regularizacao.diff). Os patches históricos da STAFF-06 não foram modificados.

**GO para validação focada da regularização. NO-GO para publicação da develop até os testes focados e o gate de build exigido pelo responsável serem comprovados na árvore corrigida.** PostgreSQL e homologação física permanecem campanhas separadas.

## 15. Encerramento documental da STAFF-06

O responsável informou validação manual no HEAD `b8d04bd18d196919798f7daebb35a0eb12a1b677`, branch `develop`, sete commits à frente da referência `origin/develop` `643550c792d19917574fb2e6b8ac42da8de38d09`. App integrado: 253 aprovados, zero falhas, skips, cancelamentos e todo, TAP 105599.3848 ms, exit 0. Backend integrado: 167 aprovados, zero falhas, skips, cancelamentos e todo, TAP 4324.4225 ms, duração externa 4563 ms, exit 0. `os.userInfo()` funcionou, porta 55439 livre, sem preload, ambiente restaurado. Typecheck produção exit 0 em 6666 ms, typecheck testes exit 0 em 11524 ms, build exit 0 em 10025 ms. Lint pré-regularização exit 1 em 8339 ms, sete erros e zero avisos, todos preexistentes à integração Staff.

Após a regularização, o responsável informou cinco suítes focadas, `admin-configuration.test.ts`, `admin-experience-templates.test.ts`, `admin-general-bi.test.ts`, `admin-general-bi-http.test.ts` e `fixture-lock-transaction.test.ts`, com 166 aprovados, zero falhas, skips, cancelamentos e todo, TAP 3346.9371 ms, externo 3612 ms, exit 0, sem preload e em ambiente sintético isolado. Build final exit 0 em 9050 ms. Lint, ambos typechecks, diff check e aplicação reversa do patch passaram, sem duração informada nesta execução.

O responsável informou HOMOL-02 PostgreSQL aprovada em PostgreSQL 18.6, host 127.0.0.1, porta 55432, banco `arenago_events_test`, role `arenago` sem privilégios elevados. Migration 0010 autorizada explicitamente e aplicada pelo migrador oficial. Dez migrations registradas. Hash 0010 `03c358110a3233ef2006aa0faa27b47916ae2c7b646ce9bc3fc800a0e3b61afd`. Backup custom anterior à 0010: `arenago_events_test-pre-0010-20261204-162813.dump`, SHA-256 `5322c5e8db314ad28263455cd5e1efb1277c69d28eee9d3039ddf4796fc9e54c`. Catálogo validado, restauração completa não testada. Os três casos PostgreSQL passaram, zero falhas, skips, cancelamentos e todo, TAP 4832.2537 ms, externo 5067 ms, exit 0. Comparação de 28 tabelas public/drizzle não encontrou divergência de contagens e hashes agregados de registros. Não cobre sequências ou todos objetos internos.

As campanhas totalizam 589 aprovações de execução, com sobreposição entre suítes, sem afirmar 589 casos distintos e sem atribuí-los a um único snapshot.

| Cenário | Estado e limite |
|---|---|
| App integrado | 253/253 manual no HEAD b8d04bd |
| Backend integrado | 167/167 manual no HEAD b8d04bd |
| Regressões focadas da regularização | 166/166 manuais após correção |
| Lint, typechecks e builds | Exit 0 conforme registros manuais e checks reportados pelo executor |
| HOMOL-02 e descoberta PostgreSQL | 3/3 manuais, banco dedicado arenago_events_test |
| Organização visual Eventos Staff | Aprovada no emulador pelo responsável |
| effectiveClosedAt não nulo | Cobertura pendente. A descoberta atual confirma nulo em evento ativo |
| Backup | Listagem de catálogo aprovada, restore completo pendente |
| App instalável com API HTTPS | Homologação física pendente |
| PARTICIPANTE-02 e push Heliom | Fora da conclusão STAFF-06 |

**GO para encerramento técnico automatizado STAFF-06 e publicação manual das alterações documentadas. NO-GO para declarar prontidão de produção.** A lista de publicação exclui `staff06-app-integrado.tap`, `backend/.expo/`, backups, credenciais e custódias privadas. Os patches históricos são preservados.
