# ArenaGo — STAFF-06 | Padronização Final e Homologação Física

## 1. Objetivo e Escopo

Consolidar o acabamento visual e de usabilidade do módulo Staff, organizar e validar as homologações complementares (em especial **HOMOL-02** em SQL real, revogação de acesso, retomada do aplicativo e perda/recuperação de conexão) e preparar a versão final para homologação física em dispositivo instalado visando a apresentação na **UNDB em 04/12/2026** (marco candidato em **02/12/2026**).

Fora de escopo: reconstrução do módulo Staff, criação de novas regras de negócio, alterações em Admin ou Participante (`PARTICIPANTE-02`), implementação de transporte push/FCM/APNs/workers/outbox, `HOMOL-05` definitiva, arquitetura `C2` ou declarações de prontidão para produção.

---

## 2. Estado Inicial do Repositório

- **Branch de trabalho:** `feature/staff-06-homologacao`, criada a partir de `origin/develop`.
- **Commit-base confirmado em `origin/develop`:** `86d58afa7343de9c43187f8bc1f2f2588f6a323f` (`merge: integra STAFF-05 da develop na branch administrativa`).
- **Relação com a base de referência (`af76cd3b9737d3334ba49892774f1d76c9f9ff69`):**
  - `210cd019c4da75e0579c66bf346512889538a1e4`: encerramento funcional STAFF-05.
  - `bb5501d3929a8c072e5fe67b4e8dfeeb259add8c`: encerramento documental STAFF-05.
  - `ba7c9916d2d73c1183cc252ab5c7b6b2ac9e0dca`: `STAFF-PUSH-BRIDGE` (`StaffCallPublisher` no-op).
  - `af76cd3b9737d3334ba49892774f1d76c9f9ff69`: merge definitivo da STAFF-05 + bridge na `develop` (também integrado na `feature/heliom-participante-ux`).
  - `757eb77` e `86d58af`: integrações administrativas subsequentes (`ADMIN-10.1`, perfil agregado do público) sem alteração no módulo Staff.
- **Working tree na criação da branch:** limpo.

---

## 3. Referências Consultadas

- [AGENTS.md](../AGENTS.md) e [app/CLAUDE.md](../app/CLAUDE.md)
- [PANORAMA_ARENAGO_IMPLEMENTACAO.md](./PANORAMA_ARENAGO_IMPLEMENTACAO.md)
- [STAFF_04_SINCRONIZACAO_FEEDBACK_SEGURO.md](./STAFF_04_SINCRONIZACAO_FEEDBACK_SEGURO.md)
- [STAFF_05_CONCORRENCIA_REGRAS_OPERACIONAIS_CRITICAS.md](./STAFF_05_CONCORRENCIA_REGRAS_OPERACIONAIS_CRITICAS.md)
- [STAFF_PUSH_BRIDGE_IMPLEMENTACAO.md](./STAFF_PUSH_BRIDGE_IMPLEMENTACAO.md)
- Telas/componentes Staff reais: [StaffEventsNavigator.js](../app/screens/staff/StaffEventsNavigator.js), [StaffEntryControlRealScreen.js](../app/screens/staff/StaffEntryControlRealScreen.js), [StaffStationOperationalScreen.js](../app/screens/staff/StaffStationOperationalScreen.js), [StaffStationSections.js](../app/screens/staff/components/StaffStationSections.js), [StaffEntrySections.js](../app/screens/staff/components/StaffEntrySections.js), [StaffSyncFeedback.js](../app/screens/staff/components/StaffSyncFeedback.js), [app/app.json](../app/app.json) e [staff-queries-http.integration.test.ts](../backend/test/integration/staff-queries-http.integration.test.ts).

---

## 4. Inspeção do Bloco A — Acabamento Visual e Usabilidade

### Problemas concretos encontrados

1. **`StationConfirmModal` sem nome do participante alvo ([StaffStationSections.js](../app/screens/staff/components/StaffStationSections.js)):** enquanto `EntryConfirmModal` ([StaffEntrySections.js](../app/screens/staff/components/StaffEntrySections.js)) apresenta claramente `Participante selecionado` e o `displayName` antes de confirmar entrada/ausência/remoção, `StationConfirmModal` exibia apenas título e texto genérico ao confirmar `Concluir experiência?`, `Marcar ausência?` ou `Remover da fila?`. Em aparelhos reais ou listas dinâmicas, mostrar explicitamente o participante alvo dentro do modal reduz erro humano sem alterar contratos.
2. **Prop `timeZone` ausente no cartão da chamada externa ([StaffEntrySections.js](../app/screens/staff/components/StaffEntrySections.js) e [StaffEntryControlRealScreen.js](../app/screens/staff/StaffEntryControlRealScreen.js)):** `formatEntryCallTimestamp` já suporta `{ timeZone }`, mas `EntryCurrentCallCard` a invocava sem passar o fuso do evento caso presente.

