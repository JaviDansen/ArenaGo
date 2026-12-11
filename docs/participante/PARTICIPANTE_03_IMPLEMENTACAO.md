# PARTICIPANTE-03 — Encerramento funcional do Participante

Data de encerramento: 06/12/2026, America/Sao_Paulo. **PARTICIPANTE-03 concluída; implementação funcional e correções R1–R3 aprovadas pelo responsável. Participante: 3/3; implementação funcional geral: 22/22.**

**Revisão vigente: PARTICIPANTE-03.R3.** O aceite final e as evidências abaixo substituem os estados de pendência das rodadas históricas deste relatório. R1 corrigiu os nove achados; R2 corrigiu os três defeitos residuais e as duas lacunas de regressão; R3 normalizou a comparação entre realms sem modificar o payload verificado. Contratos, decisões e migrations foram preservados nesta consolidação documental.

## Encerramento R3 — evidências e aceite

Base do patch cumulativo: `b4826a3d6cb91b125335ba85e2bd1b8ccca367a2`, branch `develop`. Patch funcional aprovado antes da consolidação: SHA-256 `DEDD263C238DAADC5714A6D0067458545AD21E0F093D7B2393C9A838F8A47F29`. Preparação PostgreSQL anteriormente separada: SHA-256 `EDCC225342A9374454A0B7C836D43FBFAFAB067983FA429DF31F6189BA8C1445`. Ambos foram incorporados à evidência única `qa-evidence/PARTICIPANTE_03-changes.diff`, incluindo os relatórios atualizados e excluindo a própria evidência. SHA-256 final informado na entrega, sem autorreferência.

| Validação | Resultado e proveniência |
| --- | --- |
| Aceite automatizado final | Aprovado pelo operador na solicitação de encerramento de 06/12/2026. As campanhas completas anteriores e seus diagnósticos estão preservados abaixo com seus exits reais; não foram reexecutadas nesta consolidação e não se inventa um novo exit 0 de suíte completa. |
| Correção R3, frontend dirigido | Codex autorizado: `node --test --test-reporter=spec tests/participante03Actions.test.cjs`, em `app/`; 9/9 aprovados, 0 falhos/ignorados/cancelados/todo; exit 0; 726,7712 ms. Evidência: `%LOCALAPPDATA%\Temp\arenago-p03r3-validation\frontend.stdout.log`, stderr vazio. Não somar aos 1.560 da campanha frontend anterior. |
| Backend, diagnóstico das oito falhas de subprocesso | Codex autorizado: 100/100 aprovados nos oito arquivos isolados após definir `EVALUATION_IDEMPOTENCY_TTL_SECONDS=60` e os outros três TTLs sintéticos. Exit 0 em cada arquivo. Não somar aos 1.551 casos da campanha completa nem declarar nova suíte completa executada. Detalhamento e logs abaixo. |
| Typechecks e lint | Codex autorizado: produção e testes exit 0; ESLint exit 0, sem erros/avisos, conforme campanha abaixo. O typecheck das novas integrações PostgreSQL também foi executado: `node node_modules/typescript/bin/tsc --project tsconfig.test.json`, em `backend/`, exit 0. Nenhuma nova execução nesta documentação. |
| Build oficial Nest | Codex autorizado: `node_modules/.bin/nest.cmd build --config .nest-cli.r3-temporary.json --path .tsconfig.r3-temporary.json`, em `backend/`; exit 0. Configuração temporária do Nest separada do tsconfig, `compilerOptions.deleteOutDir=false`, saída temporária exclusiva; 577 arquivos de `dist` com caminhos/hashes SHA-256 iguais antes/depois; temporários removidos. Evidência: `%LOCALAPPDATA%\Temp\arenago-p03r3-validation\nest-build-r3-summary.txt`, stdout/stderr vazios em `nest-build-r3.*.log`. As tentativas anteriores com configuração/BOM inválidos são falhas de preparação, não aprovação do build. |
| PostgreSQL autenticação, incluindo TOTP | Operador informa campanha aprovada, exit 0 e postflight aprovado em `127.0.0.1:55432/arenago_bootstrap_test`, role `arenago`. O escopo preparado contém 20 cenários de reset e 1 TOTP existente. Não atribuir 21/21 executados, skips ou duração sem resumo físico disponível. |
| PostgreSQL histórico de experiências | Operador informa campanha aprovada, exit 0 e postflight aprovado em `127.0.0.1:55432/arenago_events_test`. Sem contagem física/duração inventada. Isolamento do histórico incluído no escopo aprovado. |
| Migrations locais | Operador confirma migration 0011 aplicada nos dois bancos dedicados e preservação dos registros. Bootstrap foi informado com 28 tabelas, 11 migrations e `P03_PREFLIGHT_PASS`. A aplicação não foi executada nesta entrega; não implica aplicação em Neon, Render ou outro ambiente. |
| Homologação Expo | Aprovada manualmente pelo operador na solicitação de encerramento; não inferir plataforma, aparelho, quantidade de cenários ou testes de distribuição não informados. |

As aprovações físicas e Expo acima são evidência declarada pelo operador, não execução PostgreSQL ou homologação observada pelo Codex nesta rodada. Os logs físicos `auth/history` e os snapshots finais não foram disponibilizados em caminho verificável nesta consolidação; a aprovação e os exits são registrados com essa atribuição, sem inventar localização, fingerprint ou contagem. As tentativas anteriores do Codex bloqueadas por ausência de variáveis não representam execução física. O [roteiro PostgreSQL](PARTICIPANTE_03_R3_POSTGRES_IMPLEMENTACAO.md) identifica executor, guardas, arquivos de evidência esperados e escopo; a sua preparação não prova execução por si só.

Limitações operacionais remanescentes: comprovar/configurar a topologia e allowlist confiável do proxy Render antes de atribuir limites por cliente nesse ambiente; limitador por IP é local ao processo, sem garantia distribuída; entrega de e-mail depende de configuração/provedor e aceite Expo não certifica entrega em todos os domínios; validar distribuição nativa/infraestrutura, disponibilidade, retenção/privacidade e comportamento entre aparelhos no ambiente final. A aprovação local não certifica ausência universal de deadlocks, capacidade de carga ou implantação remota.

Próximas tasks mantidas: **REFINAMENTO-01, REFINAMENTO-02, REFINAMENTO-03 e DOC-01**. Nenhuma foi iniciada nesta entrega. As seções abaixo são histórico datado das implementações e campanhas; pendências ali registradas devem ser lidas conforme o aceite final acima.

Nesta consolidação: somente documentação e evidência cumulativa; inspeção estática/whitespace/reversibilidade do patch, sem novos testes, lint, typechecks, build, banco, e-mail ou escrita no índice/histórico Git. Arquivos de código e migrations preexistentes não foram editados.

## Arquivos destinados ao commit pelo responsável

São 50 arquivos cumulativos de implementação/testes/documentação e a evidência única (51 caminhos abaixo). Código já existente no working tree não foi modificado nesta consolidação. A evidência PostgreSQL separada foi absorvida e retirada do working tree; cópias dos dois patches anteriores estão em `%LOCALAPPDATA%\Temp\arenago-p03r3-final-docs-la4Pqf`.

As migrations 0009, 0010 e 0011 aparecem previamente como `M` no git status, mas sem diff de conteúdo normalizado pelo Git nesta inspeção; são diferenças de representação de fim de linha e ficam fora deste patch e da lista destinada ao commit. Não foram corrigidas, restauradas ou colocadas no índice.

