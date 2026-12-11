# STAFF-06 — HOMOL-02 PostgreSQL final

Execução manual autorizada pelo responsável no banco dedicado `127.0.0.1:55432/arenago_events_test`, PostgreSQL 18.6, role `arenago` sem privilégios elevados.

## Pré-requisitos e migration

As 13 tabelas verificadas estavam vazias. Antes da migration 0010 foi criado backup integral custom `arenago_events_test-pre-0010-20261204-162813.dump`, SHA-256 `5322c5e8db314ad28263455cd5e1efb1277c69d28eee9d3039ddf4796fc9e54c`. `pg_restore --list` validou o catálogo. Não houve ensaio de restauração completa.

O responsável autorizou a aplicação da migration 0010 e o migrador oficial aplicou somente a pendente. Exit code 0, dez migrations registradas, hash 0010 `03c358110a3233ef2006aa0faa27b47916ae2c7b646ce9bc3fc800a0e3b61afd`, timestamp `1796385600000`. Os hashes anteriores permaneceram preservados. Não houve acesso ao Neon.

## Testes executados

Comando informado pelo responsável, em `backend/`:

```powershell
node_modules/.bin/tsx.cmd --tsconfig tsconfig.test.json --test --test-concurrency=1 --test-reporter=tap "--test-name-pattern=^(HOMOL-02 PostgreSQL|descoberta PostgreSQL)" test/integration/staff-queries-http.integration.test.ts
```

- `descoberta PostgreSQL isola concessões por conta e reflete revogação` — aprovado, 2460.3116 ms.
- `HOMOL-02 PostgreSQL resumo por experiência conta somente waiting e coincide com getQueue` — aprovado, 172.9974 ms.
- `HOMOL-02 PostgreSQL resumo e autorização usam o mesmo snapshot` — aprovado, 27.4056 ms.

Agregado: 3 testes, 3 aprovados, zero falhas, skips, cancelamentos e todo. TAP 4832.2537 ms, duração externa 5067 ms, exit code 0. `STAFF06_POSTGRESQL_PASS`.

## Preservação de dados e limites

O snapshot posterior comparou 28 tabelas dos schemas `public` e `drizzle`. Contagens e hashes agregados dos registros não mostraram divergências (`POSTFLIGHT_DATA_UNCHANGED`). Variáveis de ambiente foram restauradas em `finally`. A comparação não comprova estado de sequências ou de todos os objetos internos do PostgreSQL.

O teste de descoberta valida `effectiveClosedAt: null` para eventos não encerrados. Ele não verifica uma referência não nula para evento efetivamente encerrado. Nenhum caso adicional foi incluído nesta campanha.