### Alterações planejadas e aplicadas

- Em [StaffStationSections.js](../app/screens/staff/components/StaffStationSections.js): exibido o cartão interno `Participante selecionado` + `dialog.observed.pending.displayName` em `StationConfirmModal` para ações sobre chamada (`complete`, `absent`, `remove_called`), reutilizando exatamente os tokens visuais de `EntryConfirmModal`.
- Em [StaffEntrySections.js](../app/screens/staff/components/StaffEntrySections.js) e [StaffEntryControlRealScreen.js](../app/screens/staff/StaffEntryControlRealScreen.js): adicionada prop opcional retrocompatível `timeZone` em `EntryCurrentCallCard`, repassando `event?.timezone` quando disponível para `formatEntryCallTimestamp`.
- Nenhuma funcionalidade existente removida, nenhuma regra operacional modificada e nenhuma alteração em Admin, Participante (`PARTICIPANTE-02`), `StaffCallPublisher` ou backend.

---

## 5. Bloco B — HOMOL-02 e Homologações Complementares

### Situação da HOMOL-02 (contagem `waitingCount` por experiência em PostgreSQL real)

- **Contrato verificado:** `GET /api/v1/staff/events/:eventId/stations` retorna `{ eventId, stations, experienceQueues }` onde `experienceQueues` lista `{ experienceId, waitingCount }` para **todas** as experiências do evento (inclusive experiências sem estação e com `0` aguardando), contando exclusivamente entradas `waiting` (excluindo `called`/`closed` e sem multiplicar pelo número de estações), sob `REPEATABLE READ READ ONLY` e `Cache-Control: no-store`.
- **Testes PostgreSQL existentes identificados em [staff-queries-http.integration.test.ts](../backend/test/integration/staff-queries-http.integration.test.ts):**
  - `HOMOL-02 PostgreSQL resumo por experiência conta somente waiting e coincide com getQueue`
  - `HOMOL-02 PostgreSQL resumo e autorização usam o mesmo snapshot`
  - Cenário adicional já existente na mesma suíte cobrindo experiência sem estação (`stations: [], experienceQueues: [{ experienceId, waitingCount: 0 }]`) e isolamento entre eventos.
- **Procedimento seguro de execução física da HOMOL-02 (mediante autorização expressa do responsável e confirmação de `127.0.0.1:55432/arenago_events_test`):**
  ```powershell
  Push-Location backend
  # Com NODE_ENV=test e DATABASE_URL = DATABASE_DIRECT_URL = EVENTS_TEST_DATABASE_URL apontando para 127.0.0.1:55432/arenago_events_test
  ./node_modules/.bin/tsx.cmd --tsconfig tsconfig.test.json --test --test-concurrency=1 test/integration/staff-queries-http.integration.test.ts
  Pop-Location
  ```
- **Limitação registrada:** esta rodada **não** conectou ao PostgreSQL nem executou a suíte acima; portanto, os cenários SQL reais da HOMOL-02 permanecem `PENDENTE` de execução autorizada.

---

## 6. Bloco C — Ambiente de Apresentação e Homologação Física

- **Estado inspecionado do projeto Expo ([app/app.json](../app/app.json)):**
  - `name`: `"app"`, `slug`: `"app"`, `version`: `"1.0.0"`, `orientation`: `"portrait"`.
  - Permissões declaradas: câmera iOS/Android (`QR Code` de acesso aos eventos).
  - Arquivo `app/eas.json`: **ausente** neste checkout.
- **Dependências do responsável (infraestrutura e distribuição):**
  - Prover API remota HTTPS pública compatível (não usar `localhost` nem IP local em dispositivo final sem certificação HTTPS ou rede dedicada).
  - Definir build instalável (APK Android / IPA) quando disponível — **Expo Go, Metro local, emulador e testes de renderização não substituem o aplicativo instalado**.
  - Provisionar massa sintética no ambiente autorizado (evento aberto e pronto, 2 contas Staff distintas, 2 contas Participante de teste, experiência com 2 estações e 2ª experiência para isolamento).
