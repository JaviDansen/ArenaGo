# REFINAMENTO-02 — Staff e avaliações do Participante

## Estado e base

Implementação originalmente preparada sobre `develop`, commit-base `ded2ac5e947cc01be970db26864eeaf98f7001db`. O histórico das campanhas iniciais, falhas e bloqueios ambientais está preservado abaixo. A consolidação R2 foi aprovada com frontend 355/355, backend 46/46, typechecks, lint e build oficial Nest aprovados; o commit `30990db7036e35e61c9ffb6722fef68111f21050` foi publicado em `origin/develop`. Em 07/12/2026, o responsável aprovou a homologação visual R2 no Expo e solicitou exclusivamente o ajuste visual R3 documentado ao final. O ajuste R3 está preparado; a validação dirigida permanece pendente. `.gitattributes` continua fora do escopo.

## Situação dos nove ajustes

| Item | Implementação |
| --- | --- |
| 1 — A01/A02, estrelas dos cards | Home e histórico reutilizam `ReadOnlyRating`. Cinco estrelas compactas, preenchimento dourado proporcional, restantes neutras, descrição acessível e nenhuma ação própria. Exibição exige participação finalizada, avaliação enviada, sem pendência e inteiro 1–5. Cards sem nota válida, incluindo API anterior sem o campo, ficam sem estrelas. |
| 2 — B02, Eventos Staff | O gesto usa `staff.refresh`, com o indicador nativo e polling de 60 segundos existente. O botão rotineiro foi retirado. Erros mantêm “Tentar novamente”. |
| 3 — B03, painel operacional | O gesto usa `store.refreshPanel`, relendo estações, experiências e controle de entrada conjuntamente. Polling de 5 segundos e revalidação de fase/eventos de 60 segundos continuam nas funções existentes. |
| 4 — B04, controle de entrada | O gesto usa a função manual existente, que relê intenções e estado oficial e fecha a confirmação antiga. Leitura manual fica bloqueada durante mutação ou carregamento. Recuperação de erro/storage permanece explícita. |
| 5 — B05, estação operacional | O gesto reutiliza `refresh` e a releitura operacional dependente. Respeita busy, loading, verificação, foco, visita e identidade. Recuperação explícita aparece em erro/storage. |
| 6 — C01/C02, textos da fila externa | Removidos o bloco técnico FIFO, com ícone/fundo/espaçamento, e o subtítulo “Fila de acesso ao evento”. Cabeçalho, evento, ícone e estado continuam disponíveis. |
| 7 — C03, autorização Staff | Retirada a explicação rotineira sobre eventos autorizados da tela de descoberta. A seleção usa o serviço de autorização existente. |
| 8 — C04, desativação | Card informa somente a quantidade aguardando observada e a liberação de entrada ao desativar, com zero/singular/plural. O modal continua contabilizando também a chamada pendente, explicando variação antes da execução e confirmação final pelo servidor. |
| 9 — D, botões indisponíveis | Padrão exclusivo do Staff real com fundo `liveColors.iconFill`, texto/borda `liveColors.muted` e opacidade integral. Ícones acompanham o texto. Disabled e bloqueio de onPress continuam determinados pelos critérios anteriores. |

## Contrato e leitura da avaliação

`GET /participations/history` acrescenta `evaluation.rating: number | null`. A nota vem de `evaluations.rating`, já selecionada pelo `LEFT JOIN evaluations v ON v.participation_id=p.id` na projeção central. Não foi necessária consulta adicional. O serviço valida o inteiro 1–5 de uma avaliação existente e retorna null sem avaliação. A resposta mantém somente eligible, submitted, pending e rating em evaluation, sem comentários.

A seleção de participações continua limitada a `p.user_id` e aplica cursor, ordem e lookahead antes das agregações. O novo campo utiliza o snapshot read-only existente. Cada participação recebe sua nota, inclusive quando há participações distintas no mesmo evento. Novas leituras consultam a nota atualizada após edição.

`participationHistoryService`, `homeOverview` e a tela da lista já preservam/encaminham a avaliação recebida, dispensando novas requisições por card ou mudanças nesses módulos. A função visual exige nota válida e envio confirmado. A ausência do campo em uma API anterior é aceita, exibindo o card sem estrelas. O componente interativo `StarRating` continua sendo usado nos formulários.

## Atualização manual Staff

`StaffLiveScreen` concentra `RefreshControl`, `alwaysBounceVertical` e `flexGrow: 1` para conteúdo curto. Eventos fornece a leitura diretamente por props. As seções operacionais registram suas funções de leitura no mesmo contêiner via `useStaffPullToRefresh`, pois compartilham a tela de navegação e o scroll. O hook mantém o callback atual e remove o registro ao mudar foco, conta, evento, seção ou estação.

O contêiner permite uma atualização manual em voo. Um token vincula o indicador àquela execução. Sucesso ou erro encerra o indicador no finally, e a remoção do registro encerra a atualização visual ao sair do escopo. A conclusão de uma leitura antiga não libera o indicador de outra seção. As funções de leitura continuam responsáveis pelos seus erros visíveis, por descartar respostas antigas e por recuperar intenções. O gesto só chama leituras. Os serviços de polling, mutação, idempotência e autorização continuam sendo os existentes.

