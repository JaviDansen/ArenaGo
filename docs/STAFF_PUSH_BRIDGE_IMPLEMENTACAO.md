# ArenaGO — STAFF-PUSH-BRIDGE — Interface operacional de notificações

## 1. Estado e escopo — 02/12/2026

Implementação e cobertura preparadas para validação focada com GPT-6 Luna Medium. Nesta rodada, GPT-6.1 Sol realizou implementação e inspeção estática; testes, typechecks, lint e build **não foram executados**. Nenhum acesso a banco, migration, seed, instalação de dependência ou publicação Git foi realizado.

Branch: `feature/staff-05-concorrencia`. Base da evidência: `bb5501d3929a8c072e5fe67b4e8dfeeb259add8c`. Working tree e índice estavam limpos; após fetch, HEAD local/remoto coincidiam. STAFF-05 permanece encerrada com seus resultados históricos (2.800 automatizados e 5 manuais reportados), que não são comprovação de execução desta nova entrega. Seus três patches não são atualizados.

Objetivo: disponibilizar uma porta interna para a futura PARTICIPANTE-02 observar chamadas oficiais novas, sem implementar transporte push, contadores, dispositivos, tokens, workers, outbox, retentativas ou frontend.

## 2. Caminhos investigados e fronteira de commit

| Ocorrência | Caminho atual | Criador e fronteira |
|---|---|---|
| Chamada interna | `StaffOperationsController.callNext` → `callNextAuthenticated` → `CallNextService.execute` | Único `INSERT INTO service_sessions` encontrado no código operacional. `mutationTransaction` delega à transação Drizzle e faz revalidação final de sessão antes de retornar o callback. A Promise da transação só resolve depois da confirmação do COMMIT pelo driver. |
| Chamada externa | `StaffEntryController.callNext` → `StaffEntryCallService.execute('call')` | Único `INSERT INTO external_entry_calls` encontrado no código operacional. Transação Drizzle própria com autorização antes da reserva e ao final. A publicação é agendada somente após resolver essa transação. |

O método interno `CallNextService.callNext` utiliza o mesmo caminho e também passa pela concessão Staff; somente a entrada HTTP exige o contexto de sessão autenticada adicional. As resoluções externas (`confirm`, `absent`, `remove`), confirmação direta e alternância da fila em `StaffEntryService`, consultas e replay não são criadores de novas ocorrências. Nenhum publicador foi instalado nos controllers ou na infraestrutura genérica de idempotência.

Os serviços recebem o banco raiz de `DatabaseModule`. Não oferecem variante `WithTx` para essa publicação. Não os construir com transação já aberta/savepoint: resolver uma transação aninhada não comprova commit da transação externa. Se um futuro fluxo introduzir composição transacional, deverá coordenar o ponto após o commit raiz antes de reutilizar esta porta.

## 3. Contrato interno

Arquivos novos: `backend/src/staff-notifications/staff-call-publisher.ts` e `staff-call-publication.module.ts`.

`StaffCallPublisher` é o token abstrato Nest e define `publish(occurrence: StaffCallOccurrence): void | Promise<void>`. O evento é uma união discriminada, plana e somente leitura:

| Campo | Tipo / origem |
|---|---|
| `type` | `external_entry_called` ou `station_called` |
| `callId` | Apenas externo: ID oficial da chamada persistida |
| `serviceSessionId` | Apenas interno: ID oficial da sessão persistida |
| `eventId` | Evento da operação validado pelo backend |
| `participationId` | Participação selecionada e travada pelo backend |
| `recipientUserId` | `participations.user_id`, projetado nas leituras existentes; não é o operador Staff nem um campo do cliente |
| `calledAt` | ISO UTC produzido pelo serializador oficial da operação a partir do horário PostgreSQL; segue a precisão do DTO existente |

Não há ID novo para notificação. A identidade lógica para futura deduplicação é o par `(type, callId)` ou `(type, serviceSessionId)`. Uma chamada posterior legítima, mesmo para a mesma participação, possui outra identidade. Sem nomes, e-mails, tokens push, credenciais, chave idempotente ou conteúdo da notificação.