```text
app/App.js
app/screens/auth/EmailVerificationScreen.js
app/screens/auth/ForgotPasswordScreen.js
app/screens/home/HomeFlowScreen.js
app/screens/participation/ParticipationRealDetailsScreen.js
app/screens/participation/ParticipationsRealScreen.js
app/screens/participation/RealEvaluationEditScreen.js
app/screens/profile/ProfileScreen.js
app/services/participationActionService.js
app/services/participationHistoryService.js
app/tests/authNavigation.test.cjs
app/tests/authVisualIntegration.test.cjs
app/tests/autoQueueSync.test.cjs
app/tests/helpers/externalQueueR01Harness.cjs
app/tests/helpers/questionnaireHarness.cjs
app/tests/homeFlow.test.cjs
app/tests/homeReturnEvaluation.test.cjs
app/tests/participante03Actions.test.cjs
app/tests/participante03R1.test.cjs
app/tests/participante03R2.test.cjs
app/tests/participante03Screens.test.cjs
app/tests/participante05aDetalhesVisual.test.cjs
app/tests/participationActionScreens.test.cjs
app/tests/profileEmailVerification.test.cjs
backend/scripts/participante03-postgres-campaign.cjs
backend/src/auth/auth.module.ts
backend/src/auth/auth.service.ts
backend/src/auth/client-metadata.util.ts
backend/src/auth/email-verification-mailer.ts
backend/src/auth/password-reset.controller.ts
backend/src/auth/password-reset.mailer.ts
backend/src/auth/password-reset.service.ts
backend/src/auth/totp-activation.service.ts
backend/src/config/trusted-proxy.ts
backend/src/evaluations/evaluation-read.controller.ts
backend/src/evaluations/evaluation-read.service.ts
backend/src/main.ts
backend/test/integration/participante03-history.integration.test.ts
backend/test/integration/participante03-reset.integration.test.ts
backend/test/integration/totp-activation.integration.test.ts
backend/test/unit/bootstrap-password-reset-r1.test.ts
backend/test/unit/evaluation-read-http.test.ts
backend/test/unit/participant-completed-experiences.test.ts
backend/test/unit/password-reset-http.test.ts
backend/test/unit/password-reset.test.ts
backend/test/unit/totp-activation-service.test.ts
backend/test/unit/trusted-proxy.test.ts
docs/PANORAMA_ARENAGO_IMPLEMENTACAO.md
docs/PARTICIPANTE_03_IMPLEMENTACAO.md
docs/PARTICIPANTE_03_R3_POSTGRES_IMPLEMENTACAO.md
qa-evidence/PARTICIPANTE_03-changes.diff
```

## PARTICIPANTE-03.R2 — Validação executada e correção do teste entre realms

Patch recebido nesta correção: SHA-256 `FF942963989B587E65C1BDB27F4B1226A3BE645E1DE8A4D77CA3D1842879FFCA`. Escopo: somente a comparação em `app/tests/participante03Actions.test.cjs` e este relatório, além da regeneração do patch cumulativo. Código funcional, harness e demais expectativas preservados.

### Correção da comparação

O primeiro PATCH recebe o payload criado no realm Node; o replay recupera o JSON dentro do realm VM usado pelo harness (`vm.runInNewContext`). No diagnóstico, os registros tinham o mesmo JSON, path e chave, mas os protótipos dos payloads eram diferentes. A igualdade estrita profunda recusava essa diferença de realm em `participante03Actions.test.cjs:25`.

A comparação agora aplica `structuredClone` a ambos os registros no realm do teste antes de `assert.deepEqual` de `node:assert/strict`. Continua comparando integralmente path, chave e todos os campos/valores do payload, sem selecionar subconjuntos ou relaxar a igualdade. Ao contrário de uma conversão por JSON, o clone preserva valores como `undefined` e não os elimina silenciosamente. A contagem de duas chamadas, a ausência de `rating` no PATCH original e a limpeza da intenção após sucesso continuam sendo exigidas. A correção foi inspecionada estaticamente; **nenhum teste foi executado após esta alteração**.

### Campanha completa anterior — executada pelo Codex com autorização

O responsável confirmou manualmente Luna Medium antes da campanha. Resultados do código anterior à correção do teste; comandos relativos a `app/` ou `backend/`, conforme a coluna. As seções R2/R1/entrega inicial abaixo descrevem o estado histórico de suas respectivas rodadas; suas afirmações de testes ainda não executados não anulam os resultados posteriores registrados aqui.

| Etapa | Comando/configuração efetivamente executados | Resultado e exit code |
| --- | --- | --- |
| Frontend completo (`app/`) | `npm test -- --test-reporter=dot` (saída observada em spec pelo runner) | 1.560 testes: 1.559 aprovados, 1 falhou, 0 ignorados/cancelados/todo; exit 1; 159.734,5962 ms. Única falha individual: comparação entre realms descrita acima. A tentativa anterior `npm test`, com filtro TAP que perdeu o resumo, também saiu com 1; não é somada à execução com resumo. |
| Backend unitário completo (`backend/`) | `node --import=tsx --test --test-reporter=tap test/unit/*.test.ts`, com `TSX_TSCONFIG_PATH=tsconfig.test.json` e preload de compatibilidade do host descrito abaixo | 1.559 resultados do runner: 1.551 aprovados, 8 falhas de arquivo/subprocesso, 0 ignorados/cancelados/todo; exit 1; 43.250,725 ms. Não significa que os 100 casos internos desses oito arquivos tenham todos sido alcançados nesta campanha. |
| Typecheck de produção (`backend/`) | `tsc --project tsconfig.build.json --noEmit --incremental false` pelo binário local | Exit 0. |
| Typecheck de testes (`backend/`) | `tsc --project tsconfig.test.json` pelo binário local | Exit 0. |
| Lint (`backend/`) | `npm run lint` (`eslint "src/**/*.ts" "test/**/*.ts"`) | Exit 0; nenhum erro ou aviso, portanto nenhum diagnóstico histórico/novo a separar. Frontend não possui script de lint/typecheck próprio nesta entrega. |
| Emissão local em memória (`backend/`) | API TypeScript: leitura de `tsconfig.build.json`, `createProgram`, diagnósticos e `program.emit()` com `host.writeFile` direcionado a `Map`, `incremental:false` | Exit 0; 588 artefatos emitidos em memória. `npm run build`/Nest CLI **não executado**, pois `deleteOutDir:true` apagaria o `backend/dist` existente. Esta evidência não substitui uma execução completa do CLI Nest. |
| Integridade | `git diff --check`; `git apply --reverse --check --whitespace=error-all -- qa-evidence/PARTICIPANTE_03-changes.diff`; SHA-256 | Exit 0 nas duas checagens; hash do patch então aprovado igual ao de entrada desta seção, branch `develop`, HEAD `b4826a3d6cb91b125335ba85e2bd1b8ccca367a2`. |

Não houve campanha física TOTP/PostgreSQL, acesso a banco real/arquivos de ambiente reais, envio de e-mail ou alteração de Render/Neon. As suítes completas incluíram os arquivos novos/modificados alcançados pelos respectivos globs. No frontend, R1/R2 foram incluídos e a única falha individual reportada foi `participante03Actions`. No backend, bootstrap/reset/TOTP e proxy foram executados; o arquivo HTTP de leitura de avaliações terminou parcialmente na falha de inicialização esclarecida abaixo. A fixture TOTP de integração permanece sem execução física.

### Diagnóstico complementar — execuções isoladas, sem soma com as suítes

Evidências externas ao repositório: `C:\Users\JAVIDA~1\AppData\Local\Temp\arenago-p03r2-isolated-diagnostics-0c0163bc42e945cc8ce1ea3f4e0590ac`. `diagnosis-summary.md` tem SHA-256 `7251FEFEB81E92393BC7701741CC9B0D673166D903F9FD697D565C8D7AB58B10`. `commands-and-exit-codes.txt` e `rerun-with-synthetic-evaluation-ttl.txt` registram comandos e códigos; stdout/stderr integrais estão separados por arquivo. As saídas da campanha completa anterior ficaram na conversa da validação, sem logs persistentes completos; não foram recriadas nesta correção.

Frontend isolado: `node --test --test-reporter=spec tests/participante03Actions.test.cjs`, em `app/`: **9 testes, 8 aprovados, 1 falhou, 0 ignorados/cancelados/todo; exit 1**. `app-participante03Actions.stdout.log` contém a asserção e stack; stderr vazio. Em `app-payload-prototype-diagnostic.stdout.log`, JSON igual, igualdade profunda estrita falsa, protótipos externos iguais e protótipos de payload diferentes comprovam o problema do harness. Não foi demonstrada divergência funcional de corpo/chave. Sem comparação executada com a base, não se classifica essa falha como preexistente.

