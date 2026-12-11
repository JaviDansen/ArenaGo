# REFINAMENTO-03-R1 — Ajustes da homologação

> **Reconciliação em 10/12/2026:** ajustes R1 incorporados ao código publicado, seguidos por R2. Mantidos frontend 279/279, backend unitário/HTTP 296/296 e estáticas/build aprovados manualmente. No PostgreSQL roles, 11/11 criação + 1/1 BI aprovados. Na lane de eventos, a campanha anterior foi 187/188 e deixou resíduo de fixture; a reexecução integral posterior foi aprovada com 188/188, exit 0 e `preserved: true`, conforme TAP e resultados estruturados conferidos no diretório de evidências final. As campanhas não são somadas. [QA consolidado](../qa/QA_ARENAGO.md) registra a distinção.

## R1.1 — Ajustes visuais

Base local: `develop`, commit `95a5bef02acbb76f11849d460a3176e1c6dc7c57`. A homologação no iOS motivou os sete ajustes abaixo.

1. O resumo do Histórico organiza seis indicadores na mesma grade de duas colunas. O significado e a população do indicador A permanecem em legenda e no rótulo de acessibilidade.
2. Os acessos aos detalhes dos comentários e do público ficam no cabeçalho, com texto e chevron. As condições e rotas existentes são preservadas.
3. Os seletores de ícones do wizard e do gerenciamento usam quebra de linha. O seletor do catálogo já usa grade responsiva.
4. A revisão de `7fab1b6` identificou o glifo de controle do catálogo como representação anterior. `CatalogIcon` voltou a exibi-lo para `gamepad`, mantendo o fallback de ícones desconhecidos. O card da experiência no wizard usa seu ícone no cabeçalho.
5. A Home administrativa apresenta o aviso discreto de acesso exclusivo.
6. O catálogo usa o pull-to-refresh existente, com bloqueio durante leitura ou mutação e proteção contra gestos duplicados.
7. A lista de administradores apresenta indicadores compactos e usa o cabeçalho inteiro do card como acesso ao gerenciamento.

As regressões diretamente afetadas foram adequadas em `adminHistory.test.cjs`, `adminExperienceCatalog.test.cjs` e `adminRealEvents.test.cjs`. As demais suítes relacionadas incluem `adminBi.test.cjs`, `adminUsersPermissions.test.cjs`, `adminEventSetup.test.cjs`, `adminEventSettings.test.cjs` e `roleRoutingIntegration.test.cjs`.

## Validação automatizada dirigida — 10/12/2026

O responsável confirmou a seleção manual de GPT-6 Luna Medium e autorizou as verificações dirigidas. A campanha usou Node v24.15.0, `NODE_ENV=test`, `TZ=UTC`, concorrência 1 e somente harnesses locais, sem banco ou serviços externos.

Campanha inicial, comando `node --test --test-concurrency=1 --test-reporter=spec --test-reporter-destination <spec.log> --test-reporter=tap --test-reporter-destination <tap.log>`:

- Arquivos: `adminHistory.test.cjs`, `adminBi.test.cjs`, `adminExperienceCatalog.test.cjs`, `adminRealEvents.test.cjs`, `adminUsersPermissions.test.cjs`, `adminEventSetup.test.cjs`, `adminEventSettings.test.cjs` e `roleRoutingIntegration.test.cjs`.
- Resultado: 231 testes; 229 aprovados; 2 reprovados; 0 skipped, cancelados ou TODO; exit code 1; duração 123393,1 ms.
- Evidências integrais: `%TEMP%\arenago-ref03-r11-validation-55bb97b884be401cb3f3f7473a12b155` (`command.json`, `result.json`, `spec.log`, `tap.log`, `stdout.log` e `stderr.log`). O stderr ficou vazio.

As duas reprovações eram expectativas de teste desatualizadas em `roleRoutingIntegration.test.cjs`, sem defeito funcional observado:

1. `ADMIN-05` esperava somente um `CatalogIcon` no wizard (linha 1152). A grade responsiva agora renderiza o ícone padrão do evento e os ícones das opções do seletor; o teste passou a verificar ambos, incluindo a disponibilidade da opção `gamepad`. A antiga expectativa de `LineIcon` para o ícone padrão também foi removida: o glifo aprovado é 🎮.
2. O teste de identidade Admin esperava a redação removida “Somente administradores autorizados podem alterar eventos, permissões e dados operacionais.” (linha 1445). Foi atualizado para o aviso discreto aprovado “Acesso exclusivo a administradores autorizados.”

Foi acrescentada uma regressão renderizada em `adminExperienceCatalog.test.cjs` para conferir os glifos 🎮 e 🥽 e o fallback `LineIcon` para identificadores desconhecidos. Durante o ajuste, duas sondagens focalizadas revelaram limitações na forma de inspecionar componentes funcionais pelo harness; as assertions finais verificam sua representação real no harness.

Revalidação final, sem repetir as demais suítes:

- Arquivos: `adminExperienceCatalog.test.cjs` e `roleRoutingIntegration.test.cjs`, com filtro para a regressão de `CatalogIcon` e os dois cenários corrigidos.
- Resultado: 3/3 aprovados; 0 falhas, skipped, cancelados ou TODO; exit code 0; duração 3254,8 ms.
- Evidências: `%TEMP%\arenago-ref03-r11-recheck-e1d7133464364609ba4604f76261b7c3` (`command.json`, `result.json`, `spec.log`, `tap.log`, `stdout.log` e `stderr.log`).