Exemplo ilustrativo de consumidor (identificadores apenas simbólicos, não valores reais):

```typescript
class ParticipantCallPublisher extends StaffCallPublisher {
  publish(occurrence: StaffCallOccurrence): Promise<void> {
    // Enfileirar de forma rápida; verificar elegibilidade/destino no módulo de notificações.
    return this.notifications.accept(occurrence);
  }
}
```

## 4. Composição e handoff para Heliom

`StaffCallPublicationModule` registra `{ provide: StaffCallPublisher, useClass: NoopStaffCallPublisher }` e exporta o token. `EventsModule` e `ParticipationsModule` importam o mesmo módulo, compartilhando a instância padrão. A porta não importa nenhum desses módulos nem o banco, evitando novo ciclo. Construtores diretos existentes têm o mesmo no-op como default; a composição Nest injeta explicitamente o token.

Heliom poderá adicionar o adaptador e infraestrutura sob `backend/src/staff-notifications/` e substituir o provider **nesse módulo**. Não basta declarar outro provider homônimo no módulo raiz: o token consumido pelos módulos importadores precisa ser substituído no ponto de registro documentado. Para usar dependências de transporte, importá-las nesse módulo; o módulo de notificações não deve importar de volta `EventsModule`/`ParticipationsModule`. Acrescentar testes específicos sob `backend/test/unit/`.

Sem coordenação, não modificar `call-next.service.ts`, `staff-entry-call.service.ts`, `staff-entry.service.ts`, `mutation-session.ts`, `join-idempotency.ts`, `participations.service.ts` ou migrations/locks para instalar o transporte. Esses arquivos críticos já chamam a porta. Integração de módulos adicionais deve preservar os testes de composição e o grafo sem ciclos.

O consumidor deve revalidar elegibilidade de envio e pertencimento dos dispositivos à conta destinatária, minimizar payloads e tratar ocorrência já resolvida/obsoleta. A porta informa uma criação confirmada, não concede autorização ao dispositivo nem comprova que a chamada ainda esteja pendente ao receber um alerta.

## 5. Garantias e limites

Uma variável por invocação guarda o evento somente na criação nova. Ela não é preenchida nos ramos de replay, conflito, operação em andamento, fila vazia, estação indisponível/ocupada, recusa de autorização ou operação terminal. A publicação ocorre fora do callback, após `await` da transação. Rejeição do callback, revalidação final, COMMIT ou constraints diferidas impede publicação. Os erros operacionais originais continuam propagados, sem captura pelo isolamento do publicador.

Projeções `user_id` foram acrescentadas às leituras já existentes da participação: não há nova query nem lock. FIFO, ordem e modos dos locks, janelas temporais, disponibilidade, chaves/reservas/recibos de idempotência e DTOs HTTP permanecem com as mesmas regras.

`publishCommittedStaffCall` agenda o adaptador em microtask e não aguarda sua Promise. O payload plano é congelado. Um throw síncrono, thenable com falha ou rejeição assíncrona é capturado; emite apenas `STAFF_CALL_PUBLICATION_FAILED`, sem erro privado ou identificadores. Uma Promise que nunca resolve não impede a resolução do serviço Staff. O default não faz I/O.

O adaptador deve retornar prontamente e não executar trabalho síncrono bloqueante: nenhum mecanismo no mesmo processo pode proteger o event loop de um loop infinito do adaptador. Não há timeout/retry operacional, entrega durável, confirmação do provedor, isolamento de processo ou garantia de exatamente uma vez. Uma queda após o commit e antes da publicação pode perder o alerta; falha/expiração da conexão durante COMMIT pode deixar resultado desconhecido sem alerta. Replay não republica para tentar suprir essa lacuna. Decisões futuras sobre transporte, retenção, retries e persistência pertencem à PARTICIPANTE-02 e exigem escopo próprio.

## 6. Referências compartilhadas Staff × Participante

