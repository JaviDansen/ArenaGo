# STAFF-06 — Evidência cumulativa da validação final

Data: 2026-12-04
Branch: `feature/staff-06-homologacao`
HEAD local e remoto: `6914ad8e43aef2e838a253497438fcaec0047ae8`
Relatório completo: [STAFF_06_PADRONIZACAO_HOMOLOGACAO_FINAL.md](../docs/staff/STAFF_06_PADRONIZACAO_HOMOLOGACAO_FINAL.md), seção 12.

## Resultados

- App focado: quatro suítes aprovadas, **181 pass, 0 fail, 0 skip, 0 cancelled**, exit 0; TAP 75.297 ms.
- App completo adicional, sob autorização expressa: **1.390 pass, 0 fail, 0 skip, 0 cancelled**, exit 0; TAP 107.190 ms. Registrado separadamente, sem somar ao focado devido à sobreposição.
- Backend focado (`staff-queries.test.ts` e `staff-queries-http.test.ts`): **29 pass, 0 fail, 0 skip, 0 cancelled**, exit 0; TAP 4.382 ms.
- Backend typecheck de produção: exit 0, 5.555 ms.
- Backend typecheck de testes: exit 0, 8.061 ms.
- Backend ESLint: exit 1, 9.717 ms; um erro `preserve-caught-error` em `backend/test/integration/participations-creation.integration.test.ts:150:27`.
- Backend build local: exit 0, 8.759 ms.

## Isolamento e limites

O harness App encontrou as quatro dependências requeridas. Backend executou com `NODE_ENV=test`, três URLs PostgreSQL sintéticas idênticas apontando para `127.0.0.1:55439/arenago_unit_no_connection`, dotenv isolado e segredos sintéticos. A porta 55439 estava sem listener. As variáveis de ambiente foram restauradas em `finally`. Não houve acesso a PostgreSQL, Neon ou serviço externo, nem migrations, instalação de dependências ou alteração em código/testes.

O primeiro start de `tsx` falhou antes dos testes por `os.userInfo()` retornando `ERR_SYSTEM_ERROR/ENOMEM`. A suíte focada passou depois de um preload temporário, restrito ao processo filho, que evitou essa chamada do `tsx`; o preload foi removido. A regressão unitária completa do Backend não foi executada: o comando expandido foi recusado pelo controle antes de iniciar os testes.

## Evidências históricas

Os patches históricos passaram em `git apply --reverse --check` nos snapshots dos commits filhos `d206e2c`, `a8f5950` e `6914ad8`. `git diff --check` desses commits reportou whitespace final já presente em linhas vazias adicionadas; os patches não foram regenerados nem modificados.

| Patch | SHA-256 |
|---|---|
| `STAFF-06-changes.diff` | `5D91D3DD687F7CD3EBC2299D2C04C30E9A5D069BF880F5C251AC6A281634AD7D` |
| `STAFF-06-audit-R1.diff` | `0AC93B3E8D3FF0E072BA56E0DF643F3D290FD27A345F144A5E15E41D5D23918A` |
| `STAFF-06-audit-R2.diff` | `E947675B95FAFF1F2B983B7172CB2F1E1DF4F93F34260840BFE964FC610FCD7F` |

Parecer PostgreSQL: **NO-GO nesta etapa**. A campanha exige autorização separada e confirmação do banco dedicado `127.0.0.1:55432/arenago_events_test` e de seus pré-requisitos.

Estado Git final: branch e HEAD preservados, sem staging. O diretório local `backend/.expo/` aparece não rastreado com arquivos padrão do Expo e foi preservado.