Assim, os 229 casos não afetados passaram na campanha dirigida completa e os dois casos corrigidos, mais a nova regressão do ícone compartilhado, passaram na revalidação focalizada. Não se somam runs sobrepostos nem se declara uma campanha única de 234 testes. Os dois primeiros resultados reprovados e suas causas permanecem registrados acima.

Verificações estáticas após os ajustes: `node --check` aprovado nos quatro arquivos de teste alterados; parser `@babel/parser` aprovado nos 12 arquivos JavaScript/JSX de implementação modificados; `git diff --check` aprovado. A tentativa inicial de resolver Babel a partir da raiz não encontrou a dependência; a verificação foi executada com sucesso no diretório `app`, onde a dependência local está instalada.

A homologação visual em tela estreita e com fonte ampliada permanece pendente para a R1.2, conforme solicitado pelo responsável. Não foram executados testes backend, build, migrations nem operações Git de escrita.

## R1.2 — Estações, modelos do catálogo e evolução dos eventos

### Estações do evento

- A estrutura administrativa devolve `stations[].canRemove`. O wizard e o gerenciamento apresentam a remoção com confirmação para estações elegíveis. Se o campo não vier em uma resposta antiga, a ação fica indisponível.
- `POST /admin/events/:eventId/experiences/:experienceId/stations/:stationId/remove` recebe um objeto JSON (com justificativa opcional) e a chave de idempotência. Responde HTTP 200 com o registro removido. Um replay devolve o recibo original mesmo após a exclusão. O front mantém a intenção em caso de resposta incerta e relembra a estrutura antes de permitir novo envio com a mesma chave.
- A exclusão exige evento agendado, ausência de encerramento, relógio oficial anterior ao início, ausência de qualquer participação registrada e ausência de atendimento vinculado. A decisão usa `clock_timestamp()` após a aquisição dos locks de evento, experiência e estação. O ingresso e o reagendamento usam a mesma linha de evento. O reagendamento já impede alterar o início a partir do horário vigente ou depois de uma participação. A FK de atendimento permanece como proteção adicional. A experiência pode ficar sem estações, situação refletida pela prontidão existente.
- O PATCH de estação altera a identificação mesmo com histórico, até o fim da janela operacional existente. Mantém UUID, disponibilidade e vínculos. Criação e renomeação verificam duplicidade de identificação normalizada na experiência sob lock. Os conflitos utilizam `STATION_REMOVAL_BLOCKED` ou `STATION_LABEL_ALREADY_USED`. Escritas continuam exigindo Admin e segundo fator e registram auditoria e recibo no mesmo commit.

### Estações padrão do catálogo

- A migration aditiva `0014_template_default_stations.sql` acrescenta `experience_templates.default_stations` como array JSONB com padrão vazio. Os nomes não têm identidade operacional no catálogo. O DTO aceita até 100 identificações distintas, com até 120 caracteres por nome, e normaliza espaços externos. A API usa `defaultStations`. Em PATCH, omitir o campo conserva a configuração e enviar `[]` remove todas as estações padrão.
- O formulário permite adicionar, renomear e remover nomes. A listagem e os detalhes exibem a contagem. Modelos existentes iniciam com a lista vazia. A criação da experiência lê o modelo sob lock compartilhado e cria as estações disponíveis com UUIDs próprios, na mesma transação da experiência, auditoria e idempotência. Mudanças posteriores do catálogo não sincronizam estações já copiadas.
- O SQL 0014 está em LF. O gerador oficial do Drizzle foi interrompido antes de gerar arquivos com `uv_os_get_passwd returned ENOMEM`, exit code 1. O snapshot foi derivado da 0013 com a coluna e a restrição novas e o journal foi estendido. A conferência oficial do Drizzle e a aplicação local aguardam a R1.3. A guarda histórica autentica a 0014 no checkout, mantendo o requisito físico 0001–0009 para os consumidores históricos. A suíte administrativa atual exige os 14 registros autenticados e as tabelas de fixture vazias.

### Evolução dos eventos

Somente o detalhe da seção usa `events[].totalParticipations` e `events[].uniqueParticipants` do relatório consolidado. Uma agregação por evento no mesmo snapshot conta todos os registros e usuários distintos, inclusive sem entrada. O detalhe exibe o nome, a data e os dois indicadores. Respostas antigas exibem um traço nos valores ausentes. O gráfico principal continua usando `arenaEntries`.

### Regressões e campanha R1.3

Os resultados R1.1 acima são históricos. As regressões R1.2 foram preparadas e aguardam execução por Luna Medium após confirmação manual. A integração física exige autorização específica. A homologação em tela estreita e fonte ampliada passa para o fim da R1.2, junto da validação dos fluxos Admin.

Frontend, a partir de `app`, com Node v24.15.0, ambiente sintético e relatórios em diretório temporário. Os testes de navegação exercitam a remoção renderizada nos dois fluxos e a renomeação no wizard. A suíte de estrutura confere timeout, conservação e replay da chave original. Catálogo e BI verificam formulário, contagem e detalhe renderizados.