Os oito arquivos backend foram primeiro repetidos individualmente com `node --import=tsx --test --test-reporter=spec test/unit/<arquivo>`. Cada processo saiu com 1. A instrumentação em memória revelou a exceção exata: `EVALUATION_IDEMPOTENCY_TTL_SECONDS é obrigatório e deve conter um inteiro positivo compatível com Date`, na construção de `EvaluationWriteIdempotencyPolicy` durante a resolução do grafo `EventsModule`. `ExceptionsZone` do Nest chama `process.exit(1)` e o logger desativado oculta a causa no reporter, deixando apenas `test failed`. Stack completa: `instrumented-queue-entry-di-nest-error.stdout.log`.

Após definir **`EVALUATION_IDEMPOTENCY_TTL_SECONDS=60`** no ambiente sintético, com os demais TTLs sintéticos em 60 e sem alterações de fontes/testes, os mesmos arquivos foram repetidos isoladamente, reporter spec:

| Arquivo backend | Aprovados / testes | Falhos | Ignorados | Exit |
| --- | --- | --- | --- | --- |
| `admin-close-http.test.ts` | 8 / 8 | 0 | 0 | 0 |
| `admin-schedule-http.test.ts` | 9 / 9 | 0 | 0 | 0 |
| `evaluation-read-http.test.ts` | 18 / 18 | 0 | 0 | 0 |
| `experience-queue-control-http.test.ts` | 20 / 20 | 0 | 0 | 0 |
| `experiences-http.test.ts` | 12 / 12 | 0 | 0 | 0 |
| `participant-queue-http.test.ts` | 17 / 17 | 0 | 0 | 0 |
| `queue-entry-di.test.ts` | 1 / 1 | 0 | 0 | 0 |
| `staff-queries-http.test.ts` | 15 / 15 | 0 | 0 | 0 |
| **Somente estes oito arquivos, nesta passagem isolada** | **100 / 100** | **0** | **0** | **0 em cada processo** |

Logs completos: `rerun-<arquivo>.stdout.log`/`.stderr.log`; stderr vazio em todos. As oito falhas originais foram atribuídas à configuração incompleta do ambiente sintético da campanha, sem defeito funcional demonstrado. **Os 100/100 não são somados aos 1.551 aprovados do backend completo**: há sobreposição de casos e o runner completo contabilizou oito falhas de arquivo. Não se declara suíte completa backend aprovada com base nessa composição. Da mesma forma, 8/9 do frontend isolado não é somado a 1.559/1.560 da suíte frontend. Nenhuma aprovação após a correção atual foi presumida.

Isolamento usado: `NODE_ENV=test`; `DOTENV_CONFIG_PATH` em caminho inexistente; URLs/credenciais sintéticas em loopback porta 1; credenciais de serviços externos ausentes; `TSX_TSCONFIG_PATH=tsconfig.test.json`. Limitação do host: `npm test` backend (`tsx --test`) saiu com 1 antes da suíte por `uv_os_get_passwd returned ENOMEM` em `os.userInfo()`. O executor alternativo usou Node com loader TSX e preload em memória `process.geteuid=()=>process.pid` para o diretório temporário do loader. Tentativas sem tsconfig de testes explícito falharam com `Parameter decorators only work when experimental decorators are enabled`; a execução completa registrada acima já usa a configuração explícita. A explicação anterior de possível colisão temporária não foi confirmada. Uma execução diagnóstica de proxy passou 5/5 (exit 0), também sem somar à suíte. O diagnóstico `NODE_DEBUG=net` observou apenas pipes TSX locais, sem tentativa TCP PostgreSQL nesse processo.

### Verificações desta correção e pendências

Nesta solicitação: inspeção estática da comparação, conferência das evidências anteriores, whitespace e verificação reversa do patch com `--check`, sem aplicação. O patch único continua cumulativo sobre a base original e exclui a si próprio; SHA-256 final informado na entrega para evitar autorreferência. Nenhum teste, lint, typecheck, build ou banco foi executado nesta correção. Não houve escrita no Git. A reexecução do teste corrigido requer etapa posterior autorizada; homologação Expo, CLI Nest e campanhas físicas continuam pendentes. Nenhuma validação manual do responsável foi reportada como executada.

## PARTICIPANTE-03.R2 — Correções residuais

Entrada conferida: SHA-256 `C3905BFDDFDD6AC7B3C96487E5BCCE3903186708767E7FB69453172A15F3AF69`; HEAD/develop permanece `b4826a3d6cb91b125335ba85e2bd1b8ccca367a2`. Nenhuma mudança de base, histórico ou índice Git. Escopo desta rodada: exclusivamente os três defeitos e as duas lacunas solicitados. As alterações anteriores foram preservadas.

| Item residual | Correção e evidência preparada | Limite da evidência |
| --- | --- | --- |
| 1. IPv4-mapped decimal/hexadecimal | `sanitizeIpAddress` valida o endereço antes de expandir os grupos IPv6 e reconhecer os 96 bits do prefixo mapeado. Formas como `::ffff:127.0.0.1`, `::ffff:7f00:1`, maiúsculas e grupos expandidos viram a mesma identidade IPv4. A decisão de trust e a allowlist usam essa normalização; CIDR mapeado específico converte o prefixo IPv6 correspondente para IPv4. CIDR mapeado universal/amplo que não pode virar prefixo IPv4 positivo é recusado. `trusted-proxy.test.ts` cobre equivalência, confiança explícita, recusa de endereços não confiáveis, configuração mapeada e compartilhamento do mesmo limite entre aliases. | Somente código/testes preparados. Allowlist permanece explícita e desativada por padrão. Nenhuma comprovação ou configuração do Render foi feita; a ressalva operacional R1 continua válida. |
| 2. Falhas GET versus POST/PATCH | Leituras de elegibilidade e consulta de avaliação ficam fora do catch da escrita. Erro de GET, inclusive `400 VALIDATION_ERROR`, jamais é tratado como rejeição do POST anterior. Intenção incerta permanece com chave/payload originais, inclusive se uma leitura posterior indicar inelegibilidade. Para tentativa nova, a reserva só acontece após leitura bem-sucedida/elegível e antes do POST; falha de leitura nova não cria intenção. No POST/PATCH, o catch envolve apenas a requisição da mutação correspondente; parsing e limpeza por sucesso ficam fora dele. Rejeição definitiva conhecida só libera a intenção quando veio dessa escrita, sem sinal de incerteza. | `participante03R2.test.cjs` prepara falhas de GET na elegibilidade, consulta após elegibilidade e editor; preservação byte a byte da intenção; nenhuma escrita adicional; rejeição vinculada ao POST e nova intenção com outra chave. Leitura bem-sucedida que comprova avaliação existente continua podendo reconciliar o envio; leitura falha não autoriza limpeza. |
| 3. Processamento do código versus estado do Perfil | `{verified:true}` passa a ser comunicado como “Código processado”. Em sessão autenticada, a releitura ainda exige mesma identidade/época/cliente e `emailVerified:true` para afirmar separadamente que o Perfil atual está confirmado. A mensagem esclarece que esse estado não identifica a conta do código; não afirma que o código confirmou o titular autenticado, mesmo quando A já estava verificada e o código era de B. Em sessão pública não se revela identidade/endereço vinculado. Erro na releitura preserva o fato de que o código foi processado, sem declarar confirmação do Perfil. | `participante03R2.test.cjs` cobre A já verificada ou não, resposta pública somente `{verified:true}`, mensagem sem causalidade ou dados de B, ausência de sessão e falha da releitura. Regressões R1/Screens foram atualizadas para a afirmação específica de estado do Perfil, mantendo suas verificações de identidade. Nenhum contrato/backend de confirmação foi alterado. |
| 4. Fixture física de expiração TOTP | O cenário `B2 PostgreSQL desafio que expira aguardando conta não confirma` agora insere o desafio curto em `admin_2fa_challenges` antes da espera, com jti/titular/issued_at/expires_at correspondentes ao token. Confere persistência inicial, validade temporal e ausência de consumo/invalidação. A prova de espera pelo lock continua obrigatória. Após a rejeição, verifica que o mesmo desafio continua presente, não consumido/inválido por reset, e efetivamente expirado, distinguindo expiração de ausência. | `backend/test/integration/totp-activation.integration.test.ts` foi apenas editado estaticamente. Nenhuma conexão física, inserção, `pg_sleep` ou teste foi executado. A campanha continua exigindo autorização específica e as guardas do banco dedicado já existentes; migrations e limpeza preexistente não foram modificadas. |
| 5. Chaves distinguíveis em 502/504 | O helper da regressão usa sequência determinística de UUIDs diferentes, em vez de retornar sempre a mesma chave. Os quatro cenários cancel/finish × 502/504 comprovam que candidatos gerados diferem, que o replay transmite a chave original e que nova participação/intenção recebe outra chave. O replay pelos detalhes reabertos também compartilha um gerador determinístico entre o coordenador original e o editor, impedindo falso positivo por chave constante. | Ajustes em `participante03R1.test.cjs`; novas verificações de POST após erro de GET em `participante03R2.test.cjs`. São asserções preparadas, não resultados executados. |