- **Dependências de Heliom (`PARTICIPANTE-02`):**
  - Infraestrutura push (`StaffCallPublisher` / workers / tokens) e confirmação visual final no aplicativo do Participante para a jornada integrada completa (Seção 7.4).

---

## 7. Matriz de Homologação Final

### Categoria A — Validação Automatizada

| ID | Descrição | Ambiente / Ferramenta | Resultado esperado | Resultado obtido | Status |
|---|---|---|---|---|---|
| `AUT-01` | Regressão histórica base (`STAFF-05` concluída) | `develop` (`210cd01` / `bb5501d`) | App 1.365/1.365, Backend 1.375/1.375, QA 52/52, PG 8/8 | Registrado como histórico (não reexecutado na STAFF-06) | `APROVADO` *(histórico)* |
| `AUT-02` | Checagens estáticas da STAFF-06 (`node --check`, `@babel/parser`, `git diff --check`, `git apply --check --reverse`) | Checkout `feature/staff-06-homologacao` | Sem erros de sintaxe, JSX ou patch | Executado com exit `0` | `APROVADO` |
| `AUT-03` | Testes focados do App para acabamento STAFF-06 (`staffStationOperational.test.cjs`, `staffEntryControlScreen.test.cjs`, `roleRoutingIntegration.test.cjs`) | `app/` (`NODE_ENV=test`) | 0 falhas, sem skips | Aguardando autorização de execução | `PENDENTE` |
| `AUT-04` | Consulta SQL real `HOMOL-02` (`staff-queries-http.integration.test.ts`) | PostgreSQL local dedicado `127.0.0.1:55432/arenago_events_test` | Passar todos os cenários `HOMOL-02` e limpeza automática | Aguardando autorização de banco | `PENDENTE` |

### Categoria B — Homologação Funcional Local

| ID | Descrição | Pré-condições | Resultado esperado | Status |
|---|---|---|---|---|
| `LOC-01` | Concorrência dupla estação, mesma estação, modal obsoleto, Controle de Entrada e chamada vs disponibilidade (`STAFF-05`) | 2 contas Staff autorizadas em homologação local | 5/5 fluxos aprovados | `APROVADO` *(histórico STAFF-05)* |
| `LOC-02` | `HOMOL-01` (botão violeta estação) e `HOMOL-04` (botão chamada externa) — disponível, pressionado, desabilitado e duplo toque | Build/cliente conectado em evento sintético | Contraste legível, zero duplicação | `PENDENTE` *(conferência visual final)* |
| `LOC-03` | `HOMOL-03` (independência Controle de Entrada × Estações + D06) | Evento sintético com fila externa ativa | Contagens independentes e D06 íntegro | `PENDENTE` *(conferência final)* |

### Categoria C — Homologação Física Remota (Aplicativo Instalado)

| ID | Descrição | Dispositivo / Ambiente | Resultado esperado | Status |
|---|---|---|---|---|
| `REM-01` | Instalação de APK/build em dispositivo físico fora da rede Metro | Build instalável + API remota HTTPS | Abertura estável, login e `/staff/events` OK | `BLOQUEADO` *(build instalável e URL API remota aguardando responsável)* |
| `REM-02` | Operação completa no build instalado (Painel, Controle de Entrada, Estação, modais com nome do participante) | 2 contas Staff distintas em API remota HTTPS | Estados sincronizados, modais exibem nome alvo e confirmam | `PENDENTE` |
| `REM-03` | Revogação de concessão Staff (tela ativa, modal aberto e retomada em segundo plano) | Fluxo Admin autorizado + app Staff em aparelho separado | Limpeza imediata de dados protegidos e recusa de mutações futuras | `PENDENTE` |
| `REM-04` | Retomada pós-segundo plano e perda/recuperação de rede (sem reenviar mutação `dispatching`) | Aparelho físico com alternância de foco/rede | Banner `stale`, recuperação GET sem replay inseguro | `PENDENTE` |

### Categoria D — Homologação Integrada Final (Staff × Participante)