```powershell
$env:NODE_ENV = 'test'
$env:TZ = 'UTC'
$env:EXPO_PUBLIC_API_BASE_URL = 'http://127.0.0.1:1/api/v1'
$evidence = Join-Path $env:TEMP ('arenago-ref03-r13-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $evidence | Out-Null
node --test --test-concurrency=1 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=tap "--test-reporter-destination=$evidence/frontend.tap.log" tests/adminHistory.test.cjs tests/adminBi.test.cjs tests/adminGeneralBi.test.cjs tests/adminExperienceCatalog.test.cjs tests/adminEventTemplatePicker.test.cjs tests/adminRealEvents.test.cjs tests/adminUsersPermissions.test.cjs tests/adminEventSetup.test.cjs tests/adminEventSettings.test.cjs tests/adminEventStructure.test.cjs tests/roleRoutingIntegration.test.cjs
$LASTEXITCODE
```

Backend, a partir de `backend`, em uma sessão PowerShell dedicada. Se a inicialização do Node/tsx for bloqueada por ENOMEM no Codex, executar o mesmo comando manualmente.

```powershell
$env:NODE_ENV = 'test'
$env:TZ = 'UTC'
$env:DOTENV_CONFIG_PATH = Join-Path $env:TEMP ('arenago-absent-' + [guid]::NewGuid().ToString('N'))
$env:DATABASE_URL = 'postgresql://synthetic:synthetic@127.0.0.1:1/unused'
$env:DATABASE_DIRECT_URL = $env:DATABASE_URL
$env:EVENTS_TEST_DATABASE_URL = $env:DATABASE_URL
$env:JWT_SECRET = 'a' * 32
$env:JWT_TEMP_SECRET = 'b' * 32
$env:STAFF_IDEMPOTENCY_TTL_SECONDS = '60'
$env:PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS = '60'
$env:ADMIN_IDEMPOTENCY_TTL_SECONDS = '60'
$env:EVALUATION_IDEMPOTENCY_TTL_SECONDS = '60'
$env:TSX_TSCONFIG_PATH = 'tsconfig.test.json'
node node_modules/typescript/bin/tsc --project tsconfig.json --noEmit --incremental false
node node_modules/typescript/bin/tsc --project tsconfig.test.json
npm.cmd run lint
npm.cmd run db:check
node --import tsx --test --test-concurrency=1 --test-reporter=spec test/unit/admin-configuration.test.ts test/unit/admin-configuration-http.test.ts test/unit/admin-experience-templates.test.ts test/unit/admin-general-bi.test.ts test/unit/admin-general-bi-http.test.ts test/unit/admin-event-operations-db-guard.test.ts test/unit/push-migration.test.ts
```

Após autorização específica e aprovação das guardas, reaproveitar concorrência 1 e o loader acima. Fornecer em cada execução as três URLs idênticas por mecanismo privado do operador, sem gravá-las em logs. As duas lanes têm bancos dedicados diferentes e exigem histórico 0014 conferido. Em divergência, interromper.

| Destino local | Comando a partir de `backend` | Cobertura |
| --- | --- | --- |
| `127.0.0.1:55432/arenago_events_test`, descartável, vazio nas tabelas de fixtures, role restrita | `node --import tsx --test --test-concurrency=1 --test-reporter=spec test/integration/admin-configuration.integration.test.ts` | Remoção, início oficial e reagendamento, histórico, ingresso em voo, replay e renomeação com atendimento. |
| `127.0.0.1:55432/arenago_roles_test`, role dedicada, histórico integral | `node --import tsx --test --test-concurrency=1 --test-reporter=spec test/integration/refinamento03-creation.integration.test.ts test/integration/admin-general-bi.integration.test.ts` | Cópia, rollback, independência, legado, vínculos de atendimento, contagem distinta e preservação das métricas anteriores, com isolamento por tabelas temporárias. |

## R1.3 — Validação final dirigida — 10/12/2026

A seleção manual de GPT-6 Luna Medium foi confirmada. Foram executadas as verificações autorizadas que não dependem de acesso aos bancos locais. Esta rodada não repetiu as campanhas integrais do REFINAMENTO-03 anterior.

### Frontend

Comando: `node --test --test-concurrency=1 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=tap --test-reporter-destination=<evidence>/frontend.tap.log` com os 11 arquivos dirigidos listados abaixo, em `app`, Node v24.15.0, `NODE_ENV=test`, `TZ=UTC` e API sintética em loopback porta 1.

- `adminHistory.test.cjs`, `adminBi.test.cjs`, `adminGeneralBi.test.cjs`, `adminExperienceCatalog.test.cjs`, `adminEventTemplatePicker.test.cjs`, `adminRealEvents.test.cjs`, `adminUsersPermissions.test.cjs`, `adminEventSetup.test.cjs`, `adminEventSettings.test.cjs`, `adminEventStructure.test.cjs` e `roleRoutingIntegration.test.cjs`.
- Resultado: 279/279 aprovados; 0 falhas, skipped, cancelados ou TODO; exit code 0.
- Duração medida do processo PowerShell: 128726,9 ms; TAP `duration_ms`: 128599,343.
- Evidências integrais: `%TEMP%\arenago-ref03-r13-a2b78a5c6796471cbc8b4ca03977f7c0` (`frontend.result.json`, `frontend.stdout.log`, `frontend.stderr.log`, `frontend.tap.log`).

### Testes unitários e HTTP do backend

Foi iniciada uma única campanha dos sete arquivos R1.3 com `node --import tsx --test --test-concurrency=1`, reporters spec e TAP, `NODE_ENV=test`, `DOTENV_CONFIG_PATH` apontando para arquivo inexistente, URLs sintéticas idênticas em `127.0.0.1:1`, quatro TTLs de 60 segundos e `TSX_TSCONFIG_PATH=tsconfig.test.json`.