### Arquivos alterados na R2

- Produção: `backend/src/auth/client-metadata.util.ts`, `backend/src/config/trusted-proxy.ts`, `app/services/participationActionService.js`, `app/screens/auth/EmailVerificationScreen.js`.
- Regressões: `backend/test/unit/trusted-proxy.test.ts`, `backend/test/integration/totp-activation.integration.test.ts`, `app/tests/participante03R1.test.cjs`, `app/tests/participante03Screens.test.cjs` e novo `app/tests/participante03R2.test.cjs`.
- Documentação: este relatório. Evidência: regeneração do mesmo `qa-evidence/PARTICIPANTE_03-changes.diff`, cumulativo com a entrega inicial e R1, excluindo a si próprio. Não foi criado patch paralelo de R2.

Os seis achados anteriores que não foram reabertos mantêm sua implementação: desafio persistido no bootstrap; acesso ao replay pelos detalhes; confirmação externa por componentes nativos/web; recuperação de carregamento após blur; tratamento de 502/504 sem reenvio automático; PATCH apenas de campos alterados preservando conteúdo. A validação de comentários conforme DTO, a guarda de identidade e as regras D08 também foram preservadas. Não houve alteração de migrations, credenciais, políticas de negócio ou infraestrutura.

### Verificações e validação futura

Foram realizadas somente inspeções estáticas, incluindo leitura do cenário físico, sintaxe sem executar fontes, whitespace e compatibilidade reversa do patch. Parsing de **44 arquivos JS/CJS/TS**, sem erro sintático; não é teste, lint, typecheck ou execução de API. São **10 arquivos alterados nesta R2 em relação ao patch de entrada**, além da regeneração da evidência; cumulativo de **46 arquivos de código/testes/documentação**, excluindo o patch. Resultados Git finais e SHA-256 são informados na entrega; o hash não é embutido no próprio patch para evitar autorreferência.

Após seleção confirmada de Luna Medium e preparação do ambiente sintético já descrita neste relatório, incluir na campanha focada:

```powershell
node --test app/tests/participante03R2.test.cjs app/tests/participante03R1.test.cjs app/tests/participante03Screens.test.cjs app/tests/participationActions.test.cjs
& ./backend/node_modules/.bin/tsx.cmd --tsconfig backend/tsconfig.test.json --test backend/test/unit/trusted-proxy.test.ts backend/test/unit/auth.unit.test.ts
```

Esses comandos não foram executados. Não incluir a suíte física TOTP na campanha unitária; executá-la somente com autorização específica de PostgreSQL, após conferir o banco dedicado e suas guardas. A fixture agora permite uma prova temporal válida, mas esta revisão **não comprova que a expiração ocorreu fisicamente durante espera**. Não há contagem nova de testes aprovados/falhos/ignorados nem homologação manual. Sem testes, banco, e-mail, Render, build, lint, typecheck ou escrita no Git nesta rodada. A revisão e as validações seguem pendentes.

## PARTICIPANTE-03.R1 — Correções dos nove achados

Entrada conferida antes das edições: HEAD/develop `b4826a3d6cb91b125335ba85e2bd1b8ccca367a2`; patch de entrada SHA-256 `9DD07DA40218C6EBE3CD331175152D0D63A38F75BE5E9EF70BD6EE4795C030CF`. As alterações locais da entrega inicial foram preservadas. Escopo exclusivo desta rodada: os nove achados da revisão Astra; sem refinamento visual ou novas decisões de negócio.

| Achado | Resolução individual implementada | Regressões preparadas e limite |
| --- | --- | --- |
| 1. Bootstrap TOTP e reset | Setup e confirmação consultam `admin_2fa_challenges` sob lock da conta e do desafio, verificando jti, titular, instantes de emissão/expiração, ausência de consumo/invalidação e validade no relógio do banco. A persistência é conferida novamente antes do commit. Reset/login compartilham o lock de `users`; desafio invalidado pelo reset não pode prosseguir. | `totp-activation-service.test.ts` e novo `bootstrap-password-reset-r1.test.ts`: desafios ausentes, estrangeiros, jti/instantes divergentes, consumidos, invalidados e expirados; operações legítimas; duas ordens de serialização com reset. Concorrência é simulada com mutex/gates, não prova de locks PostgreSQL. |
| 2. IP atrás de proxy | `main.ts` configura Express com allowlist explícita `ARENAGO_TRUSTED_PROXY_CIDRS`. Ausente/vazia mantém confiança desativada; aceita IPs/CIDRs IPv4/IPv6 e recusa valores inválidos, curingas e CIDR universal. Express percorre a cadeia da direita até o primeiro salto não confiável. Não há confiança global, contagem fixa de saltos, ranges privados presumidos ou leitura direta de CF/True-Client-IP. Limites DA-03 permanecem intactos. | Novo `trusted-proxy.test.ts`: HTTP simulado, clientes distintos, limite 10/15min isolado, prefixo XFF forjado, proxy não confiável, caminho curto, local e IPv6. Configuração implementada; ranges reais, caminho e sobrescrita/anexação de headers no Render **não comprovados**. |
| 3. Replay de edição nos detalhes | Detalhes consultam a intenção persistida por conta/operação ao abrir/retomar e oferecem “Conferir tentativa anterior” para a participação e evaluationId correspondentes, mesmo sem permissão de edição atual. O editor reutiliza a intenção original pelo PATCH, sem recalcular payload/chave. | `participante03R1.test.cjs`: resultado 504, desmontagem/reabertura dos detalhes duas vezes, permissões expiradas, acesso ao editor e replay com mesma chave/payload; limpeza somente após resposta confirmada. SecureStore real em aparelho continua pendente. |
| 4. Comentários e rejeição definitiva | Validação do cliente acompanha o DTO: até 2.000 pontos de código, sem NUL ou surrogate isolado. Intenções antigas que continham esses caracteres permanecem legíveis para resolução. HTTP 400 com código conhecido `VALIDATION_ERROR`, sem sinal de incerteza, libera a intenção, pois esse contrato rejeita antes de chamar o escritor. Status genérico, rede e gateway não autorizam limpeza. | `participante03R1.test.cjs`: Unicode, limites, legado inválido, limpeza no primeiro envio/edição, preservação em erro sem prova ou resposta incerta. Nenhuma expectativa do backend foi relaxada. |
| 5. Confirmação externa nativa/web | `Alert.alert` substituído por confirmação na própria tela com `Card`, `Text` e `Button` existentes. “Sair da espera de entrada” só abre o aviso; POST exige o segundo botão explícito. Cancelar a confirmação não faz mutação. | `participante03R1.test.cjs` e `participante03Screens.test.cjs`: interações renderizadas em ambiente simulado sem Alert nativo, cancelar/confirmar e invalidar confirmação antiga após blur/sessão. Homologação Expo nativo/web não executada. |
| 6. Carregamento após blur | Estado de operação separado da validade de seus efeitos visuais/navegação. Retomada reflete operação ainda em voo; ao terminar durante blur, a próxima entrada libera o indicador. Geração de foco impede refresh/erro obsoleto, e troca de identidade isola a operação anterior. | `participante03R1.test.cjs`: resposta antes/depois da retomada, nenhum segundo POST automático, ausência de refresh/navegação obsoletos, confirmação antiga recusada e troca de conta/época sem indicador preso. |
| 7. 502/504 em saídas | Gateway 502/504 tratado como incerteza em cancelamento/finalização: consultar estado oficial; se não resolvido, conservar intenção/chave/payload. Não existe reenvio automático de POST; repetição exige nova ação explícita do usuário. | `participante03R1.test.cjs`: ambos os status e comandos, uma única escrita antes da ação explícita, leitura terminal e preservação do motivo oficial. Erros incertos na edição também não liberam intenção. |
| 8. Identidade na confirmação de e-mail | Em sessão autenticada, `{verified:true}` do token não basta para sucesso do Perfil. Aguarda `refreshUser({expectedUserId})` e exige retorno da mesma conta com `emailVerified === true`, mantendo cliente/época/identidade atuais. Código válido de outra conta gera aviso de confirmação não comprovada para o Perfil atual. | `participante03R1.test.cjs`: mesma conta não verificada, outra conta verificada, ausência de identidade, espera da releitura e sucesso confirmado; isolamento anterior de sessão preservado em `participante03Screens`. |
| 9. Preservação de conteúdo no PATCH | Payload contém somente campos efetivamente alterados e autorizados. Alterar só a nota omite `comment`; alterar só comentário omite `rating`. Texto significativo é preservado integralmente, sem trim; só conteúdo inteiramente em branco normaliza para null, como no DTO. Sem alterações não cria intenção nem PATCH. | `participante03R1.test.cjs`: comentário com espaços/quebras intacto, nota isolada, comentário isolado, payload vazio e nenhuma mudança de timestamps. Primeiro comentário tardio continua omitindo nota, conforme D08. |

