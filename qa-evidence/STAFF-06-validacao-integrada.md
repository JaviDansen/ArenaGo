# STAFF-06 — Validação integrada e lint

Branch develop. HEAD das campanhas manuais `b8d04bd18d196919798f7daebb35a0eb12a1b677`. A base remota informada é `643550c792d19917574fb2e6b8ac42da8de38d09`. O responsável informou aprovação visual no emulador.

## Execução manual informada pelo responsável

| Comando ou campanha | Resultado | Tempo |
|---|---|---:|
| App focado integrado | 253 aprovados, 0 falhos, 0 ignorados, 0 cancelados | Não informado |
| Backend focado integrado | 167 aprovados, 0 falhos, 0 ignorados, 0 cancelados | Não informado |
| Typecheck de produção | exit 0 | 6.666 ms |
| Typecheck de testes | exit 0 | 11.524 ms |
| Build local | exit 0 | 10.025 ms |
| Lint anterior à regularização | exit 1, sete erros, zero avisos | 8.339 ms |

Total manual informado para as duas campanhas de testes nesta árvore é 420 aprovados. Não há preload artificial nessa execução. As contagens antigas da STAFF-06 R2 não estão incluídas.

## Correção local posterior

Foram corrigidos os sete apontamentos em DTO de configuração, DTO de modelos, exportação CSV, limpeza do teste de integração ADMIN-08 e helper de transação. O Codex executou lint, typecheck de produção e typecheck de testes, todos com exit 0. Durações aproximadas de 8,6 s, 7,0 s e 10,2 s. Não houve execução de testes ou build sobre esta árvore corrigida.

Testes focados preparados em `admin-configuration.test.ts`, `admin-experience-templates.test.ts`, `admin-general-bi.test.ts` e `fixture-lock-transaction.test.ts`. A execução fica pendente no terminal em que `os.userInfo()` funcione. Não houve acesso a PostgreSQL ou Neon.

O relatório [STAFF_06_PADRONIZACAO_HOMOLOGACAO_FINAL.md](../docs/staff/STAFF_06_PADRONIZACAO_HOMOLOGACAO_FINAL.md) contém a análise e o parecer. O arquivo local `staff06-app-integrado.tap` permanece fora do Git. Patches históricos preservados.