- O loader `tsx` falhou antes de carregar qualquer caso, em todos os sete processos, com `uv_os_get_passwd returned ENOMEM` em `node:os.userInfo`.
- Resultado do runner: sete falhas de inicialização de arquivo e zero casos funcionais executados; exit code 1; duração medida do processo: 756,8 ms; TAP `duration_ms`: 621,702.
- Isto é bloqueio ambiental, não falha funcional dos testes. Conforme a política de execução, não houve retry no Codex.
- Evidências integrais: `%TEMP%\arenago-ref03-r13-backend-9c0250bab6314d179112c7195343b6c6` (`unit.result.json`, `unit.stdout.log`, `unit.stderr.log`, `unit.tap.log`).
- Para retomar manualmente no PowerShell, a partir de `backend`, defina `NODE_ENV=test`, `TZ=UTC`, `DOTENV_CONFIG_PATH` para um caminho inexistente sob `$env:TEMP`, `DATABASE_URL='postgresql://synthetic:synthetic@127.0.0.1:1/unused'`, copie-o para `DATABASE_DIRECT_URL` e `EVENTS_TEST_DATABASE_URL`, defina `JWT_SECRET=('a'*32)`, `JWT_TEMP_SECRET=('b'*32)`, cada um de `STAFF_IDEMPOTENCY_TTL_SECONDS`, `PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS`, `ADMIN_IDEMPOTENCY_TTL_SECONDS` e `EVALUATION_IDEMPOTENCY_TTL_SECONDS` como `60`, e `TSX_TSCONFIG_PATH='tsconfig.test.json'`. Então execute uma vez o comando documentado nesta seção sem alterar a lista de arquivos, capturando `node --test --test-concurrency=1 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=tap --test-reporter-destination=<evidence>\unit.tap.log test/unit/admin-configuration.test.ts test/unit/admin-configuration-http.test.ts test/unit/admin-experience-templates.test.ts test/unit/admin-general-bi.test.ts test/unit/admin-general-bi-http.test.ts test/unit/admin-event-operations-db-guard.test.ts test/unit/push-migration.test.ts`, stdout e stderr separados e `$LASTEXITCODE` imediatamente após o processo.

### Typechecks, lint e migration

- Typecheck de produção, sem emissão e sem incremental: exit code 2. Erro único: `src/events/admin-configuration.service.ts(98,25): TS2322: Type '{}' is not assignable to type 'string'.`
- Typecheck dos testes, também sem emissão e sem incremental: exit code 2, com o mesmo erro de produção.
- Causa: no ramo de `create_experience`, o narrowing dinâmico `'templateId' in payload` não produz para o TypeScript o tipo `string`; o valor inferido `{}` é atribuído a `template.id: string`. A correção necessária é estreitar/validar explicitamente o valor como UUID string antes da atribuição, preservando a validação Zod e o contrato `templateId`. Nenhuma correção de código foi feita nesta rodada.
- Evidências dos typechecks: `%TEMP%\arenago-ref03-r13-static-5033c8e08bd54ce2a7e873b5d5b3a5d3` (`typecheck-production.stdout.log`, `typecheck-tests.stdout.log` e `static.results.json`). Os comandos foram `node node_modules/typescript/bin/tsc --project tsconfig.json --noEmit --incremental false` e o equivalente com `tsconfig.test.json`.
- ESLint oficial `npm.cmd run lint`: aprovado, exit code 0, 6482,5 ms; stdout/stderr no mesmo diretório de evidências estáticas.
- `npm.cmd run db:check`: não concluiu; o CLI foi interrompido na inicialização com `uv_os_get_passwd returned ENOMEM`, exit code 1, 581,0 ms. Não houve diagnóstico oficial do Drizzle nem retry. Comando para execução manual, no diretório `backend`, usando ambiente sintético e sem `.env`: ` $env:DOTENV_CONFIG_PATH = Join-Path $env:TEMP ('arenago-absent-' + [guid]::NewGuid().ToString('N')); $env:DATABASE_URL='postgresql://synthetic:synthetic@127.0.0.1:1/unused'; $env:DATABASE_DIRECT_URL=$env:DATABASE_URL; npm.cmd run db:check; $LASTEXITCODE`.
- Inspeção estática confirmou que a migration 0014 contém a coluna `default_stations` JSONB `NOT NULL DEFAULT '[]'` e seu check de array/strings; o schema define o mesmo campo/check; o journal registra `0014_template_default_stations` no timestamp `1796385600004`; o snapshot `0014_snapshot.json` contém a coluna e o check e aponta para o snapshot anterior. Hashes observados nesta rodada: SQL `6B1446ABC4DFFE339FC324186D38D44890D3894DE0A91D17E9B3EA7C32AA9739`; schema `CE219F2AF477E6172D8C0502BC71C2E05CE4F7A867712150A6941665E8F6DE7F`; journal `83DAE713F11B1EC6BB5BA63C604EE9C5DBE584D2A9EF8EB5CBD560ADE7626E94`; snapshot `E0273C8075942FE2C5F75CC817647CC1DCEC35686BEC8D0D2A7383A6083E52C8`. A correspondência estática foi observada, mas a verificação oficial permanece pendente por ENOMEM.

### PostgreSQL local e migration 0014