| ID | Descrição | Dependência | Resultado esperado | Status |
|---|---|---|---|---|
| `INT-01` | Jornada integrada 15 passos (ingresso Participante -> fila externa -> chamada Staff -> confirmação -> Arena -> fila experiência -> chamada estação -> conclusão -> saída) | Dispositivos Staff + Participante + entrega Heliom (`PARTICIPANTE-02`) | Correspondência fiel em ambos os apps | `PENDENTE` *(integração com `PARTICIPANTE-02`)* |
| `INT-02` | Recebimento de notificação push e vibração física nas chamadas (`external_entry_called`, `station_called`) | `PARTICIPANTE-02` (provider substituindo no-op em `StaffCallPublicationModule`) | Notificação entregue quando implementado por Heliom | `PENDENTE` *(escopo Heliom)* |

---

## 8. Roteiro Resumido de Homologação Física Prioritária

1. **P0 — Fluxo principal Staff (build instalado + API HTTPS remota):** login com 2 contas Staff distintas -> conferir `Seleção de Eventos` -> abrir `Painel Operacional` (`HOMOL-02`/`03`) -> abrir `Controle de Entrada` (`HOMOL-04`, horário no fuso do evento) -> chamar próximo, confirmar entrada -> abrir `Estação` (`HOMOL-01`), chamar próximo, confirmar conclusão conferindo **Participante selecionado** no modal.
2. **P0 — Operações alternativas:** testar ausência antes e pós-corte, remoção externa e interna, indisponibilidade/reativação de estação, modal obsoleto com 2 operadores e encerramento.
3. **P0 — Revogação, segundo plano e rede:** revogar concessão via Admin com tela/modal aberto; alternar segundo plano; desligar e religar rede verificando banner `stale` e ausência de reenvio automático.
4. **P0 — Jornada integrada (15 passos com Heliom):** validar passo a passo Participante × Staff quando a entrega `PARTICIPANTE-02` estiver disponível no ambiente candidato.

---

## 9. Arquivos Modificados, Evidência e Limitações

- **Arquivos modificados/criados na STAFF-06:**
  - [app/screens/staff/components/StaffStationSections.js](../app/screens/staff/components/StaffStationSections.js)
  - [app/screens/staff/components/StaffEntrySections.js](../app/screens/staff/components/StaffEntrySections.js)
  - [app/screens/staff/StaffEntryControlRealScreen.js](../app/screens/staff/StaffEntryControlRealScreen.js)
  - [app/tests/staffStationOperational.test.cjs](../app/tests/staffStationOperational.test.cjs)
  - [app/tests/staffEntryControlScreen.test.cjs](../app/tests/staffEntryControlScreen.test.cjs)
  - [docs/STAFF_06_PADRONIZACAO_HOMOLOGACAO_FINAL.md](./STAFF_06_PADRONIZACAO_HOMOLOGACAO_FINAL.md) *(novo)*
  - [qa-evidence/STAFF-06-changes.diff](../qa-evidence/STAFF-06-changes.diff) *(novo, excluindo a si próprio e preservando evidências históricas)*
- **Limitações atuais:**
  - Testes focados do App (`AUT-03`) e teste SQL `HOMOL-02` (`AUT-04`) aguardam autorização do responsável para execução.
  - Build instalável (APK), API HTTPS remota e entrega `PARTICIPANTE-02` permanecem como dependências externas ao escopo desta rodada.
  - Nenhum serviço de produção está sendo declarado pronto; o escopo restringe-se à entrega acadêmica do ArenaGO.

---

## 10. Parecer Inicial (Pré-Validação Executada)

| Dimensão avaliada | Parecer | Justificativa |
|---|---|---|
| **Encerramento da implementação Staff** | `GO condicionada` *(ajustes concluídos estaticamente)* | Alterações pontuais concluídas sem afetar lógica crítica/locks; aguardando execução dos testes focados do App. |
| **Homologação física** | `NO-GO (BLOQUEADO externamente)` | Aguarda build instalável + URL da API remota HTTPS + execução do roteiro em dispositivos físicos. |
| **Integração da branch `feature/staff-06-homologacao` na `develop`** | `NO-GO provisório` | Aguarda aprovação das validações automatizadas pendentes (`AUT-03` e `AUT-04` se autorizado) e revisão final do responsável. |
| **Utilização do módulo Staff na apresentação (04/12)** | `NO-GO provisório` | Depende de validar no build instalado contra a API remota e concluir a jornada integrada com Heliom. |