Os testes antigos que acionavam botões rotineiros agora acionam `ScrollView.props.refreshControl.props.onRefresh`, preservando suas verificações de autorização, concorrência e recuperação. Os harnesses das telas isoladas recebem o contêiner real para exercitar o indicador. O valor observado no card de desativação usa waitingCount, enquanto a prova anterior da quantidade total permanece no modal.

“Fila compartilhada entre as estações” e os indicadores de atualização automática continuam na apresentação operacional. O estilo novo dos botões é importado somente pelas telas e seções reais do Staff. Os componentes Admin, Staff Demo e seu `StaffButton` não foram editados.

## Arquivos

- Participante: `app/components/ui/ReadOnlyRating.js`, `app/components/ParticipationCard.js`, `app/screens/home/HomeScreen.js`.
- Staff: `app/screens/staff/StaffEventsNavigator.js`, `StaffEntryControlRealScreen.js`, `StaffStationOperationalScreen.js`; componentes `StaffLiveScreen.js`, `StaffRefreshContext.js`, `StaffEntrySections.js`, `StaffStationSections.js`, `staffDisabledButton.js`.
- Backend: `backend/src/evaluations/evaluation-read.types.ts`, `evaluation-read.service.ts`.
- Regressões novas: `app/tests/refinamento02Rating.test.cjs`, `refinamento02StaffRefresh.test.cjs`, `helpers/staffLiveHarness.cjs`.
- Regressões/harnesses adaptados: `app/tests/participante01Home.test.cjs`, `staffEntryControlScreen.test.cjs`, `staffStationOperational.test.cjs`, `staffEventDiscovery.test.cjs`, `staffRealNavigation.test.cjs`, `staffBackground.test.cjs`, `roleRoutingIntegration.test.cjs`, `helpers/questionnaireHarness.cjs`; `backend/test/unit/evaluation-read.test.ts`, `backend/test/integration/evaluation-read.integration.test.ts`.
- Documentação e evidência: este relatório e `qa-evidence/REFINAMENTO_02-changes.diff`.

## Regressões preparadas

- Notas 1–5, cores, cinco estrelas, acessibilidade, ausência de interação própria, navegação do card e Home com o ID correto.
- API anterior sem nota, null, string, fora de faixa, decimal, participação cancelada/em andamento e avaliação pendente.
- Backend com notas distintas no mesmo evento, avaliação ausente, edição refletida, projeção sem comentário, consulta delimitada por titularidade e uma leitura de histórico por página. A prova física existente recebeu a expectation do rating, com suas guardas e limpeza anteriores.
- Indicador do RefreshControl durante leitura pendente, duplo gesto deduplicado, encerramento em sucesso/erro, troca de escopo e resultado tardio sem liberar indicador novo, desabilitação e conteúdo curto.
- Regressões anteriores de sessão/foco, leituras concorrentes, polling e operações críticas do Staff adaptadas ao gesto. Provas de recuperação e do resultado definitivo da desativação permanecem.
- Texto de desativação em zero/singular/plural, remoção dos dois textos da fila e contraste/bloqueio das ações indisponíveis.

## Validação automatizada — 06/12/2026

O responsável confirmou Luna Medium e autorizou esta campanha. Base `develop`/`ded2ac5e947cc01be970db26864eeaf98f7001db`, staging vazio e `.gitattributes` não rastreado fora do cumulativo. SHA inicial conferido: `105B9405D9A7A8B2FDA98F3202A5773C54F19A1A93A634763F4F764E9224659C`.

### Frontend

Comando em `app/`: `NODE_ENV=test node --test --test-reporter=spec` seguido pelos 15 arquivos listados na seção de comandos abaixo. Exit code 1. Os casos novos de `refinamento02Rating.test.cjs` (2) e `refinamento02StaffRefresh.test.cjs` (3) aparecem aprovados no output. A suíte incluiu as regressões de navegação, histórico/paginação, polling, recuperação e Staff.

O output transmitido ao runner foi truncado antes do resumo TAP e não foi salvo em arquivo; por isso a contagem global de pass/fail/skipped não pôde ser recuperada com segurança e não foi inferida. Falhas observadas incluem mudança na ordem dos Hooks em `StaffEntryControlRealScreen` (`Rendered more hooks than during the previous render`, chamada de `useStaffPullToRefresh` em `StaffEntryControlRealScreen.js:346`), o teste de refresh durante POST em `staffStationOperational.test.cjs:2233`, e regressões integradas de acesso/polling no arquivo `staffEntryControlScreen.test.cjs`. Avisos de `react-test-renderer` deprecated, componentes mockados nomeados `default` e atualizações fora de `act(...)` não foram, por si só, tratados como falhas. A suíte não foi repetida.

### Backend e verificações estáticas automatizadas