Nenhuma integração física nem consulta ao PostgreSQL foi executada: não havia `DATABASE_URL`, `DATABASE_DIRECT_URL` ou `EVENTS_TEST_DATABASE_URL` no ambiente do processo, e arquivos `.env` reais não foram carregados. Portanto, identidade, histórico, hashes e estado inicial de `arenago_events_test` e `arenago_roles_test` continuam sem confirmação nesta rodada.

As guardas das duas lanes exigem o journal e hashes atuais completos, incluindo 0014; a suíte administrativa de `arenago_events_test` também exige tabelas de fixture vazias, enquanto a lane `arenago_roles_test` verifica identidade/role, privilégios, histórico de migrations, ausência de Admin histórico e preserva assinaturas das tabelas públicas com fixtures temporárias. Assim, caso o preflight somente de leitura confirme que ambas as bases têm exatamente 0013 e que 0014 é a única migration ausente, o responsável poderá aplicar exclusivamente o migration pendente pelo migrador oficial `npm.cmd run db:migrate`, em sessão separada para cada banco, fornecendo apenas URLs locais por mecanismo privado e conferindo previamente que todos os hashes/timestamps 0001–0013 coincidem com o checkout. Interromper se houver qualquer diferença ou migration ausente adicional. Não executar `db:migrate` antes dessa conferência; nenhuma migration foi aplicada pelo Codex.

Depois de eventual aplicação manual e preflight aprovado, os comandos de integração permanecem os dois já preparados acima: `node --import tsx --test --test-concurrency=1 --test-reporter=spec test/integration/admin-configuration.integration.test.ts` para `arenago_events_test`, e `node --import tsx --test --test-concurrency=1 --test-reporter=spec test/integration/refinamento03-creation.integration.test.ts test/integration/admin-general-bi.integration.test.ts` para `arenago_roles_test`. Cada lane exige as três URLs idênticas no processo e só prossegue quando sua guarda inteira aprova; não usar URLs reais em logs.

### Build e estado da validação

O build oficial (`npm.cmd run build`) não foi iniciado: as verificações anteriores ainda não estão aprovadas (typechecks falharam, testes unitários e Drizzle check foram bloqueados por ENOMEM e os preflights PostgreSQL não foram executados). `backend/dist` não foi alterado por build nesta rodada e contém 594 arquivos na conferência final. A R1.3 permanece incompleta até a correção explícita do tipo, execução manual bem-sucedida das verificações bloqueadas e aprovação dos preflights/integrações locais; só então o build poderá ser executado. Nenhum acesso a Neon, Render ou produção, migration, backup, staging, commit, push ou deploy ocorreu.
### Retomada manual da R1.3 após corrigir o tipo

O bloco abaixo executa uma vez as sete suítes unitárias/HTTP no PowerShell, sem banco real, registra TAP/spec, stdout, stderr, duração e exit code e impede o carregamento acidental de `.env`. Usar somente depois da correção explícita do erro TS2322. A execução deve ser feita pelo responsável fora do runner que apresentou ENOMEM.

```powershell
Set-Location -LiteralPath 'C:\DoJob\ProgramacaoMobile\backend'
$env:NODE_ENV = 'test'
$env:TZ = 'UTC'
$env:DOTENV_CONFIG_PATH = Join-Path $env:TEMP ('arenago-absent-' + [guid]::NewGuid().ToString('N'))
$env:DATABASE_URL = 'postgresql://synthetic:synthetic@127.0.0.1:1/unused'
$env:DATABASE_DIRECT_URL = $env:DATABASE_URL
$env:EVENTS_TEST_DATABASE_URL = $env:DATABASE_URL
$env:JWT_SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
$env:JWT_TEMP_SECRET = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
$env:STAFF_IDEMPOTENCY_TTL_SECONDS = '60'
$env:PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS = '60'
$env:ADMIN_IDEMPOTENCY_TTL_SECONDS = '60'
$env:EVALUATION_IDEMPOTENCY_TTL_SECONDS = '60'
$env:TSX_TSCONFIG_PATH = 'tsconfig.test.json'
$evidence = Join-Path $env:TEMP ('arenago-ref03-r13-unit-manual-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $evidence | Out-Null
$files = @(
  'test/unit/admin-configuration.test.ts',
  'test/unit/admin-configuration-http.test.ts',
  'test/unit/admin-experience-templates.test.ts',
  'test/unit/admin-general-bi.test.ts',
  'test/unit/admin-general-bi-http.test.ts',
  'test/unit/admin-event-operations-db-guard.test.ts',
  'test/unit/push-migration.test.ts'
)
$tap = Join-Path $evidence 'unit.tap.log'
$nodeArgs = @('--import','tsx','--test','--test-concurrency=1','--test-reporter=spec',
  '--test-reporter-destination=stdout','--test-reporter=tap',"--test-reporter-destination=$tap") + $files
$timer = [Diagnostics.Stopwatch]::StartNew()
& node @nodeArgs 1> (Join-Path $evidence 'unit.stdout.log') 2> (Join-Path $evidence 'unit.stderr.log')
$exitCode = $LASTEXITCODE
$timer.Stop()
[pscustomobject]@{ command=('node ' + ($nodeArgs -join ' ')); files=$files; exitCode=$exitCode;
  durationMs=$timer.Elapsed.TotalMilliseconds; evidence=$evidence } |
  ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $evidence 'unit.result.json') -Encoding utf8
Get-Content -LiteralPath (Join-Path $evidence 'unit.result.json') -Encoding utf8
```