- **Contadores (futuro):** extensão proposta do `GET /events/:eventId/experiences` com `completedCount` por experiência/estação, calculado de `service_sessions.status = 'completed'`. Preservar o snapshot consistente e autorização existentes em `experiences.service.ts`; não introduzir outra fonte de verdade. Não implementado aqui.
- **Estações:** reutilizar `stations[].id`, `label` e `available`. O booleano atual representa disponibilidade operacional, não ausência de atendimento pendente. A fila permanece por experiência, sem fila por estação.
- **Chamadas:** projeção oficial do Participante usa `externalEntryCall.callId` e `currentQueueEntry.serviceSession.id`. Correlacionar com `callId` e `serviceSessionId` da porta, respectivamente.
- **Sincronização:** polling, isolamento de conta/sessão, revalidação de contexto e consultas oficiais continuam determinando o estado. Push é sinal para consultar; não deve criar transições operacionais, confirmar entrada nem concluir atendimento.
- **Responsabilidade do Heliom:** frontend PARTICIPANTE-02, infraestrutura/contratos adicionais de notificação, tokens/dispositivos, transporte e receipts, navegação e deduplicação visual/sonora, além dos contadores propostos. Nenhuma dessas funcionalidades é iniciada nesta task.

## 7. Cobertura preparada e validação necessária

Testes preparados em `call-next.test.ts` e `staff-call-publication.test.ts`, com enriquecimento mínimo da fixture compartilhada:

- Captura da ocorrência correta e destinatário oficial após liberação controlada do COMMIT; nenhuma publicação durante a espera pelo commit.
- Replay, reserva em conflito/em andamento, chamada anterior pendente, falta de autorização, fila vazia, indisponibilidade, rollback de auditoria/idempotência e rejeição do COMMIT.
- Revalidação de sessão posterior à criação interna que força rollback, sem publicação.
- Novas ocorrências legítimas com identidades distintas e participação recorrente; resoluções externas não publicam chamadas novas.
- Publicador síncrono que lança, Promise rejeitada e Promise pendente, sem falha/replay da operação confirmada.
- No-op e composição Nest real com token compartilhado. A composição não chama `init`/`listen`, e o helper unitário proíbe `Pool.connect`.

Preparação sintética usada (valores exclusivamente locais e sem credenciais), executada no processo e restaurada em `finally`:

```powershell
$names = @('NODE_ENV','DATABASE_URL','DATABASE_DIRECT_URL','EVENTS_TEST_DATABASE_URL',
  'DOTENV_CONFIG_PATH','DOTENV_CONFIG_OVERRIDE','STAFF_IDEMPOTENCY_TTL_SECONDS',
  'ADMIN_IDEMPOTENCY_TTL_SECONDS','PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS',
  'EVALUATION_IDEMPOTENCY_TTL_SECONDS')
$saved = @{}
foreach ($name in $names) { $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
try {
  $env:NODE_ENV = 'test'
  $env:DOTENV_CONFIG_PATH = node -p "require('node:os').devNull"
  $env:DOTENV_CONFIG_OVERRIDE = 'false'
  $env:DATABASE_URL = 'postgresql://127.0.0.1:55439/arenago_unit_no_connection'
  $env:DATABASE_DIRECT_URL = $env:DATABASE_URL
  $env:EVENTS_TEST_DATABASE_URL = $env:DATABASE_URL
  foreach ($name in $names | Where-Object { $_ -like '*TTL_SECONDS' }) {
    [Environment]::SetEnvironmentVariable($name, '60', 'Process')
  }
  # Executar os comandos focados abaixo e verificar $LASTEXITCODE após cada comando.
} finally {
  foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') }
}
```

Comandos das seis suítes (diretório `backend/`):

```powershell
node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/call-next.test.ts
node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/staff-call-publication.test.ts
node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/staff-entry-call.test.ts
node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/staff-http.test.ts
node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/staff-entry-http.test.ts
node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/mutation-session-http.test.ts
node_modules/.bin/tsc.cmd --project tsconfig.json --noEmit --incremental false
npm.cmd run typecheck:test
npm.cmd run lint
npm.cmd run build
```