### Bootstrap e compatibilidade histórica

Nenhum registro, migration, formato de autorização ou credencial histórica foi modificado. O bootstrap continua aceitando a autorização legítima `purpose='bootstrap'` sem exigir novo `challenge_jti` nessa autorização. Setup pode criar ou reapresentar o segredo pendente; confirmação preserva recovery codes e o fluxo de login seguinte. Esta correção verifica o desafio da senha, sem introduzir consumo antecipado que quebraria a continuação histórica do login. Desafios sem registro persistido/ativos não recebem bypass de compatibilidade: exigem novo login. Se uma ativação legítima terminar antes do reset adquirir a conta, a credencial TOTP é preservada; se o reset adquirir a conta primeiro, setup/confirm com o desafio antigo falham.

### Fronteira Render: implementado versus comprovado

Fontes oficiais consultadas em 05/12/2026:

- [Render — How Render handles DDoS attacks, Reading the true client IP](https://render.com/articles/how-render-handles-ddos-attacks): descreve Cloudflare/load balancers à frente da aplicação e encaminhamento por XFF. Isso não identifica os ranges confiáveis deste serviço.
- [Render — How to proxy analytics through your own domain, Configure Caddy](https://render.com/articles/how-to-proxy-analytics-through-your-own-domain): recomenda verificar os proxies/ranges e o tratamento de headers do chamador; `private_ranges` é exemplo, não lista comprovada de ingresso Render.
- [Express — Behind proxies](https://expressjs.com/en/guide/behind-proxies.html): trust por IP/subrede interrompe a resolução no primeiro endereço não confiável; confiança global e quantidade fixa de saltos dependem de hipóteses que podem permitir falsificação.

Foi implementado o mecanismo de configuração da fronteira, **sem preencher ranges fictícios ou modificar a infraestrutura**. Antes de ativar no Render, o responsável precisa confirmar os IPs/CIDRs de todos os proxies confiáveis da cadeia real e configurar `ARENAGO_TRUSTED_PROXY_CIDRS` com essa lista. Não copiar `private_ranges`, todo RFC1918, listas de egress ou os IPs sintéticos dos testes como se fossem ingresso do serviço. Confirmar também caminhos alternativos/internos e onde cada header é anexado/sobrescrito. Não foi aberto ambiente real nem inspecionado header remoto nesta rodada.

Na ausência dessa configuração, o backend segue seguro quanto à confiança em XFF, porém pode continuar agrupando clientes no IP do proxy. Portanto a individualização do limite no Render permanece **pendente operacional**, não corrigida/comprovada em produção por esta entrega. A limitação em memória por processo permanece a já documentada; não foi criado armazenamento distribuído. Homologar clientes independentes e prefixos forjados em cada entrada autorizada é etapa posterior, sem e-mails/banco reais nesta revisão.

### Arquivos alterados nesta R1

- Produção backend: `backend/src/auth/totp-activation.service.ts`, `backend/src/auth/client-metadata.util.ts`, `backend/src/main.ts` e novo `backend/src/config/trusted-proxy.ts`.
- Produção app: `app/services/participationActionService.js`, `app/screens/home/HomeFlowScreen.js`, `app/screens/participation/ParticipationRealDetailsScreen.js`, `app/screens/participation/RealEvaluationEditScreen.js`, `app/screens/auth/EmailVerificationScreen.js`.
- Regressões: novos `backend/test/unit/bootstrap-password-reset-r1.test.ts`, `backend/test/unit/trusted-proxy.test.ts`, `app/tests/participante03R1.test.cjs`; ajustes em `backend/test/unit/totp-activation-service.test.ts`, `app/tests/participante03Screens.test.cjs`, `app/tests/participante05aDetalhesVisual.test.cjs`, `app/tests/participationActionScreens.test.cjs`, `app/tests/helpers/questionnaireHarness.cjs`. O harness permite compartilhar a instância de armazenamento entre telas reabertas; stubs antigos foram adaptados à consulta adicional, preservando suas verificações.
- Documentação: este relatório e ressalva no Panorama. Evidência: regeneração do mesmo `qa-evidence/PARTICIPANTE_03-changes.diff`, cumulativo sobre a base original, incluindo todos os arquivos iniciais e R1 e excluindo a si próprio.

### Verificação e execução futura da R1

Nesta rodada: revisão estática dos contratos, ordem de locks, tratamento de erros, isolamento e payloads; parsing sintático sem executar código de aplicação/testes; `git diff --check`; conferência reversa do patch somente com `git apply --reverse --check --whitespace=error-all`. O relatório final informa resultados e SHA-256. Nenhum teste, lint, typecheck, build, API, banco, e-mail ou operação Git de escrita foi executado. Não há novas contagens de testes aprovados/falhos/ignorados.

Conferência estática desta revisão: **19 arquivos alterados em relação ao patch de entrada**, além da regeneração da evidência única; cumulativo de **44 arquivos de código/testes/documentação**. Parsing de **42 arquivos JS/CJS/TS**, exit 0 e sem erro sintático; `git diff --check`, exit 0. Isso não representa execução de regressões, revisão de tipos ou homologação. O próprio patch é o 45º arquivo da entrega e não inclui a si mesmo.

Para Luna Medium, após seleção confirmada e isolamento descrito abaixo, priorizar:

```powershell
node --test app/tests/participante03R1.test.cjs app/tests/participante03Screens.test.cjs app/tests/participante03Actions.test.cjs app/tests/participationActionScreens.test.cjs app/tests/participante05aDetalhesVisual.test.cjs app/tests/homeFlow.test.cjs app/tests/homeReturnEvaluation.test.cjs app/tests/autoQueueSync.test.cjs
& ./backend/node_modules/.bin/tsx.cmd --tsconfig backend/tsconfig.test.json --test backend/test/unit/bootstrap-password-reset-r1.test.ts backend/test/unit/trusted-proxy.test.ts backend/test/unit/totp-activation-service.test.ts backend/test/unit/totp-activation-http.test.ts backend/test/unit/password-reset.test.ts backend/test/unit/password-reset-http.test.ts backend/test/unit/evaluation-write-http.test.ts
```

Esses comandos são instruções preparadas, **não executadas**. Não usar ranges reais ou arquivos de ambiente reais nos testes sintéticos. Typechecks/regressões complementares somente na etapa de validação. A campanha PostgreSQL futura deve acrescentar reset concorrente com setup/confirm bootstrap nas duas ordens, conservação de credencial legítima, desafio antigo invalidado/consumido e novo login válido; precisa de autorização própria e das guardas já descritas neste relatório. Os gates/mutex dos testes unitários não comprovam esses efeitos no banco físico. Revisão crítica e homologações continuam pendentes.

## Base e auditoria

- Branch `develop`, base `b4826a3d6cb91b125335ba85e2bd1b8ccca367a2`; working tree inicialmente limpo.
- Consulta somente de leitura pelo conector GitHub: a comparação desse SHA com `develop` retornou `identical`, zero commits à frente/atrás. A busca por `feature/heliom-participante-ux` não encontrou a branch remota; a referência também não existe localmente. Não foi feito fetch, checkout ou merge.
- A ausência da referência foi investigada antes das edições. O histórico contém a linha do Heliom (`52f62a0`, `cf2ecea`, `8f9d7cc`, `85ceca6`, `e180c10`, `b4826a3`), a incorporação de develop em `ac2a24c`, ADMIN-11/12 (`e85bd31`/`46eca9e`) e STAFF-06 (`cb00005`, `2d37033`). A base reúne essas implementações. Não se afirma conhecer uma ponta de feature remota que já não está disponível.
- Consultados: AGENTS.md da raiz; Panorama (D01–D11, C-01–C-15, DA-03, métricas); Arquitetura Backend (credenciais, contratos de avaliação e inventário vigente); relatórios PARTICIPANTE-01, 02 e 05A, Perfil real, finalização/avaliação Expo e retorno C-04/D09; inventário/trechos dos patches anteriores. Foram conferidos código atual, controllers, DTOs, serviços, telas, testes e schema/migrations correspondentes. Documentos históricos não foram tratados como diagnóstico atual exclusivo.
- Não há `app/AGENTS.md` neste checkout. O pedido anexado de PARTICIPANTE-03 estabelece o escopo desta execução; o procedimento pontual de atualização documental descrito no AGENTS da raiz não foi reaplicado como outra tarefa.
- Recomendação: GPT-6.1 Sol High para implementação/revisão das integrações e segurança; Luna Medium para validações posteriores, mediante seleção confirmada pelo responsável. Nenhuma troca de modelo foi realizada ou presumida.

## Matriz funcional

“Pendente de validação” abaixo significa código integrado/inspecionado sem nova comprovação executável nesta task. Funcionalidades existentes não recebem nova homologação apenas por terem sido preservadas.

| Funcionalidade | Estado anterior verificado | Alteração e estado final | Evidências/preparação |
| --- | --- | --- | --- |
| Dados pessoais | Concluída em código: leitura `/profile` | Preservada; atualização também na retomada. Pendente de validação | ProfileScreen; profileEditing/profile |
| Edição autorizada de nome | Concluída em código: PATCH somente nome | Contrato e edição existentes preservados; nenhuma permissão nova | ProfileQuestionnaireScreen, ProfileController; regressões existentes |
| Estatísticas reais | Concluída em código: `/profile/statistics` | Mesmas definições e cálculo no servidor; recarrega no primeiro plano | ProfileScreen; participante03Screens; profile-statistics |
| Questionário e preferências | Concluída em código: três etapas/jogos persistidos | Preservados edição, versionamento e snapshots históricos | profileEditing, questionnaire, profile-games |
| Estados do Perfil | Concluída em código: carregamento/erro/sucesso/vazio | Preservados; ação de confirmação passa a abrir fluxo real | profileEmailVerification e profileEditing |
| Confirmação de e-mail | Backend concluído; UI parcialmente implementada com aviso | Tela aceita código ou link existente, confirma por token e atualiza identidade. Pendente de validação | EmailVerificationScreen; participante03Screens; email-verification existentes |
| Novo envio de confirmação | Pendente de integração no app | Reutiliza POST autenticado e limites existentes, com mensagem genérica | Mesmo fluxo; nenhum limite de confirmação alterado |
| Recuperação por e-mail | Pendente de implementação; tabela já existente | POST forgot-password, token de 32 bytes, SHA-256 persistido, 30 minutos, invalidação anterior e limites por conta. Pendente de validação | password-reset.service/controller/mailer; testes unitários/HTTP novos |
| Redefinição de senha | Pendente de implementação | Consumo único, senha Argon2id, revogação de sessões/refresh e desafios pré-reset, novo login obrigatório | password-reset.test/http; campanha física necessária |
| Erros/expiração de recuperação | Pendente de implementação | Formulário, confirmação de senha, mensagem de código expirado/usado, rate limit e resultado incerto | ForgotPasswordScreen; participante03Screens |
| Cancelamento da espera externa | Backend concluído; ação ausente na UI | Confirmação, POST cancel idempotente e reconciliação. Novo ingresso não restaura posição | HomeFlowScreen; participante03Actions/Screens |
| Retirada isolada da fila interna | Concluída em código pela PARTICIPANTE-02 | Preservada, sem finalizar participação nem alterar contrato C-15 | RealArenaScreen, arenaQueueService; participante02QueueConsolidada |
| Saída voluntária da Arena | Concluída em código | Mantida; reconciliação também aceita finalização oficial concorrente e não bloqueia ciclos futuros por intenção terminal antiga | participationActionService; participationActions e participante03Actions |
| Encerramento programado/automático | Concluída em código no backend | Scheduler, instantes lógicos, resultados e elegibilidade preservados | event-closure e event-closure-scheduler; validação física pendente |
| Encerramento administrativo | Concluída em código | Imediato/controlado preservados; nenhuma ampliação administrativa | admin-close, participation-lifecycle, testes existentes |
| Retorno após encerramento | Concluída em código: C-04/D09 | Regras e apresentação por ciclo preservadas; telas de histórico/Perfil/detalhes atualizam na retomada | homeReturnEvaluation, participationService/Provider, autoQueueSync |
| Rede perdida/resposta incerta | Concluída parcialmente para fluxos existentes | Cancelamento e edição persistem intenção; replay mantém chave/payload. Finalização preserva motivo terminal oficial | participationActionService; participante03Actions |
| Listagem de histórico | Concluída em código, paginada, API real | Acrescentada atualização no primeiro plano, além do foco | ParticipationsRealScreen; testes existentes de histórico |
| Detalhes atuais da participação | Parcial: dependia do item recebido na navegação | Relê o histórico do titular com paginação e proteção contra cursor repetido; aviso em falha | participationHistoryService, ParticipationRealDetailsScreen; participante03Screens |
| Experiências realizadas | Pendente de implementação na tela real; só havia contagem | Nova leitura autenticada de conclusões Staff; exibe cada ocorrência, estação, chamada e conclusão | GET completed-experiences; testes unitários/HTTP e parser novos |
| Datas, motivos e permanência | Concluída em código; fallback da permanência usava ingresso externo | Preservadas traduções e arredondamento já existentes. Sem entrada efetiva, permanência fica indisponível em vez de contar espera externa | ParticipationRealDetailsScreen; 05A preservada/adaptada |
| Consistência histórico/Perfil/avaliação | Parcial quanto a atualização e edição | Usa API real, recarrega em foco/retomada; métricas de Perfil não foram redefinidas | Telas e serviços relacionados; validação integrada necessária |
| Avaliações pendentes/elegibilidade | Concluída em código no servidor/app | Preservada exigência de conclusão Staff, titularidade e primeiro envio até 30 dias da finalização | evaluation-read/write, participationEvaluations, homeReturnEvaluation |
| Primeiro envio nota/comentário | Concluída em código | Fluxo existente preservado, sem mudar relógios ou unicidade | RealEvaluationScreen; participationActions |
| Consulta da avaliação | Concluída em código | Atualização no retorno dos detalhes e botão de nova tentativa | ParticipationRealDetailsScreen; 05A e novos testes |
| Edição integral até sete dias | Backend concluído; pendente de integração | Editor usa permissões atuais do servidor e PATCH existente com chave persistida | RealEvaluationEditScreen; participante03Actions/Screens |
| Primeiro comentário tardio | Backend concluído; pendente de integração | Envia somente `{comment}`, sem campo rating; não reinicia prazos | Mesmo editor; D08 backend preservado; testes novos |
| Expiração/resultado incerto na edição | Pendente de integração | Mensagens de conflito, atualização de permissões e replay da intenção original, inclusive após retomada | Coordinator/editor; testes novos; janelas físicas a validar |

## Decisões técnicas e segurança

1. A recuperação reutiliza `password_reset_tokens`, criada em `0003_credentials_roles.sql`. Nenhuma migration, schema ou seed foi criado/alterado/executado. A presença da migration no checkout não comprova aplicação em outro ambiente.
2. A conta é bloqueada antes da emissão/consumo. Cooldown de 120 segundos e cinco emissões por hora usam histórico persistido e relógio PostgreSQL após o lock; emissão válida expira tokens anteriores sem apagar linhas. Redefinição revalida token, atividade e prazo, atualiza senha e revoga sessões/refresh na mesma transação.
3. O responsável aprovou nesta conversa reutilizar **10 tentativas por IP em 15 minutos**. O limitador usa a política existente de cadastro; requisições suprimidas de recuperação mantêm resposta 202 genérica. Confirmação tem contador separado para conter tentativas de token. Somente IP resolvido pela camada HTTP/socket é utilizado, sem confiar em X-Forwarded-For arbitrário. Contadores por IP são locais ao processo, com a mesma limitação dos mecanismos existentes; limites por conta são persistentes.
4. A política de senha e os parâmetros Argon2id existentes são preservados. A redefinição não concede sessão nem muda papéis, TOTP, recovery codes, perfil ou snapshots. Invalida desafios 2FA ainda abertos para impedir continuação com senha anterior. Uma conferência adicional do hash após o lock impede o login com senha antiga verificada antes de um reset concorrente.
5. O Resend/configuração existentes são reutilizados. A entrega da recuperação é agendada após o commit e fora da espera do transporte na resposta pública; mensagens não distinguem conta ausente, cooldown, limite ou conta apta. Não há token bruto no banco/resposta HTTP/log. **A entrega não tem fila durável**: encerramento do processo/falha de provedor pode perder o envio, exigindo nova solicitação após os limites. 202 não significa e-mail entregue. Configuração de transporte ausente resulta em 503 uniforme, antes de consultar a conta.
6. A recuperação funciona com código copiado do e-mail. A confirmação aceita código ou o link já existente; o e-mail recebeu instruções para copiar ambos no Perfil. Não foi criado serviço web, universal link, nova configuração de hospedagem ou promessa de abrir o app automaticamente pelo link.
7. A edição usa exclusivamente as permissões do GET de avaliação e a autoridade temporal do PATCH existente. Na fase tardia o payload omite rating; nenhum timestamp é enviado pelo cliente. A intenção é persistida em SecureStore no nativo e memória na web, por conta/operação, antes da mutação. Um resultado incerto não é convertido em sucesso por comparação local de campos.
8. Cancelar espera externa, retirar fila interna e finalizar Arena permanecem operações distintas. Se o Staff confirmar a entrada antes do cancelamento, a leitura de recuperação retorna `active`; não se chama finish. Se o evento encerrar durante uma saída, o motivo oficial é preservado. Intenções de ciclos anteriores só são liberadas após leitura oficial terminal do mesmo titular.
9. A nova leitura de experiências usa snapshot read-only, titularidade e vínculos de participação/evento/experiência/estação. Somente `service_sessions.status='completed'` entra; repetições da mesma experiência são preservadas como ocorrências. Não expõe identidade do Staff nem respostas do questionário. Falha de consulta não é exibida como histórico vazio.
10. A revisão estática conferiu contratos, ordem de locks, revogação, DTOs estritos, isolamento e testes preparados. Não é prova física de exclusão entre conexões, ausência de deadlocks ou resultado em produção. Não houve alteração nos fluxos concluídos Admin/Staff além da proteção comum de login necessária à recuperação.

## Regressões preparadas

Novas:

- `backend/test/unit/password-reset.test.ts`: emissão, hash, commit, conta ausente/cooldown/limite, consumo/revogação, rollback, senha contextual, IP, resposta genérica, transporte simulado e login concorrente com senha antiga.
- `backend/test/unit/password-reset-http.test.ts`: DTOs/rotas públicas, no-store, ausência de credenciais na resposta, IP não forjável por header, limite e indisponibilidade.
- `backend/test/unit/participant-completed-experiences.test.ts`: titularidade, read-only, vazio, repetições, vínculos e instantes.
- `app/tests/participante03Actions.test.cjs`: replay de edição/cancelamento, sessão, conflitos, payload tardio, encerramento concorrente e parser de experiências.
- `app/tests/participante03Screens.test.cjs`: formulários reais, confirmação/expiração, troca de sessão, edição integral/tardia/expirada, retomada de Perfil/detalhes e confirmação de cancelamento externo.

Adaptadas sem remover asserções de domínio: `evaluation-read-http.test.ts` inclui a rota nova nos cenários de autenticação, UUID, 404 neutro e erro interno; `authNavigation`, `authVisualIntegration`, `profileEmailVerification`, `participante05aDetalhesVisual`, `homeFlow`, `homeReturnEvaluation`, `autoQueueSync` e o harness `externalQueueR01Harness` acompanham as novas rotas/ações e o estado adicional. Os stubs de cancelamento nos testes de polling/retorno mantêm o isolamento desses testes; o cancelamento real é exercitado separadamente nos novos testes preparados.

Reutilizáveis: `profile`, `profileEditing`, `questionnaire`, `participationActions`, `participationActionScreens`, `participationHistoryService.integration`, `participationEvaluations`, `participationService`, `participationProvider`, `homeReturnEvaluation`, `autoQueueSync`, `participante02QueueConsolidada`, suítes email-verification, auth/admin-two-factor, profile-statistics, evaluation-read/write, participation-lifecycle e event-closure. Nomes de arquivo com “integration” no app usam transporte simulado e não significam PostgreSQL real.

## Validações necessárias — Luna Medium, ainda não executadas

Confirmar manualmente o executor e revisar scripts antes de executar. Confirmar raiz/branch e preservar working tree. Usar Node compatível com `backend/package.json` (>=24.15.0), dependências existentes e ambiente sintético. Não carregar `.env` real. Por exemplo, em processo dedicado PowerShell, na raiz:

```powershell
$env:NODE_ENV = 'test'
$env:DOTENV_CONFIG_PATH = Join-Path $env:TEMP ('arenago-p03-sem-env-' + [guid]::NewGuid().ToString('N'))
$env:DATABASE_URL = 'postgresql://127.0.0.1:1/arenago_p03_synthetic'
$env:DATABASE_DIRECT_URL = $env:DATABASE_URL
$env:RESEND_API_KEY = ''
$env:RESEND_FROM = ''
$env:EMAIL_VERIFICATION_CONFIRMATION_URL = ''
$env:RESEND_TEST_RECIPIENT = ''
$env:ADMIN_IDEMPOTENCY_TTL_SECONDS = '3600'
$env:STAFF_IDEMPOTENCY_TTL_SECONDS = '3600'
$env:PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS = '3600'
$env:EVALUATION_IDEMPOTENCY_TTL_SECONDS = '3600'
node --test app/tests/participante03Actions.test.cjs app/tests/participante03Screens.test.cjs app/tests/participationActions.test.cjs app/tests/participationActionScreens.test.cjs app/tests/participante05aDetalhesVisual.test.cjs app/tests/profileEmailVerification.test.cjs app/tests/profileEditing.test.cjs app/tests/authNavigation.test.cjs app/tests/authVisualIntegration.test.cjs app/tests/autoQueueSync.test.cjs app/tests/homeFlow.test.cjs app/tests/homeReturnEvaluation.test.cjs
& ./backend/node_modules/.bin/tsx.cmd --tsconfig backend/tsconfig.test.json --test backend/test/unit/password-reset.test.ts backend/test/unit/password-reset-http.test.ts backend/test/unit/participant-completed-experiences.test.ts backend/test/unit/evaluation-read-http.test.ts backend/test/unit/email-verification.test.ts backend/test/unit/email-verification-http.test.ts backend/test/unit/email-verification-mailer.test.ts backend/test/unit/auth.unit.test.ts backend/test/unit/admin-two-factor.unit.test.ts backend/test/unit/evaluation-read.test.ts backend/test/unit/evaluation-write.test.ts
```

O caminho dotenv acima é aleatório e não deve existir; nenhum arquivo de ambiente precisa ser aberto. A URL sintética não é banco de validação: qualquer tentativa de conexão física deve falhar e ser investigada, nunca redirecionada a um banco real para “fazer passar”. Inspecionar também os hooks/helpers dos testes antes da campanha.

Após aprovação dos focados, executar uma vez as regressões pertinentes/completas, typechecks de produção/testes e lint; build apenas local, se necessário. Scripts inspecionados: app test usa `node --test`; backend test usa `tsx --test test/unit/*.test.ts`; typecheck:test usa tsc; lint usa ESLint; build usa Nest. Não executar `test:integration`, `db:*` ou scripts de campanha física nessa etapa. Registrar cada comando, exit e contagens de aprovados/falhos/ignorados, sem somar subconjuntos redundantes. Não modificar expectativas para obter aprovação. Falhas de autorização, corrida ou integridade exigem investigação Sol/Astra High antes de repetir campanha.

## PostgreSQL — campanha separada, ainda não autorizada nem executada

Mocks não comprovam limites SQL, rollback, concorrência ou revogação física. Necessário validar, em banco dedicado explicitamente autorizado: primeira emissão; 120 segundos exatos e cinco emissões na janela móvel; invalidação anterior; expiração em 30 minutos; duas redefinições simultâneas do mesmo token com um único sucesso; nova emissão concorrente com consumo; login/refresh/2FA concorrentes; revogação de todas as sessões/refresh; rollback na falha; preservação do TOTP e de registros históricos. Validar também joins/ordenação/repetições da nova leitura e a ausência de resultados de terceiros.

Identificar host, porta, nome exato, identidade das URLs e `current_database()`; confirmar NODE_ENV=test e migrations necessárias já presentes, incluindo 0003 e estruturas 2FA correspondentes. Não executar migrations/seeds para preparar a campanha. Usar apenas registros sintéticos identificados; fixtures não podem limpar globalmente o banco. Preservar Admins históricos, snapshots, participações e demais dados preexistentes. Registrar snapshots antes/depois quando houver dados históricos importantes. Interromper se qualquer confirmação falhar. Nenhuma permissão sobre produção, homologação, banco compartilhado ou operações destrutivas é inferida deste relatório.

## Homologação manual Expo — pendente

1. Perfil sem histórico e com participações reais; questionário/nome autorizado; erros de conexão; retomada e troca de conta sem dados antigos.
2. Confirmação por código/link, reenvio e cooldown; token inválido, expirado e reutilizado; identidade atualizada no Perfil.
3. Recuperação de conta existente/inexistente e limites; redefinição, nova senha insegura, validade e uso único; perda de resposta; novo login obrigatório; sessão anterior revogada em outro aparelho. E-mail real somente em campanha explicitamente autorizada pelo responsável.
4. Cancelamento externo antes/depois de chamada, concorrente com confirmação Staff/encerramento, queda de rede e novo ingresso com posição nova. Retirada interna continua sem finalizar Arena.
5. Saída voluntária e encerramentos automático/imediato/controlado, retomada C-04 e perda de rede; preservar conclusões e motivo terminal.
6. Histórico com paginação, detalhes atuais, experiências repetidas, sem conclusão e falha de leitura. Sem entrada efetiva, não exibir espera externa como permanência.
7. Primeiro envio, consulta/edição, limite inclusivo de sete dias e primeiro comentário tardio até 30 dias do envio; comentário já removido não recupera direito tardio; prazos não reiniciam. UI responde às permissões do backend, inclusive após expiração durante formulário e resposta incerta.

## Arquivos e evidência

Implementação: `app/App.js`; `app/screens/auth/ForgotPasswordScreen.js`; novos `app/screens/auth/EmailVerificationScreen.js` e `app/screens/participation/RealEvaluationEditScreen.js`; `app/screens/home/HomeFlowScreen.js`; `app/screens/participation/ParticipationRealDetailsScreen.js`; `app/screens/participation/ParticipationsRealScreen.js`; `app/screens/profile/ProfileScreen.js`; `app/services/participationActionService.js`; `app/services/participationHistoryService.js`; `backend/src/auth/auth.module.ts`; `backend/src/auth/auth.service.ts`; `backend/src/auth/email-verification-mailer.ts`; novos `backend/src/auth/password-reset.service.ts`, `password-reset.controller.ts`, `password-reset.mailer.ts`; `backend/src/evaluations/evaluation-read.controller.ts` e `evaluation-read.service.ts`.

Testes: os cinco arquivos novos relacionados na seção de regressões; `backend/test/unit/evaluation-read-http.test.ts`; `app/tests/authNavigation.test.cjs`, `authVisualIntegration.test.cjs`, `profileEmailVerification.test.cjs`, `participante05aDetalhesVisual.test.cjs`, `homeFlow.test.cjs`, `homeReturnEvaluation.test.cjs`, `autoQueueSync.test.cjs` e `app/tests/helpers/externalQueueR01Harness.cjs`.

Documentação: este relatório e atualização pontual de `docs/geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md`. Evidência única cumulativa: `qa-evidence/PARTICIPANTE_03-changes.diff`, com todos os arquivos da task, inclusive novos arquivos e documentação, excluindo o próprio patch. Base indicada acima; formato compatível com git apply. O SHA-256 final é fornecido na mensagem de entrega e pode ser conferido com `Get-FileHash qa-evidence/PARTICIPANTE_03-changes.diff -Algorithm SHA256`; não é embutido no conteúdo do patch para evitar autorreferência de hash.

## Evidência executada nesta task

- **Inspeções estáticas:** arquivos, contratos, schema, migrations, histórico/status/diff Git, consulta GitHub de leitura e parsing sintático dos arquivos JS/CJS/TS alterados. Parsing não executa código do aplicativo, não é lint/typecheck e não prova comportamento.
- **Verificações Git:** diff/whitespace e integridade reversa do patch, sem aplicar alterações ao working tree. Resultados finais e SHA acompanham a entrega.
- **Validações automatizadas de comportamento executadas pelo Codex:** nenhuma. Não há contagens novas de testes aprovados/falhos/ignorados.
- **Validações manuais executadas pelo responsável nesta task:** nenhuma informada. A aprovação do limite por IP é decisão de configuração, não homologação.
- **Não executados:** testes, lint, typecheck, build, API, e-mails, banco, migrations, seeds, campanhas PostgreSQL ou publicação. Nenhum arquivo de ambiente real/credencial foi aberto. Sem staging, commit, push, merge, rebase, reset ou mudança de histórico.

A implementação aguarda a revisão do responsável e a campanha Luna Medium; segurança transacional e funcionamento remoto não devem ser declarados aprovados antes das validações pertinentes.