O `db:check` deve ser executado separadamente, também pelo responsável, com arquivo dotenv inexistente e URL sintética, no diretório `backend`:

```powershell
Set-Location -LiteralPath 'C:\DoJob\ProgramacaoMobile\backend'
$env:DOTENV_CONFIG_PATH = Join-Path $env:TEMP ('arenago-absent-' + [guid]::NewGuid().ToString('N'))
$env:DATABASE_URL = 'postgresql://synthetic:synthetic@127.0.0.1:1/unused'
$env:DATABASE_DIRECT_URL = $env:DATABASE_URL
npm.cmd run db:check
$LASTEXITCODE
```

Para as integrações, executar os preflights das próprias suítes antes de qualquer fixture. O operador deve preencher as três URLs idênticas de cada processo por mecanismo local privado; usar apenas os bancos `arenago_events_test` e `arenago_roles_test`, host `127.0.0.1`, porta `55432`. Se a guarda indicar que a única pendência é 0014, comparar novamente todos os hashes/timestamps 0001–0013 com o checkout e somente então, mediante autorização do responsável, executar o migrador oficial `npm.cmd run db:migrate` em sessão direcionada ao respectivo banco local. Interromper se houver qualquer outra divergência. O Codex não executou nem autorizou implicitamente essa migration.
## R1.3 — Correção do erro de tipagem e preparação manual

A criação de experiência agora obtém `templateId` por `configurationBodies.create_experience.parse(payload).templateId`, reutilizando a validação Zod estrita de UUID antes de atribuir o valor tipado. A alteração não usa cast adicional nem modifica o contrato. Os resultados do typecheck manual estão na seção seguinte.

Executor manual preparado fora do repositório: `%TEMP%\arenago-r13-validacao-manual.ps1`, SHA-256 `38EE8C65FCC7DE02F2BD6B2EE846920A01FBEBBCC41E51899FEDAF62CC5F798E`. Validação sintática PowerShell: zero erros. O arquivo executa uma vez sete suítes unitárias/HTTP, os dois typechecks sem emissão, ESLint e Drizzle check em ambiente sintético; somente executa o build oficial se todos os checks anteriores retornarem exit code zero. Registra TAP, spec, stdout, stderr, exit codes e duração em pasta temporária exclusiva e restaura as variáveis do processo. Não foi executado nesta etapa.

Os comandos de integração e as exigências de preflight permanecem descritos na seção R1.3. As bases locais e seu histórico ainda não foram consultados nesta rodada; não há confirmação de que a 0014 seja a única migration pendente ou de que os bancos satisfaçam as guardas. O migrador `npm.cmd run db:migrate` aplica todas as migrations pendentes, portanto sua utilização exige comparação prévia completa do histórico e confirmação do destino. Nenhum comando de migration foi executado. O resultado dessa preparação está na seção de validação manual abaixo.

## R1.3 — Validação manual aprovada e executor PostgreSQL local

A execução manual da R1.3 está registrada em `%TEMP%\arenago-r13-manual-ac23c0491aa8424b86364e7580765d90`. O arquivo `results.json` confirma os seis exit codes. O TAP comprova 296/296 casos no backend, sem falhas, cancelamentos, skips ou TODOs. A evidência frontend anterior confirma 279/279, também sem falhas, cancelamentos, skips ou TODOs. As campanhas anteriores e seus bloqueios continuam registrados como histórico.

| Validação | Resultado | Exit code | Duração do processo |
| --- | --- | --- | --- |
| Frontend dirigido | 279/279 | 0 | 128726,9 ms |
| Unitárias e HTTP backend, sete suítes | 296/296 | 0 | 13864,3 ms |
| Typecheck de produção sem emissão | Aprovado | 0 | 5516,6 ms |
| Typecheck dos testes sem emissão | Aprovado | 0 | 9652,1 ms |
| ESLint | Aprovado | 0 | 6982,5 ms |
| Drizzle check | Aprovado | 0 | 895,1 ms |
| Build oficial NestJS | Aprovado | 0 | 9186,3 ms |