## 8. Campanha focada — 02/12/2026

O responsável confirmou GPT-6 Luna Medium. A campanha foi executada pelo Codex em `backend/`, com `NODE_ENV=test`, dotenv apontado ao dispositivo nulo, quatro TTLs sintéticos de 60 segundos e as três URLs idênticas e sintéticas para `127.0.0.1:55439/arenago_unit_no_connection`. Antes da execução foi confirmada a ausência de listener nessa porta. As variáveis de processo foram restauradas no `finally`. Nenhuma conexão PostgreSQL, Neon, migration ou seed foi executada.

Na primeira passagem, os seis comandos retornaram exit code 0, mas o coletor não capturou contagens porque o runner emitiu o reporter `spec`. Para obter os números exigidos sem inferi-los, as mesmas suítes foram executadas novamente com `--test-reporter=tap`; os resultados abaixo são dessa passagem contabilizada:

| Suíte | Comando (em `backend/`) | Exit | Aprovados | Falhos | Ignorados | Cancelados | Duração |
|---|---|---:|---:|---:|---:|---:|---:|
| `call-next.test.ts` | `node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/call-next.test.ts` | 0 | 50 | 0 | 0 | 0 | 1.293,7 ms |
| `staff-call-publication.test.ts` | `node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/staff-call-publication.test.ts` | 0 | 11 | 0 | 0 | 0 | 2.405,9 ms |
| `staff-entry-call.test.ts` | `node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/staff-entry-call.test.ts` | 0 | 17 | 0 | 0 | 0 | 1.303,9 ms |
| `staff-http.test.ts` | `node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/staff-http.test.ts` | 0 | 11 | 0 | 0 | 0 | 2.598,2 ms |
| `staff-entry-http.test.ts` | `node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/staff-entry-http.test.ts` | 0 | 5 | 0 | 0 | 0 | 2.467,0 ms |
| `mutation-session-http.test.ts` | `node_modules/.bin/tsx.cmd --test --test-reporter=tap test/unit/mutation-session-http.test.ts` | 0 | 54 | 0 | 0 | 0 | 2.452,3 ms |
| **Total focado** | | **0** | **148** | **0** | **0** | **0** | — |

As quatro verificações estáticas/qualidade também passaram em `backend/`:

| Verificação | Comando | Exit | Duração | Avisos reportados |
|---|---|---:|---:|---:|
| Typecheck de produção | `node_modules/.bin/tsc.cmd --project tsconfig.json --noEmit --incremental false` | 0 | 5.595,5 ms | 0 |
| Typecheck de testes | `npm.cmd run typecheck:test` | 0 | 9.727,6 ms | 0 |
| Lint | `npm.cmd run lint` | 0 | 7.210,9 ms | 0 |
| Build local | `npm.cmd run build` | 0 | 8.643,5 ms | 0 |

Não foi executada a regressão completa Backend, App ou QA, nem `test:integration`. Os resultados históricos da STAFF-05 não foram somados a esta campanha. Não houve falhas ou avisos relevantes reportados pelos comandos; o build foi local e não destinado a distribuição.

### Revalidação PostgreSQL PG1/PG3 — execução manual reportada pelo responsável

O responsável reportou a execução manual do script `STAFF_PUSH_BRIDGE_PG1_PG3.ps1`, usando o runner documentado, `tsconfig.test.json` e concorrência 1. O Codex não executou essa campanha e não acessou o banco. O preflight reportado aprovou PostgreSQL 18.6, `127.0.0.1:55432/arenago_staff_homolog_20261111`, role restrita, oito migrations com hashes correspondentes, checks de catálogo e privilégios; a confirmação `PREFLIGHT-PUSH-BRIDGE-PASS` foi realizada pelo responsável.

Resultado fornecido pelo responsável: PG1 aprovado em 540,0856 ms; PG3 aprovado em 109,9946 ms; 2 testes, 2 aprovados, 0 falhos, 0 cancelados, 0 ignorados e exit code 0; duração total reportada de 1.464,375 ms. O postflight read-only também foi reportado como aprovado. Não foram feitas consultas ou limpeza adicionais pelo Codex.