Os testes unitários dirigidos foram `evaluation-read.test.ts` e `evaluation-read-http.test.ts`. O processo foi configurado com `NODE_ENV=test`, `DOTENV_CONFIG_PATH` apontando para um caminho temporário inexistente, `DATABASE_URL` e `DATABASE_DIRECT_URL` sintéticas em `127.0.0.1:1/arenago_synthetic_test` e os quatro TTLs de idempotência em `60`. Nenhum banco foi acessado. A execução conjunta e a tentativa diagnóstica sequencial retornaram exit code 1 por `uv_os_get_passwd returned ENOMEM` durante a inicialização de `tsx`; ambos os arquivos tiveram 0 casos executados. O bloqueio é ambiental, não uma falha funcional comprovada. Evidências e códigos de saída em `%TEMP%\arenago-ref02-validation-20261206\`.

| Verificação | Comando | Resultado | Exit code |
| --- | --- | --- | ---: |
| Typecheck produção | `tsc --project tsconfig.build.json --noEmit --incremental false` | Aprovado | 0 |
| Typecheck testes | `tsc --project tsconfig.test.json` | Aprovado | 0 |
| ESLint backend | `npm run lint -- --no-fix` | Aprovado | 0 |
| Testes backend leitura | `node --import=tsx --test --test-reporter=spec test/unit/evaluation-read.test.ts test/unit/evaluation-read-http.test.ts` | Bloqueados na inicialização; 0 casos executados | 1 |

Não há migration nova nesta task. O app JavaScript não tem script de typecheck.

### Build Nest e integridade de `dist`

O build isolado não foi validado. A primeira tentativa não resolveu corretamente o caminho absoluto da configuração temporária. Na tentativa seguinte, uma incompatibilidade do PowerShell ao calcular caminhos relativos deixou os argumentos `--config` e `--path` vazios; a CLI executou o `nest build` padrão e retornou 0. Essa execução não corresponde ao comando isolado autorizado e alterou o diretório ignorado `backend/dist`: 577 arquivos antes, 591 depois, 34 hashes alterados, 15 arquivos adicionados e 1 removido. As configurações temporárias criadas em `%TEMP%\arenago-ref02-validation-20261206\nest-build` foram removidas; os logs e manifestos de hashes permanecem na pasta de evidências. O `dist` não pôde ser restaurado a partir dos hashes, que não contêm o conteúdo original. Não foi feito novo build nem limpeza abrangente. A alteração do `dist` é a limitação operacional desta validação e requer decisão do responsável sobre recuperação a partir de uma cópia de segurança, se existente.

### Escopo, evidências e estado

Não houve acesso a Neon, Render ou banco real, migrations, deploy, staging, commit ou push. As falhas de frontend e o bloqueio ENOMEM impedem declarar a campanha aprovada. O build isolado permanece sem resultado válido. As evidências produzidas estão em `%TEMP%\arenago-ref02-validation-20261206\`; o stdout frontend foi parcialmente truncado pelo transporte e seus totais não são afirmados. Inspeções estáticas anteriores permanecem descritas no registro da implementação, mas não substituem os testes.

Comando frontend recomendado em `app/`, com `NODE_ENV=test`, sem dotenv real e com transporte simulado:

```powershell
node --test --test-reporter=spec tests/refinamento02Rating.test.cjs tests/refinamento02StaffRefresh.test.cjs tests/participante01Home.test.cjs tests/participationActionScreens.test.cjs tests/participationHistoryService.integration.test.cjs tests/staffEntryControlScreen.test.cjs tests/staffStationOperational.test.cjs tests/staffEventDiscovery.test.cjs tests/staffRealNavigation.test.cjs tests/staffBackground.test.cjs tests/staffPolling.test.cjs tests/staffDashboard.test.cjs tests/staffEntryControl.test.cjs tests/roleRoutingIntegration.test.cjs tests/staffScreens.test.cjs
```

A seleção cobre os componentes novos, consumidores do histórico, quatro telas Staff, mecanismos reutilizados e o isolamento de navegação. `staffScreens` cobre a preservação do Demo. Dependências QA ausentes devem ser registradas como skips. Não instalar dependências automaticamente para contornar a ausência.

Backend recomendado em `backend/`, com NODE_ENV=test, dotenv dirigido a um arquivo temporário sintético, URLs sintéticas em loopback porta 1, transportes mockados e os quatro TTLs ADMIN, STAFF, PARTICIPANT_QUEUE e EVALUATION explicitamente definidos:

```powershell
$env:TSX_TSCONFIG_PATH = 'tsconfig.test.json'
node --import=tsx --test --test-reporter=spec test/unit/evaluation-read.test.ts test/unit/evaluation-read-http.test.ts
```

Recomenda-se typecheck backend de produção com `tsc --project tsconfig.build.json --noEmit --incremental false`, typecheck dos testes com `tsc --project tsconfig.test.json` e lint backend após autorização. O app JS não dispõe de script de typecheck. Não executar o arquivo de integração PostgreSQL nesta campanha sintética. Qualquer execução física requer autorização própria e as guardas existentes.

No Expo, validar gesto com conteúdo curto, sucesso/erro e navegação durante leitura nas quatro telas. Operar chamadas/confirmações para conferir que o gesto fica bloqueado durante escrita e que os intervalos de polling permanecem. Conferir estrelas 1–5 em telas estreitas/fontes ampliadas, atualização após edição e versão antiga da API.

## R1 — correções após a primeira campanha

Entrada conferida: `D6B8363016E4D6C5EC8BC6354BF2AABFED3332F612A344860060D973FA280158`. Nesta rodada não foram executados testes, lint, typecheck ou build. Os resultados da campanha anterior acima não são resultados da R1. As causas abaixo foram confirmadas por inspeção do código e das adaptações das assertions; os totais perdidos do frontend não foram reconstruídos por suposição.

### R1-A — Hooks e contexto da entrada

`useStaffPullToRefresh` estava depois dos retornos por `accessDenied` e contexto obsoleto. Foi movido com o callback para antes de ambos. O Hook é chamado em toda renderização, mas só registra a leitura com contexto atual, identidade válida e tela visível. A guarda relê `store.getSnapshot()` no instante do gesto. A mudança de `accessDenied` também participa da instalação do contexto: após a negativa removê-lo, a recuperação da mesma identidade volta a consultar o estado oficial. A estação e o painel já chamavam o Hook antes dos retornos antecipados; o painel recebeu checagem de contexto atual na inscrição e guarda que relê o snapshot do store.

### R1-B — aceitação do gesto e indicador

`StaffLiveScreen` iniciava o indicador antes de chamar o callback, enquanto `StaffRefreshContext` verificava enabled dentro desse callback. A recusa podia iniciar um indicador sem leitura. O registro agora fornece callback e guarda separadamente. O contêiner verifica a guarda atual antes de reservar o voo e ativar o indicador. O Hook usa referências atuais para ambos. O callback do gesto retorna false quando recusado e true após uma atualização aceita, permitindo que os testes comprovem a aceitação; isso não altera o contrato HTTP.

Entrada e estação repetem as guardas no callback de recuperação explícita. Na estação, dispatching e acknowledging são consultados por referência, além de busy, loading, verificação de diálogo, foco e contexto. Isso protege inclusive o intervalo antes do próximo render e os callbacks capturados antes do POST. A recuperação manual de negativa local da estação continua disponível quando a identidade e o contexto ainda permitem a releitura. A reserva e as regras dos coordenadores, POSTs, recibos e idempotência não foram modificadas. O token do voo continua impedindo que uma leitura antiga encerre o indicador de outra seção.

### R1-C — regressões revisadas

Foram revisadas as substituições de botões por gesto nos testes de entrada, estação, descoberta e navegação real/integrada. As provas existentes de polling, erro, autorização, troca de conta/sessão/evento/estação, persistência e callbacks antigos continuam presentes. Nos testes de recuperação após falha parcial, o indicador desligado é acompanhado pela próxima tentativa que realmente recupera os dados. `staffRealNavigation` só precisava do host RefreshControl no mock; não havia assertion de bloqueio substituída ali.

- `staffStationOperational.test.cjs`: a assertion incorreta refreshing=true durante POST foi substituída pela recusa comprovada do gesto capturado, zero GETs adicionais, indicador falso, busy/ação bloqueada, intenção intacta, um único POST e nova leitura aceita após conclusão.
- `staffEntryControlScreen.test.cjs`: acrescentadas transições acesso normal → negado → restaurado, identidade indisponível → restaurada e foco/background, incluindo ausência de registro/leitura quando inválido. Outra regressão prova bloqueio do gesto durante POST com preservação de intenção, busy e escrita única, e retomada posterior.
- `roleRoutingIntegration.test.cjs`: o caso STAFF02-AUD-01 confundia verificação de acesso com refresh manual. Agora exige indicador falso e gesto recusado durante a verificação, mantendo as provas de ocultação de dados, modal obsoleto, retorno oficial e recuperação.
- `refinamento02StaffRefresh.test.cjs`: acrescentado callback capturado que observa bloqueio atualizado, recusa sem leitura/indicador e liberação posterior, com deduplicação. As provas anteriores de sucesso/erro e troca de escopo com resposta tardia permanecem.

Arquivos desta R1: os cinco arquivos funcionais `StaffEntryControlRealScreen.js`, `StaffStationOperationalScreen.js`, `StaffEventsNavigator.js`, `StaffRefreshContext.js`, `StaffLiveScreen.js`; os quatro testes acima; este relatório e o cumulativo (11 arquivos nesta rodada). O cumulativo mantém 27 arquivos de conteúdo, mais o próprio diff (28 arquivos da task). Não houve alteração adicional nas estrelas, backend, contratos ou migrations.

### Bloqueios e incidente preservados

O ENOMEM anterior continua classificado como bloqueio ambiental, com 0 casos backend executados. Não houve nova tentativa. O responsável decidiu manter temporariamente o `backend/dist` atual de 591 arquivos; não foi tentada restauração, limpeza ou recompilação. Logs e manifestos da campanha anterior continuam em `%TEMP%\arenago-ref02-validation-20261206`. A R1 compara hashes de todos os arquivos do dist antes/depois em `%TEMP%\arenago-ref02-r1-static`; essa conferência não é um build. Um futuro build Nest requer autorização própria, com argumentos temporários validados e interrupção imediata caso a preparação falhe.

### Comandos preparados para revalidação com Luna Medium

Executar somente após confirmação do modelo e autorização. No PowerShell, na raiz, o script abaixo grava stdout/stderr completos diretamente no arquivo, sem depender do output transmitido ao runner. O Node gera TAP e spec na mesma execução, mais um JSON com comando, arquivos e exit code. Registrar em relatório os totais tests/pass/fail/skipped/cancelled do fim de cada log TAP, o exit code armazenado e os nomes de todos os logs; campanhas sobrepostas não devem ser somadas.

```powershell
$ErrorActionPreference = 'Stop'
$repo = (Get-Location).Path
if (-not (Test-Path -LiteralPath (Join-Path $repo 'app/tests/refinamento02StaffRefresh.test.cjs'))) { throw 'Executar na raiz ArenaGo' }
$logs = Join-Path $env:TEMP ('arenago-ref02-r1-validation-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $logs | Out-Null
$env:NODE_ENV = 'test'
$env:DOTENV_CONFIG_PATH = Join-Path $logs 'intentionally-absent.env'
# Duas saídas do mesmo processo, sem Tee-Object nem repetição de suíte.
$capture = @'
const fs = require('node:fs');
const cp = require('node:child_process');
const path = require('node:path');
const [repo, logs] = process.argv.slice(2);
const files = ['refinamento02StaffRefresh', 'staffEntryControlScreen', 'staffStationOperational',
  'staffEventDiscovery', 'staffRealNavigation', 'staffBackground', 'staffPolling', 'staffDashboard',
  'staffEntryControl', 'roleRoutingIntegration', 'staffScreens'].map(n => `tests/${n}.test.cjs`);
const spec = path.join(logs, 'frontend.spec.log');
const tap = path.join(logs, 'frontend.tap.log');
const fd = fs.openSync(path.join(logs, 'frontend.runner.log'), 'w');
let result;
try {
  result = cp.spawnSync(process.execPath, ['--test', '--test-reporter=spec', '--test-reporter-destination=' + spec,
    '--test-reporter=tap', '--test-reporter-destination=' + tap, ...files],
    {cwd: path.join(repo, 'app'), env: {...process.env, NODE_ENV: 'test'}, stdio: ['ignore', fd, fd]});
} finally { fs.closeSync(fd); }
const metadata = {command: 'node --test (spec + tap)', files, status: result.status,
  signal: result.signal, error: result.error?.message ?? null, logs: {spec, tap}};
fs.writeFileSync(path.join(logs, 'frontend.result.json'), JSON.stringify(metadata, null, 2));
console.log(JSON.stringify(metadata, null, 2));
process.exit(result.status ?? 1);
'@
$runner = Join-Path $logs 'capture.cjs'
[IO.File]::WriteAllText($runner, $capture, (New-Object Text.UTF8Encoding($false)))
node $runner $repo $logs
$frontendExit = $LASTEXITCODE
Write-Output "Frontend exit code: $frontendExit; evidências: $logs"
```

Seleção dirigida da R1: 11 arquivos Staff e navegação afetados. As estrelas/contratos frontend não foram alterados nesta correção; não é necessário repetir sua campanha por causa da R1. O backend continua com os dois testes de leitura pendentes por ENOMEM e sua execução será definida em autorização posterior (ou manual pelo responsável). Typechecks e lint anteriores permanecem aprovados para o backend sem novas alterações. Nenhum desses comandos foi executado nesta rodada. Não incluir testes físicos nem build nesta revalidação sem autorização específica.

Inspeções estáticas da R1 concluídas com exit code 0: parsing dos 26 arquivos JS/CJS/TS do cumulativo, whitespace, aplicação direta em cópia da base, reversibilidade e reconstrução dos 27 arquivos comparados ao working tree normalizando apenas CRLF/LF. A comparação com o patch de entrada confirmou os dez arquivos de conteúdo descritos acima (11 incluindo o próprio diff), sem outras mudanças nesta rodada. Inspeção da posição dos Hooks concluída; hashes dos 591 arquivos de dist e de `.gitattributes` preservados; staging vazio. Evidências em `%TEMP%\arenago-ref02-r1-static\inspection.json` e `patch-inspection.json`; SHA final informado na entrega para evitar autorreferência no diff. Essas inspeções não comprovam aprovação dos testes preparados.

## Revalidação R1 — resultado consolidado preservado

A campanha frontend autorizada executou os 15 arquivos originais uma única vez, com entrada `5224FACA5C3DDBC0D1AAAF6BFAB0B42280554F94F718BC63351B485FA3A6D068`. Resultado: **355 testes; 352 aprovados; 3 reprovados; 0 skipped, cancelados e todo; exit code 1; duração 187749,6962 ms**. Estes totais não são somados à campanha inicial sem resumo recuperável. Spec/TAP completos estão em `%TEMP%\arenago-ref02-r1-validation-bf36ec2716054572a4a68f1aa82eccb9\frontend.spec.log` e `frontend.tap.log`. A mesma pasta contém `command.json`, `capture.cjs`, `runner.stdout-stderr.log` (vazio), `runner.result.json` (status 1, signal/error null), `frontend.exit` e manifestos dos 591 arquivos de dist, preservados naquela campanha.

Passaram as regressões de Hooks e perda/recuperação de acesso, a guarda atualizada do contêiner, o bloqueio durante POST na estação e as estrelas. Nenhum novo erro de ordem de Hooks foi reportado. Os três testes abaixo falharam; nomes completos, valores e stacks são preservados também nos logs originais:

1. `REF02 R1 entrada recusa gesto capturado durante POST e preserva busy, intenção e escrita única`: `AssertionError [ERR_ASSERTION]: botão Chamar próximo não deve estar desabilitado ao pressionar`; actual undefined, expected true, operator `==`. Stack: `Object.press` em `staffEntryControlScreen.test.cjs:463:14`, `TestContext.<anonymous>` em `:651:13`, seguido por `Test.run` (`node:internal/test_runner/test:1208:7`) e `Test.processPendingSubtests` (`:831:7`).
2. `R3-01, R3-02, R3-03 e R3-04: revalidação parcial não trava botão Atualizar estações, negativa concorrente na entrada propaga ao painel, 404 tardio de fila abandonada é ignorado e experiência desconhecida recupera após falha de rede`: `AssertionError [ERR_ASSERTION]` em `assert.ok(app.hasText('Acesso ao evento indisponível'))`; actual false, expected true, operator `==`. Stack: `TestContext.<anonymous>` em `roleRoutingIntegration.test.cjs:3593:12`, seguido por `Test.run` (`:1208:7`) e `Test.processPendingSubtests` (`:831:7`). Duração 11335,5323 ms.
3. `STAFF03-AUD-04 integração com timer real: substituição da chamada durante modal fecha diálogo e bloqueia callback obsoleto`: `AssertionError [ERR_ASSERTION]` em `assert.ok(app.hasText('No estado observado, 2 participantes (1 aguardando e 1 em chamada pendente) serão liberados.'))`; actual false, expected true, operator `==`. Stack: `TestContext.<anonymous>` em `roleRoutingIntegration.test.cjs:4867:12`, seguido por `Test.run` (`:1208:7`) e `Test.processPendingSubtests` (`:831:7`). As linhas referem-se aos arquivos da campanha R1, antes da R2.

A atualização documental após essa campanha não havia sido aplicada por contexto textual divergente. Este registro recompõe a documentação a partir dos logs existentes, sem executar novamente os testes.

## R2 — diagnóstico e correções das três regressões

As três falhas são de teste; a inspeção não demonstrou necessidade de mudar código funcional. Nesta rodada foram alterados somente `app/tests/staffEntryControlScreen.test.cjs`, `app/tests/roleRoutingIntegration.test.cjs`, este relatório e o patch cumulativo. Nenhum teste aprovado foi reescrito. Estrelas, backend, contratos, polling, autorização, coordenadores e regras operacionais permanecem com o conteúdo de entrada.

**R2-A:** a fixture inicial possui participante aguardando, fila habilitada e permissão de chamada. O POST já havia iniciado e as assertions de busy, zero GET adicional, gesto recusado e persistência intacta haviam sido alcançadas. A falha ocorreu no segundo `press`, depois da assertion disabled=true: `EntryActionButton` remove o onPress quando disabled, e o helper exige um handler. A R2 acrescenta a prova explícita de habilitação e handler antes do início legítimo do POST e exige ausência do handler durante busy. Não simula toque no botão bloqueado. A contagem de um POST, retorno do gesto após a conclusão e demais assertions continuam presentes.

**R2-B:** comparado ao teste original de `ded2ac5`, o botão manual antigo iniciava a leitura sem devolver a Promise; o gesto novo aguarda a leitura aceita. A adaptação passou a aguardar `pullRefresh()` antes de resolver os deferreds A e B. Isso deixa o GET B sem resposta até o timeout do transporte simulado, prejudicando a prova de 403 concorrente. A R2 captura a Promise da atualização dentro de `act`, sem aguardá-la naquele ponto, confirma dois GETs concorrentes, entrega explicitamente A=403 e B=500 e só então aguarda a atualização. O finally resolve eventuais deferreds e aguarda a Promise. Continuam exigidas a negativa oficial, ocultação nominal, invalidação das operações, bloqueio do painel, recuperação parcial sem concessão de acesso e recuperação com leituras válidas. O helper novo expõe somente o callback real do gesto para esse teste.

**R2-C:** a informação operacional não se perdeu. O card mostra waitingCount=1; `describeObservedDisableImpact` continua no modal usando waitingCount + pendingCall=2 e avisando sobre variação até a execução. A assertion antiga procurava o texto do modal antes de abri-lo. A R2 verifica o card com 1 aguardando, abre “Desativar fila externa”, exige modal visível, total observado 2 e aviso de variação/quantidade final oficial, cancela com 0 mutações e retoma o cenário original de substituição da chamada durante confirmação de entrada. A quantidade definitiva continua determinada exclusivamente pela resposta do servidor, como nas regressões existentes de desativação.

### Primeira revalidação preparada: somente os três nomes acima

Executar após autorização e confirmação de Luna Medium, na raiz. O script abaixo captura spec/TAP integralmente na mesma execução, seleciona somente os três nomes completos e valida a existência dos dois arquivos antes de iniciar. Os demais testes desses arquivos são excluídos pelo filtro de nome; não somar exclusões ou esta futura execução a campanhas anteriores. Conferir os totais no fim do TAP, o exit code e os três resultados nominais. Se aprovados, a campanha consolidada de 15 arquivos exige autorização posterior.

```powershell
$ErrorActionPreference = 'Stop'
$repo = (Get-Location).Path
$logs = Join-Path $env:TEMP ('arenago-ref02-r2-validation-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $logs | Out-Null
$source = @'
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const [repo,logs]=process.argv.slice(2),cwd=path.join(repo,'app');
const names=[
'REF02 R1 entrada recusa gesto capturado durante POST e preserva busy, intenção e escrita única',
'R3-01, R3-02, R3-03 e R3-04: revalidação parcial não trava botão Atualizar estações, negativa concorrente na entrada propaga ao painel, 404 tardio de fila abandonada é ignorado e experiência desconhecida recupera após falha de rede',
'STAFF03-AUD-04 integração com timer real: substituição da chamada durante modal fecha diálogo e bloqueia callback obsoleto'];
const files=['tests/staffEntryControlScreen.test.cjs','tests/roleRoutingIntegration.test.cjs'];
for(const file of files) if(!fs.existsSync(path.join(cwd,file)))throw Error('Arquivo ausente: '+file);
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const args=['--test','--test-name-pattern=^(?:'+names.map(escape).join('|')+')$',
'--test-reporter=spec','--test-reporter-destination='+path.join(logs,'frontend.spec.log'),
'--test-reporter=tap','--test-reporter-destination='+path.join(logs,'frontend.tap.log'),...files];
fs.writeFileSync(path.join(logs,'command.json'),JSON.stringify({cwd,args,names,files},null,2));
const fd=fs.openSync(path.join(logs,'runner.stdout-stderr.log'),'w');let r;
try{r=cp.spawnSync(process.execPath,args,{cwd,env:{...process.env,NODE_ENV:'test',DOTENV_CONFIG_PATH:path.join(logs,'intentionally-absent.env')},stdio:['ignore',fd,fd]});}finally{fs.closeSync(fd);}
const code=r.status??1;
fs.writeFileSync(path.join(logs,'frontend.exit'),String(code)+'\n');
fs.writeFileSync(path.join(logs,'runner.result.json'),JSON.stringify({status:r.status,code,signal:r.signal,error:r.error?.message??null},null,2));
console.log(JSON.stringify({code,logs}));process.exit(code);
'@
$runner = Join-Path $logs 'capture.cjs'
[IO.File]::WriteAllText($runner,$source,(New-Object Text.UTF8Encoding($false)))
node --check $runner
if ($LASTEXITCODE -ne 0) { throw 'Capturador inválido; campanha não iniciada' }
node $runner $repo $logs
$campaignExit = $LASTEXITCODE
Write-Output "Exit code: $campaignExit; logs completos: $logs"
```

Não houve testes, lint, typecheck, build, banco ou operações remotas/Git de escrita na R2. Nenhum skip foi acrescentado aos testes. O ENOMEM backend anterior e a decisão de preservar o dist atual permanecem registrados. R2 ainda sem validação executada; a aprovação e a publicação continuam pendentes. As conferências estáticas de whitespace, aplicação direta, reversibilidade, reconstrução, sintaxe, integridade do dist e escopo são registradas na entrega, com evidências em `%TEMP%\arenago-ref02-r2-static` e SHA final fora do patch para evitar autorreferência.

## Consolidação final das validações — R2

O responsável executou manualmente as validações complementares em PowerShell. Resultados abaixo são da execução informada pelo responsável; não foram repetidos pelo Codex.

| Campanha final | Testes | Pass | Fail | Skipped | Cancelled | Todo | Exit code | Duração |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Frontend consolidado R2 | 355 | 355 | 0 | 0 | 0 | 0 | 0 | 196427.2438 ms |
| Backend `evaluation-read.test.ts` + `evaluation-read-http.test.ts` | 46 | 46 | 0 | 0 | 0 | 0 | 0 | 5441.2066 ms |
| **Total das duas campanhas finais sem sobreposição** | **401** | **401** | **0** | **0** | **0** | **0** | — | — |

Logs frontend spec/TAP, comando, exit code e manifestos de `dist` conferidos localmente em `%TEMP%\arenago-ref02-r2-full`. O TAP confirma 355/355 e duração 196427.2438 ms; `runner.result.json` e `frontend.exit` registram 0. `dist-before.txt` e `dist-after.txt` têm tamanhos idênticos; o responsável confirmou que os hashes dos manifestos são idênticos.

Os testes backend foram executados manualmente pelo responsável, conforme evidência indicada: `%TEMP%\arenago-ref02-backend-cOdT3s`. Ambiente informado: `NODE_ENV=test`, dotenv inexistente, URLs sintéticas loopback, `TSX_TSCONFIG_PATH=tsconfig.test.json` e quatro TTLs de idempotência. Resultado informado: 46/46, exit code 0, duração 5441.2066 ms. Assim, o bloqueio ENOMEM das campanhas anteriores foi superado fora do Codex; os resultados anteriores continuam preservados como histórico.

O build oficial foi executado manualmente com `npm.cmd run build`, exit code 0; log informado: `C:\Users\JAVIDA~1\AppData\Local\Temp\arenago-ref02-build-e524aa2c9d894f50aed5fd17924416ed.log`. O responsável autorizou a regeneração de `backend/dist` nesta consolidação. Essa é uma etapa posterior e distinta do incidente da primeira campanha, em que o comando padrão foi chamado por engano. O aviso de atualização do npm não alterou o resultado.

Typechecks de produção/testes e ESLint backend foram aprovados anteriormente, todos exit code 0; como o backend não mudou em R1/R2, não foram repetidos. Nenhuma migration nova é necessária. Não houve acesso à Neon/Render, aplicação de migrations, staging, commit ou push.

## Migration, publicação e riscos

A nota está disponível no schema atual. Não há migration nova. O backend publicado no Render em 07/12/2026 inclui o commit `30990db`; a transição admite ausência de estrelas enquanto uma API anterior sem a nota estiver em execução.

O indicador nativo e o contraste visual ainda dependem de homologação no Expo. As provas unitárias do SQL usam executor simulado e não representam uma campanha física. A implementação e as validações automatizadas estão concluídas; a homologação visual e eventual autorização para versionamento permanecem pendentes.

Esta etapa não realizou acesso a banco, Neon ou Render, migrations, staging, commit ou push.

## R3 — homologação visual e apresentação da avaliação

Em 07/12/2026, o responsável homologou visualmente no Expo as alterações R2 e confirmou o deploy bem-sucedido no Render do commit `30990db` (`30990db7036e35e61c9ffb6722fef68111f21050`). A única solicitação visual foi remover a tag verde “Avaliada” dos cards de “Minhas participações” quando as cinco estrelas já representam a nota disponível.

No histórico, o card omite “Avaliada” somente quando `evaluationSituation` é `evaluated` e a nota é válida e disponível. As cinco estrelas mantêm o componente e tokens existentes, nota real, cores, tamanho e alinhamento inicial à esquerda. Quando a nota não está disponível, “Avaliada” continua como fallback.

A homologação solicitou também ajustar o card “Evento recente” da Home. Com avaliação confirmada e nota válida, o card remove “Encerrada” e apresenta somente as estrelas abaixo da data. Para avaliações pendentes, exibe “Avaliação pendente”; prazo expirado mantém “Prazo de avaliação encerrado”; outros estados preservam o status existente. Respostas compatíveis com o histórico antigo sem nota válida não exibem estrelas e mantêm “Encerrada”. A identificação acessível acompanha o estado e a nota quando disponíveis. Navegação, demais informações e identidade visual foram mantidas.

A regressão dirigida em `app/tests/refinamento02Rating.test.cjs` cobre os dois cards: ausência de “Avaliada”/“Encerrada” para notas 1–5, estrelas abaixo da data alinhadas à esquerda, navegação, fallback de respostas sem nota, avaliação pendente, prazo expirado e estado cancelado. Após confirmação manual de Luna Medium, foi executado uma vez o arquivo completo, `node --test --test-reporter=spec tests/refinamento02Rating.test.cjs`, no diretório `app`, com `NODE_ENV=test` e `DOTENV_CONFIG_PATH` apontando para arquivo inexistente no ambiente temporário. Resultado consolidado após a inclusão da Home: 4/4 aprovados, 0 falhas, 0 cancelados, 0 skipped, 0 todo, exit code 0, duração 3286.9067 ms. Log integral e exit code: `%TEMP%\arenago-ref02-r3-tests-5487c5a3c40f4f8ebeeabefbd26943f8\spec.log` e `exit-code.txt`. O primeiro resultado 3/3, executado antes da extensão da R3 à Home, permanece como histórico e não é somado ao resultado consolidado. Nenhuma campanha maior foi repetida.

O cumulativo foi atualizado em relação à base `ded2ac5`, preservando os 27 caminhos de conteúdo; `.gitattributes` permanece fora dele. Aplicação direta, reconstrução dos 27 arquivos, reversibilidade e whitespace dos arquivos de conteúdo foram conferidos estaticamente. O SHA-256 atualizado será informado na entrega. Commit/push da correção R3 aguardam autorização posterior.