O executor físico manual incorpora o preflight da T07.3.2 e adapta o isolamento de arquivos da T08.3 ao migrador programático oficial do Drizzle. Rode em um PowerShell interativo. O script pede a role de `arenago_events_test` (padrão `arenago`), usa a role fixa `arenago_roles_test` no outro banco e lê as senhas de forma oculta. Digite as senhas apenas no prompt do terminal.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\arenago-r13-postgres-manual.ps1"
```

SHA-256 do executor `59D5E809C197A2EA82813E008569D7F3E72AE0822B982142D49EEDC6D76AC0AC`. O parser do PowerShell e a checagem de sintaxe do Node passaram. A execução física fica a cargo do operador.

Cada banco é processado de forma independente, no destino fixo `127.0.0.1:55432`. O preflight confirma a identidade na conexão, a role restrita, o ownership, a visibilidade dos dados, a exclusividade da sessão e a ausência de Admin histórico. Em `arenago_events_test` também exige que as tabelas de fixtures estejam vazias. O journal físico deve ser exatamente 0001–0013 ou 0001–0014, com os mesmos hashes dos arquivos SQL do checkout e timestamps do journal. Histórico menor, divergente ou schema 0014 parcial bloqueiam o banco afetado. O executor registra o histórico observado para indicar a pendência.

Quando somente a 0014 está pendente, o migrador oficial recebe uma pasta que contém exclusivamente a cópia autenticada da 0014 e sua entrada de journal. O pós-flight deve confirmar os 14 registros, a coluna, a constraint validada, o default vazio nos registros existentes e a preservação dos dados e do restante do schema. A 0014 já registrada e conferida dispensa reaplicação. As suítes da tabela anterior são executadas nas respectivas bases com as guardas originais e concorrência 1. Após cada suíte, o executor compara o estado observado com a referência posterior à migration, por contagens e assinaturas de dados, schema e histórico. Esses registros evidenciam os estados observados e não contêm cópias de linhas.

O caminho `%TEMP%\arenago-r13-postgres-*` é exibido no terminal. Cada pasta de banco recebe o resultado, os exit codes, TAP, stderr sanitizado, preflight e verificações de preservação. `results.json` consolida os dois resultados. A validação física permanece pendente até a execução do operador.

## R1.3 — Reconciliação do pós-flight PostgreSQL

Na execução manual `%TEMP%\arenago-r13-postgres-e19a40f246704b348d01315a931d0a5a`, `arenago_events_test` foi bloqueado pela guarda `role_is_restricted_login` para a role `postgres`. A guarda aceita uma role declarada que seja restrita e tenha os privilégios necessários. `arenago` é a role previamente utilizada e o padrão do executor, mas sua aptidão atual depende do preflight.

Em `arenago_roles_test`, a migration 0014 retornou exit code 0. O pós-flight observou o registro 14 com hash `6b1446abc4dffe339fc324186d38d44890d3894de0a91d17e9b3ea7c32aa9739`, coluna JSONB e CHECK validados. A comparação indicou `dataAndSchema=false` porque o PostgreSQL 18 também registrou a constraint `experience_templates_default_stations_not_null`, tipo `n`, validada, com hash de definição `ab24c4eb8783245182b778c65ae26d9e`. As diferenças observadas são a coluna, o CHECK e essa constraint NOT NULL. As contagens e assinaturas das tabelas, índices, histórico anterior e identidade coincidem. Nenhuma suíte física foi iniciada.

O executor `%TEMP%\arenago-r13-postgres-r2.ps1`, SHA-256 `539C3D7CE432BD99A3E9C67841D35F79F88FC53D13E55AC53C2FB138B18154ED`, reconhece somente essa constraint NOT NULL com nome, tipo, validação e hash exatos na comparação do schema anterior. As demais constraints continuam comparadas. No banco de roles, quando 0014 já consta aplicada, o executor reconcilia os snapshots da execução anterior e exige que o estado atual coincida com o pós-flight anterior antes de iniciar as integrações. O executor e seu código Node foram conferidos sintaticamente, sem conexão ou execução física nesta rodada.

Comando para execução manual: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\arenago-r13-postgres-r2.ps1"`. As senhas são recebidas exclusivamente no terminal. A validação física permanece pendente.
## R1.3 — Integrações físicas de roles e histórico do banco de eventos

A execução manual `%TEMP%\arenago-r13-postgres-8d53bffb0e28475898899adda92b018b` aprovou `refinamento03-creation.integration.test.ts` com 11/11 e `admin-general-bi.integration.test.ts` com 1/1. Cada processo teve exit code 0, sem falhas, skips, cancelamentos ou TODO. Os dois pós-flights registraram preservação de dados. A reconciliação da migration 0014 no banco de roles confirmou preservação de histórico, identidade, dados e schema e inicialização da coluna.

O preflight de `arenago_events_test`, com role `arenago`, registrou 12 migrations e bloqueou antes da integração. Os timestamps 0001–0012 correspondem ao checkout. Os hashes 0001–0009 e 0011–0012 coincidem. O hash físico da 0010 é `03c358110a3233ef2006aa0faa27b47916ae2c7b646ce9bc3fc800a0e3b61afd`, correspondente ao SQL atual com CRLF, enquanto o hash do arquivo LF no checkout é `3f542cdd876994d500b8f8d99fdbf1f915286d855ff9311c66e47c12f1b1242f`. Faltam 0013 e 0014. Não houve migration ou integração nessa lane.

O executor `%TEMP%\arenago-r13-events-only.ps1`, SHA-256 `65F7F1AE14CB52412360904197A980DE3CC3C482AA2469F89D30BDFCEE0F5C5D`, preserva as guardas e executa somente `admin-configuration.integration.test.ts`. Foi conferido sintaticamente e continua bloqueando o histórico atual. Não executá-lo antes da regularização.

A regularização exige autorização específica para aplicar 0013 e 0014 nesse banco. A diferença física da 0010 precisa ser resolvida de forma compatível com a guarda, que compara o hash dos bytes reais do checkout com o journal físico. Alterar o journal, remover a comparação ou normalizar o hash dentro da guarda não é uma solução autorizada. Uma alternativa a preparar após autorização é utilizar um checkout isolado com os bytes históricos CRLF autenticados para 0010, conferir que todos os demais arquivos e timestamps correspondem, criar um diretório isolado de migrations contendo apenas as migrations autorizadas 0013 e 0014 e aplicar pelo migrador oficial após preflight, com pós-flight de histórico e assinaturas. A integração deverá executar no mesmo checkout compatível e passar por todas as guardas. A preparação foi concluída na seção seguinte. A execução física permanece pendente.

## R1.3 — Regularização autorizada da lane de eventos