O comando focado equivalente, para referência e reprodutibilidade futura, seleciona somente os cenários históricos PG1 e PG3 a partir de `backend/`, sem editar a suíte:

```powershell
node_modules/.bin/tsx.cmd --tsconfig tsconfig.test.json --test --test-concurrency=1 --test-name-pattern='^STAFF-05 PG (?:1:|3 \()' test/integration/staff05-concurrency.integration.test.ts
```

O filtro seleciona os títulos `STAFF-05 PG 1:` e `STAFF-05 PG 3 (`. A execução física exigiu `STAFF05_POSTGRES_CONCURRENCY_TEST=authorized-local`, `NODE_ENV=test` e as três URLs idênticas para o banco dedicado, além do preflight e das guardas já documentadas. Esses requisitos e resultados são registrados como informação fornecida pelo responsável, não como validação executada pelo Codex. O banco contém resíduos sintéticos conhecidos; não se deve exigir banco vazio nem executar limpeza abrangente.

PG1/PG3 exercitam os caminhos SQL reais com o publicador no-op e, conforme resultado manual informado, executaram com sucesso as consultas modificadas e seus fluxos operacionais após commit. A contagem pós-campanha informada foi `users` 11→15, `events` 3→4, `external_entry_calls` 3→4, `audit_logs` 6→7 e `sessions` 11→15. Essa variação é consistente com a retenção prevista da fixture PG3: ela cria um evento marcado `withExternalCalls`, dois usuários Staff e dois participantes; esses usuários e esse evento não entram nas listas seletivas de limpeza. O cenário deixa uma chamada externa e seu registro de auditoria, cuja remoção não faz parte do cleanup. Assim, os incrementos sintéticos esperados são +4 usuários/sessões, +1 evento/chamada/auditoria. A comparação agregada é consistente com o código da fixture, mas não identifica individualmente cada linha; o postflight foi reportado pelo responsável.

O resultado PostgreSQL comprova os caminhos SQL e a operação com os serviços construídos diretamente usando o publicador no-op. Não comprova o destinatário publicado nem o transporte push. `call-next.test.ts` verifica identidade e destinatário na ocorrência usando fixture sintética; essa fixture fornece `recipientUserId` fixo e não comprova a projeção contra PostgreSQL. `staff-call-publication.test.ts` verifica separadamente a composição Nest, o compartilhamento do provider no-op e as operações sob esse provider. Em conjunto, as suítes unitárias aprovadas comprovam contrato de publicação e composição; PG1/PG3 fornecem a validação real da consulta e dos caminhos operacionais.

## 9. Evidência e parecer

`qa-evidence/STAFF-PUSH-BRIDGE-changes.diff` representa somente o delta da task desde `bb5501d`, incluindo a implementação, os testes preparados e esta documentação, excluindo o próprio patch. A campanha foi executada com Luna Medium confirmado pelo responsável. As validações focadas (148/148), typechecks, lint e build passaram; não constituem aprovação da integração PostgreSQL nem autorização de publicação Git.

As verificações finais de integridade e os hashes das evidências são registrados na entrega desta task. As evidências STAFF-05 original, R1 e R2 permanecem preservadas e não são regeneradas.

**STAFF-PUSH-BRIDGE — CONCLUÍDA no escopo da interface interna de integração.** As validações focadas e de qualidade foram executadas pelo Codex com Luna Medium confirmado; PG1/PG3 e seu postflight foram executados manualmente pelo responsável e reportados acima. A porta permanece um publicador no-op: notificações push não estão operacionais, não existe entrega durável nem garantia de exatamente uma vez, e uma falha/queda depois do commit pode perder o sinal. O trabalho de Heliom poderá iniciar a PARTICIPANTE-02 sobre a `develop` integrada, respeitando o handoff e coordenando alterações nos arquivos críticos. A STAFF-05 permanece encerrada; seus 2.800 testes automatizados históricos e cinco cenários manuais não são somados aos 148 testes da bridge.