O executor manual está em `%TEMP%\arenago-r13-events-0013-0014.ps1`. Seu SHA-256 é `4AB6E978CE8BD439F88A43689C20763CAA9C7A855BB4D6E377F15A38C01C378E`. Rode em um terminal PowerShell interativo. A senha da role fixa `arenago` é recebida com entrada oculta.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\arenago-r13-events-0013-0014.ps1"
```

O preflight exige o destino `127.0.0.1:55432/arenago_events_test`, as 12 migrations físicas autenticadas, os objetos esperados até a 0012 e a ausência de objetos da 0013 e da 0014. A cópia isolada reproduz os bytes CRLF da 0010, confirmados pelo hash físico. O migrador oficial recebe somente 0013 e 0014, com os hashes e timestamps aprovados.

O pós-flight exige os 14 registros, os objetos novos e a preservação do histórico anterior, dos dados e do restante do schema. Só então o executor roda `admin-configuration.integration.test.ts` na cópia isolada, com as guardas da suíte, e compara novamente os estados do banco. Os resultados e o TAP ficam em `%TEMP%\arenago-r13-events-0013-0014-*`.

A sintaxe do PowerShell e do código Node foi conferida. A preparação sem conexão confirmou o hash da 0010 na cópia e a seleção exclusiva dos dois SQLs pelo leitor do Drizzle. A aplicação das migrations e a integração ficam para a execução manual.

## R1.3 — Correção da fixture de configuração administrativa

A execução manual em `%TEMP%\arenago-r13-events-0013-0014-315466b5daed4eec89c8f21a42380bc6` aplicou 0013 e 0014 com exit code 0. O pós-flight confirmou as 14 migrations e a preservação dos dados. A suíte administrativa retornou exit code 1 em 5024,76 ms, com 188 registros `hookFailed` no TAP. Todos trazem SQLSTATE `42P08` no mesmo `INSERT` de preparação. A preservação dos dados também foi confirmada após a suíte.

A fixture passou a tipar cada parâmetro como UUID nas duas referências e a converter o UUID para texto no nome do modelo. A alteração é restrita à fixture. As regras, guardas e assertions permanecem as mesmas.

O executor abaixo exige as 14 migrations físicas, preserva a 0010 em CRLF na cópia isolada e executa somente `admin-configuration.integration.test.ts`. O resultado, TAP e pós-flight são gravados em `%TEMP%\arenago-r13-admin-configuration-retest-*`.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\arenago-r13-admin-configuration-retest.ps1"
```

SHA-256 do executor `B43BE64FC1A70956B9F57F09078304A4BB0C35368D5B4A7F5DA238A9405B7EEA`. A sintaxe foi conferida e os 14 hashes da cópia foram comparados ao histórico físico registrado, sem conexão com o banco. A revalidação física da fixture continua pendente.

## R1.3 — Revalidação administrativa com um cenário reprovado

Na execução manual `%TEMP%\arenago-r13-admin-configuration-retest-f42630c29c6f464b9007e40c80c464b5`, 187/188 passaram. O cenário `R1.2 PostgreSQL bloqueia início oficial mesmo sem inscritos e bloqueia histórico terminal` recebeu HTTP 400 porque a fixture omitiu `expectedUpdatedAt` ao solicitar alteração de início. A fixture passou a ler a versão oficial com precisão de microssegundos e incluí-la no pedido. A assertion continua exigindo HTTP 409 e `EVENT_START_CHANGE_LOCKED`.

O pós-flight encontrou a tabela `events` ocupada. A inspeção da fixture encontrou um evento `BAD__...` registrado em `createdIds` mas não em `createdCodes`, embora o DELETE exija ambos. O código foi ajustado para registrar o código. Os logs disponíveis não contêm o UUID nem o conteúdo das linhas remanescentes, portanto não comprovam que todas as linhas encontradas pertençam à fixture. A origem exata dos registros restantes precisa ser confirmada antes de qualquer exclusão. Nenhuma limpeza foi executada.

O executor `%TEMP%\arenago-r13-admin-scenario-retest.ps1` filtra o nome completo do cenário e preserva as guardas e pós-flight da lane de eventos. SHA-256 `C0368BB1B10F890C24D2B4F43493909B3AB1E4A703320E0C6F9ED8B5910EDA40`. Sua sintaxe foi conferida. O preflight bloqueará enquanto houver dados em tabelas de fixture. A correção do registro de limpeza afeta a infraestrutura compartilhada dessa suíte, por isso a aprovação do caso isolado não comprovará os outros caminhos de cleanup e o arquivo completo precisará ser revalidado quando o estado inicial estiver seguro.

### Reexecução integral final

Na evidência `%TEMP%\arenago-r13-admin-configuration-retest-49d1b6d6e1f44496bdd096169ac28e8b`, `admin-configuration.integration.test.ts` foi executado com 188 testes: 188 aprovados, 0 falhas, 0 cancelados, 0 skips e 0 TODO; exit code 0, `passed: true`, `preserved: true`, duração do runner 56.590,9464 ms. A migration consta como `already_applied`, sem reaplicação. `integration-result.json` e `result.json` registram esses valores; `admin-configuration.tap.log` termina em `1..188`, `# pass 188`, `# fail 0` e duração TAP 56.512,9374 ms. `admin-configuration.stderr.log` está vazio. O resultado é conferido diretamente nos arquivos dessa execução; o wrapper registrou 62.903,9452 ms no total. O resultado anterior 187/188 permanece apenas como histórico, não é agregado à reexecução aprovada.
