# REFINAMENTO-02 — Staff e avaliações do Participante

> **Estado consolidado em 10/12/2026:** nove ajustes e correções R1–R5.4 concluídos; remontagem Android investigada e corrigida, homologação Android/iOS aprovada e publicação R4/R5 conferida pelo responsável. A consolidação documental está no histórico da develop (68b9941); a antiga solicitação de conferência posterior é um registro histórico. Preservam-se 359/359 R4, 89/89 R5.2, 25/25 R5.4, 46/46 backend e prova 0/2 → 2/2 separadamente, sem soma de campanhas sobrepostas. Não exige migration ou novo deploy desse frontend. [Estado atual e limites](../qa/QA_ARENAGO.md).

## Estado e base

Implementação preparada sobre a base `ded2ac5e947cc01be970db26864eeaf98f7001db`. Os nove ajustes originais e as correções R1–R5.4 estão concluídos. A investigação confirmou e corrigiu a remontagem contínua do painel Staff no Android. O responsável aprovou a homologação visual definitiva em Expo Go para Android e iOS. A publicação R4/R5 foi confirmada independentemente no GitHub: `develop`, commit `409f802a4bdf8681275fb83d8e8db63b67a01eea`, pai `6b2ec5d05fd529832da4332fcf73d7334ac38b65`, mensagem `fix(frontend): estabiliza atualização do staff e simplifica interfaces`, nove arquivos, 931 inserções e 276 remoções. O backend foi publicado anteriormente no Render pelo commit `30990db`; a R4/R5 não exige migration ou novo deploy manual. O relatório abaixo preserva a cronologia completa das campanhas, falhas, investigações e limitações já resolvidas. `.gitattributes` permanece fora do escopo.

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

## R4-B — ciclo de remontagem do painel Staff no Android

Base desta correção: `develop` / `6b2ec5d05fd529832da4332fcf73d7334ac38b65`, que publicou a R3. Na homologação Android, o painel ficava vazio, com cabeçalho preservado e `Maximum update depth exceeded` repetido. A R4-A identificou estaticamente que o React Native 0.88.1 envolve o ScrollView em RefreshControl no Android quando a prop passa a existir. O registro do descendente alterava `available`, acrescentando o controle; a remontagem removia o registro e o controle, reiniciando o painel e seu store sem contexto.

A R4-A.1 usou componentes reais com hierarquia simulada e não confirmou o loop: 3 renderizações, 2 montagens, 2 desmontagens incluindo encerramento, 1 registro, 1 cleanup, exit code 0. Sua limitação foi fornecer `onRefresh` e `refreshScope` ao contêiner, diferente do painel real. Esse registro externo podia estabilizar a disponibilidade. A R4-A.2 instrumentou temporariamente a execução real no Android, com IDs anônimos e limite de 500 eventos; a reprodução e captura foram realizadas pelo responsável.

O Codex conferiu diretamente `%TEMP%\arenago-r4a2-448393edfab3441896bb0323eb831489\android-filtrado.log`: 11 montagens, 10 desmontagens, 11 stores, 33 inícios de consultas, 54 publicações e 17 renderizações do painel, com limite diagnóstico atingido. O contêiner 13 permaneceu com o mesmo ID e alternou `available` e `refreshControl` entre true e false (por exemplo, eventos 200, 247, 285, 332, 370, 417 e 455). A conferência local encontrou 40 mensagens de profundidade excedida após `LIMIT_REACHED`; o responsável informou 43. A divergência de contagem no arquivo filtrado fica registrada, sem atribuir à conferência local o total informado. A sequência de registro/cleanup e remontagens confirma o mecanismo independentemente dessa diferença.

O `restore.cjs` externo foi executado com sucesso, validando hashes de todos os arquivos instrumentados e backups antes de restaurar os bytes originais. Antes da implementação: branch develop, HEAD 6b2ec5d, staging vazio, nenhuma alteração rastreada, auxiliar `StaffR4Diagnostics.js` removido e somente `.gitattributes` não rastreado. Logs, manifesto e backups foram preservados fora do repositório.

A correção mantém RefreshControl estruturalmente presente desde o primeiro render e usa `enabled={available}` no Android. Em ambas as plataformas, o callback preserva as guardas existentes de registro, operação em curso e `canRun`. O iOS ignora `enabled`, mas o callback recusa o gesto sem escopo válido. `refreshing` continua controlado pelo contêiner. Registro/cleanup e tokens que impedem respostas antigas de encerrar o indicador atual permanecem. Stores, polling de 5s/60s, backend e ajustes visuais R3 não foram modificados.

A lacuna anterior era representar ScrollView como host string, sem sua reconciliação estrutural. A suíte `refinamento02StaffRefresh.test.cjs` agora prepara dois casos com as ramificações Android/iOS da implementação instalada, registro exclusivamente pelo descendente e contexto inicial null instalado em efeito. A fixture de store permite contar preservação de identidade, estado local, montagem/desmontagem e três leituras iniciais simuladas. Verifica ausência física de remoção do controle, alternância de seção/foco, troca de identidade, busy de operação crítica, gesto duplicado, resposta tardia, erro e recuperação. O limite de 80 renders impede execução infinita na versão anterior. A versão anterior também viola a assertion de controle presente desde o primeiro render. A expectativa antiga de `undefined` foi substituída por controle presente, enabled=false, indicador encerrado, recusa efetiva do callback e ausência de leitura adicional.

As regressões estão **preparadas, não executadas**. Não foi feito ensaio contra a versão anterior nesta etapa. A contagem de stores/leituras dessa regressão usa fixture local, sem rede; a comprovação com o store real veio da coleta Android. Permanecem necessárias a validação R4-C e a homologação Android/iOS, especialmente a recusa do gesto no iOS sem registro e a estabilidade ao alternar seções/foco. Não foram acrescentados timers, chamadas HTTP ou operações no backend.

### Validação R4-C preparada

Após autorização e seleção manual confirmada de Luna Medium, inspecionar os scripts e executar na pasta `app`, com NODE_ENV=test e dotenv inexistente. Capturar spec/TAP na mesma execução. Não somar essa campanha às anteriores:

```powershell
$logs = Join-Path $env:TEMP ('arenago-ref02-r4c-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $logs | Out-Null
$env:NODE_ENV = 'test'
$env:DOTENV_CONFIG_PATH = Join-Path $logs 'intentionally-absent.env'
$env:NODE_PATH = Join-Path (Get-Location).Path 'node_modules'
node --test --test-reporter=spec --test-reporter-destination="$logs/frontend.spec.log" --test-reporter=tap --test-reporter-destination="$logs/frontend.tap.log" tests/refinamento02StaffRefresh.test.cjs tests/staffRealNavigation.test.cjs tests/staffEntryControlScreen.test.cjs tests/staffStationOperational.test.cjs *> "$logs/runner.log"
$campaignExit = $LASTEXITCODE
[IO.File]::WriteAllText((Join-Path $logs 'exit-code.txt'), [string]$campaignExit)
Write-Output "Exit code: $campaignExit; evidências: $logs"
```

Usar uma sessão PowerShell dedicada para essas variáveis. São somente quatro arquivos relacionados ao contêiner/registro compartilhado, sem repetir os 355 testes. A suíte de refresh deve executar seis casos (quatro anteriores e dois estruturais); qualquer skip por dependência ausente é bloqueio, não aprovação. Se necessário, a integração de roteamento pode ser validada separadamente com filtro dos cenários Staff afetados, após autorização específica. A homologação manual deve confirmar painel estável, pull-to-refresh, transição painel/entrada/estação e background/foreground em Android e iOS, sem repetição de leituras iniciais por remontagem.

O cumulativo continua sobre ded2ac5 e exclui arquivos temporários/logs. Sintaxe, whitespace, aplicação direta, reconstrução e reversibilidade foram objeto somente de inspeção estática nesta etapa. SHA-256 na entrega para evitar autorreferência. Não houve testes, staging, commit, push, migration, acesso administrativo remoto ou deploy na R4-B.

## R4-C.1 — validação automatizada e adequação da regressão

O preflight confirmou `develop`, HEAD `6b2ec5d05fd529832da4332fcf73d7334ac38b65`, staging vazio, quatro arquivos rastreados alterados, `StaffR4Diagnostics.js` ausente, `.gitattributes` não rastreado e fora do escopo, e 591 arquivos em `backend/dist`. O SHA de entrada do cumulativo era `30E802A36D1D8063D37E1842B6137B801E42829A1C8D03E05039097EB08AA81A`.

A execução inicial R4-C, documentada anteriormente, terminou com 68/69: as seis regressões de estabilidade estrutural passaram, mas um caso de `staffEntryControlScreen.test.cjs` ainda exigia ausência física do RefreshControl. Na R4-C.1 foi ajustado exclusivamente esse caso: as verificações agora mantêm o controle montado, exigem `enabled=false` em negativa de acesso, sessão inválida, contexto inválido, blur e background, chamam o callback capturado e conferem recusa, indicador desligado e ausência de nova leitura. Restauração legítima de acesso, identidade e foco exige controle habilitado e leituras recuperadas. A busca estática nas suítes relacionadas encontrou essas expectativas antigas somente nesse caso; foram todas substituídas por verificações de bloqueio efetivo.

O caso corrigido isoladamente passou: 1/1, exit code 0, sem skips/cancelamentos/todo, duração TAP 1039,6212 ms. Evidência: `%TEMP%\arenago-ref02-r4c1-case-c5224a702b954c03b6b651fc5378c15d`.

A campanha dirigida dos quatro arquivos (`refinamento02StaffRefresh`, `staffRealNavigation`, `staffEntryControlScreen` e `staffStationOperational`) passou 69/69, 0 falhas, 0 skipped, 0 cancelados, 0 todo, exit code 0, duração 17244,9659 ms. Evidências spec/TAP, runner e exit code: `%TEMP%\arenago-ref02-r4c1-directed-fd840ba436cc4c9fa2a1252e9201f06c`.

A prova antes/depois foi executada a partir de cópias temporárias do teste e dos harnesses, sem substituir o working tree. O código original foi lido do commit-base `6b2ec5d`. Com a versão original, os dois casos estruturais (Android/iOS) falharam pelo limite de segurança explícito de 80 renders (`R4 safety cap: repeated descendant renders`), com 0/2, exit code 1 e duração 554,4 ms. Com o arquivo corrigido do working tree, os mesmos casos passaram 2/2, exit code 0, duração 547,3926 ms. Evidências completas: `%TEMP%\arenago-ref02-r4c1-before-after-973001b906284b18a21ecb30cd3505e1`. A comparação confirma detecção da instabilidade anterior e aprovação da hierarquia estável corrigida; não constitui homologação em dispositivos.

Para evitar duplicar os quatro arquivos já executados na campanha dirigida, a campanha ampliada cobriu os onze arquivos restantes da seleção consolidada anterior, incluindo `refinamento02Rating.test.cjs`: Home/avaliação, histórico e ações do participante, descoberta e polling Staff, dashboard, controle de entrada, roteamento e telas de demonstração. Resultado: 290 testes, 289 aprovados, 1 falha, 0 skipped, 0 cancelados, 0 todo, exit code 1, duração TAP 124392,8193 ms. Evidências spec/TAP, runner e exit code: `%TEMP%\arenago-ref02-r4c1-expanded-a7a638b1eb9549daa3a47eccbf4cb541`.

A única falha da campanha ampliada está em `participante01Home.test.cjs:446` (asserção na linha 457): a fixture `historyItem()` define `evaluation.pending: true`, mas a expectativa exige `ENCERRADA`; a implementação apresenta `AVALIAÇÃO PENDENTE`, estado também verificado positivamente pela regressão R3 de `refinamento02Rating.test.cjs`, aprovada nesta campanha. A evidência aponta para expectativa preexistente incompatível com a fixture/estado R3, não para regressão da R4-B. Esse teste não foi alterado nesta rodada, limitada à expectativa física do RefreshControl; a pendência requer decisão separada sobre a asserção da Home.

As duas campanhas consolidadas cobriram 15 arquivos distintos, sem sobreposição entre a fase dirigida (69 casos) e os onze arquivos ampliados (290 casos): 358 aprovados e 1 falha. O caso isolado e a prova antes/depois são resultados adicionais sobrepostos e não entram nessa contagem. A regressão R3 de avaliação passou. Não foram executados testes de backend, builds, lint ou typechecks, nem acessados bancos, Neon ou Render. A contagem de `backend/dist` permaneceu em 591 arquivos. Nenhuma homologação manual Android/iOS é declarada; ela continua pendente.

A evidência cumulativa foi regenerada sobre `ded2ac5`, incluindo a correção da regressão e este registro, sem `.gitattributes`, logs temporários ou artefatos de `backend/dist`. A verificação estática final confirma aplicação, reconstrução, reversibilidade e whitespace dos arquivos de conteúdo; o SHA-256 atualizado é informado na entrega. Não houve staging, commit, push, migration ou deploy.

## R4-C.2 — consolidação da regressão da Home

Foi corrigido exclusivamente o teste antigo em `participante01Home.test.cjs` iniciado na linha 446: a expectativa de status e sua posição após a data agora usam `AVALIAÇÃO PENDENTE`, e o rótulo acessível esperado é `Arena Games Festival, 08/11/2026, Avaliação pendente`. A fixture com `evaluation.pending: true` e todas as demais asserções permaneceram intactas; `HomeScreen.js` e o código funcional não foram alterados.

O caso corrigido passou isoladamente: 1/1, exit code 0, sem skips/cancelamentos/todo, duração TAP 1094,7709 ms. O arquivo completo passou 24/24, 0 falhas, 0 skipped, 0 cancelados, 0 todo, exit code 0, duração TAP 6244,9249 ms. Evidências spec/TAP, runner e exit code: `%TEMP%\arenago-ref02-r4c2-case-9c24179f0f804364b7cea5753fa9c114` e `%TEMP%\arenago-ref02-r4c2-home-a4398199e9a84ba195a53c526d05d9d9`.

A consolidação substitui os resultados anteriores dos 24 casos desse arquivo: a campanha ampliada histórica permanece registrada como 289/290 e sua falha de fixture/expectativa foi resolvida pelo arquivo completo aprovado. Somando a campanha dirigida R4-C.1 (69/69), os outros dez arquivos ampliados aprovados e o arquivo Home revalidado (24/24), o resultado consolidado final dos 15 arquivos distintos é 359/359, sem falhas, skips, cancelamentos ou todo. Os outros 14 arquivos não foram repetidos nesta etapa. O teste isolado da Home não é contado separadamente.

A prova temporária antes/depois permanece: código original de `6b2ec5d`, 0/2 e exit code 1 pelo limite de segurança de 80 renders; versão corrigida, 2/2 e exit code 0. Nenhum arquivo de produção foi alterado nesta correção. Não houve testes de backend, build, lint ou typecheck, acesso a banco, Neon ou Render, nem operações de Git. `backend/dist` permaneceu com 591 arquivos e `.gitattributes` permaneceu fora do patch. Homologação manual Android/iOS continua pendente.

O patch cumulativo foi atualizado para incluir a correção das três expectativas da Home e este registro; aplicação direta, reconstrução, reversibilidade e whitespace do conteúdo foram conferidos. SHA-256 atualizado informado na entrega. Branch/HEAD permanecem `develop` / `6b2ec5d05fd529832da4332fcf73d7334ac38b65`; staging permanece vazio.

## R5 — ajuste Staff e análise da Home

No resumo operacional do controle de entrada foi removida a segunda métrica; a contagem de aguardando ocupa a linha, preservando orientação, estado da fila e controles. A regressão dirigida foi preparada em `staffEntryControlScreen.test.cjs`, sem execução nesta etapa. As validações anteriores R4-C.1/R4-C.2, incluindo 359/359, permanecem como histórico anterior a este ajuste.

A remoção do bloco de avaliação pendente da Home está pendente de decisão: além do atalho, o componente mostra falha de confirmação e fornece `retryPending` para uma nova consulta. O histórico oferece paginação, acesso às avaliações elegíveis e tentativa própria para falhas do histórico, mas não reproduz diretamente a mensagem e a nova tentativa da consulta de pendências na Home. A remoção simples eliminaria esse mecanismo de recuperação visível. Não foram alterados a Home ou seus fluxos enquanto essa lacuna é apresentada ao responsável.

Validação dirigida sugerida, após seleção manual confirmada de Luna Medium: em `app`, com `NODE_ENV=test` e dotenv inexistente, `node --test --test-name-pattern="REF02 R5 resumo" tests/staffEntryControlScreen.test.cjs`; em seguida executar o arquivo completo. Nenhum teste foi executado na R5; homologação Android/iOS da R4 permanece pendente.

## R5.1 — recuperação de pendências na Home

Após decisão do responsável, o bloco permanente de avaliação pendente foi retirado. O evento recente mantém tag, nota, prazo e navegação; o histórico continua acessível por Ver todos, com paginação e ações de avaliação das participações elegíveis. Para falha na consulta de pendências, a Home apresenta abaixo do resumo a mensagem compacta solicitada e Tentar novamente, usando `retryPending`; durante a nova tentativa mostra verificação discreta e retira a mensagem após recuperação. A consulta e suas guardas de identidade, elegibilidade e autorização permanecem inalteradas.

As regressões preparadas cobrem acesso ao histórico com pendência anterior ou múltipla, ausência do bloco permanente, falha, callback de nova tentativa e transição de verificação para recuperação. A suíte de avaliação existente cobre tag, estrelas, prazo e compatibilidade; as suítes de histórico cobrem paginação e abertura da avaliação. A regressão Staff preparada cobre métrica única e orientação. Nenhum teste foi executado nesta etapa; os 359/359 anteriores antecedem R5/R5.1 e não validam essas mudanças.

Validação conjunta proposta após confirmação manual de Luna Medium, em `app` com `NODE_ENV=test` e dotenv inexistente: `node --test --test-reporter=spec tests/staffEntryControlScreen.test.cjs tests/participante01Home.test.cjs tests/refinamento02Rating.test.cjs tests/participationActionScreens.test.cjs tests/participationHistoryService.integration.test.cjs tests/homeReturnEvaluation.test.cjs`. Preservar logs, exit code e contagens; a homologação real Android/iOS continua pendente.

## R5.2 e R5.3 — validação anterior e remoção do resumo

A campanha R5.2 dos seis arquivos propostos executou 89 testes: 89 aprovados, zero falhas, skips, cancelamentos ou todo, exit code 0, duração TAP 9618,9706 ms. Logs spec/TAP, runner e exit code: `%TEMP%\arenago-ref02-r52-234d3ee41b90443e9781e59b53220843`. Esse resultado antecede a R5.3 e não valida a remoção posterior. O histórico R4 de 359/359 também permanece anterior a estas alterações; não foram somadas campanhas sobrepostas.

Na R5.3 o componente Resumo operacional, sua chamada e estilos exclusivos foram removidos; a chamada externa atual segue o cabeçalho e a fila externa conserva sua contagem. As expectativas da regressão Staff foram adequadas para a ausência do resumo, preservando as verificações de permissões, polling e controles. A mensagem que pertencia ao resumo também deixa de ser esperada; as mensagens e bloqueios das ações de chamada continuam verificados. Nenhuma campanha foi executada na R5.3. Após seleção manual de Luna Medium, validar em `app` com ambiente sintético: `node --test --test-reporter=spec tests/staffEntryControlScreen.test.cjs`. Homologação Android/iOS permanece pendente.

## R5.4 — validação dirigida da remoção

O preflight confirmou `develop`, HEAD `6b2ec5d05fd529832da4332fcf73d7334ac38b65`, nove arquivos rastreados modificados, staging vazio, `StaffR4Diagnostics.js` ausente, `.gitattributes` preservado e `backend/dist` com 591 arquivos. O SHA de entrada era `E5113FF39682DD9EB0DC84894AB92D01977B1641CA609EC9D4FCF991E746B0AE`. `StaffLiveScreen.js` foi comparado ao conteúdo R4 já aprovado no cumulativo R5.1 e permanece idêntico.

A suíte integral `staffEntryControlScreen.test.cjs` passou 25/25, sem falhas, skipped, cancelados ou todo; exit code 0; duração TAP 7238,763 ms. Spec, TAP, runner e exit code: `%TEMP%\\arenago-ref02-r54-da954f68791a4113887ee3d627674609`. Os casos aprovados cobrem ausência do resumo, contagem na fila, chamada externa, controles, permissões, polling e pull-to-refresh.

Os resultados históricos permanecem separados: R4 consolidado 359/359; R5.2, seis arquivos e 89/89, ambos anteriores às mudanças posteriores. A execução R5.4 substitui somente a validação Staff pertinente, sem somar campanhas sobrepostas. Nenhuma homologação manual Android/iOS é declarada; aguarda-se validação visual definitiva.

O relatório e o cumulativo foram atualizados com a evidência R5.4. Não houve testes backend, build, acesso a banco, Neon ou Render, staging, commit ou deploy.

## Encerramento documental definitivo

### Resultado consolidado das validações

| Escopo e arquivos | Resultado mais recente aplicável | Observação |
| --- | --- | --- |
| Frontend R4, 15 arquivos da campanha consolidada | 359/359 aprovados | Campanha aprovada após substituir a expectativa antiga da Home pelo estado R3; resultado preservado como total de campanha. |
| Frontend R5.2, seis arquivos autorizados | 89/89 aprovados | Evidência anterior à remoção R5.3; preservada separadamente como histórico. |
| `app/tests/staffEntryControlScreen.test.cjs` | 25/25 aprovados | R5.4 é a execução mais recente dessa suíte e substitui seu resultado anterior para o estado final. |
| Backend `evaluation-read.test.ts` e `evaluation-read-http.test.ts` | 46/46 aprovados | Execução manual pelo responsável em ambiente sintético; sem resultados individuais por arquivo disponíveis no registro. |
| Regressão estrutural R4 Android/iOS | Original 0/2; corrigida 2/2 | A versão original atingiu o limite protetivo de 80 renders; a corrigida passou nas duas plataformas simuladas. |
| Typecheck backend produção/testes, lint backend e build oficial Nest | Aprovados, exit code 0 | Validações anteriores documentadas; não repetidas em R4/R5. |

Os relatórios TAP/spec disponíveis para as campanhas combinadas não preservam uma discriminação completa e confiável das contagens por arquivo. Por isso, os totais são apresentados por campanha, sem inferir quantidades individuais nem somar campanhas que se sobrepõem. R4 (359/359), R5.2 (89/89) e R5.4 (25/25) são resultados históricos/consolidados distintos; não existe um total único deduplicado demonstrável a partir das evidências locais. O resultado atual mais recente para a suíte Staff é 25/25. Nenhum teste foi executado para este encerramento documental.

### Publicação e pendências

A conferência independente do responsável no GitHub confirmou que o commit `409f802a4bdf8681275fb83d8e8db63b67a01eea` está publicado em `origin/develop`, com pai, mensagem, data e nove arquivos correspondentes. A homologação final Android/iOS está aprovada. Não há migration nova, alteração de backend nesta publicação ou deploy manual pendente; o backend pertinente já está no Render pelo commit `30990db`. A única pendência é a conferência documental independente final solicitada pelo responsável. As limitações e bloqueios registrados nas campanhas anteriores foram resolvidos ou permanecem identificados como históricos; não há pendência funcional aberta nesta task.

## Consolidação R4/R5 e homologação final

O responsável confirmou a aprovação visual definitiva no Expo em Android e iOS após R4/R5. A validação automatizada mais recente da suíte `staffEntryControlScreen.test.cjs` é R5.4: 25/25, exit code 0. A campanha R5.2 de seis arquivos permanece registrada como 89/89 anterior à R5.3. O consolidado R4 permanece 359/359 em 15 arquivos. Esses totais pertencem a campanhas distintas e sobrepostas; não são somados. Na execução R5.4, a suíte Staff substitui seus resultados anteriores. Também permanecem documentados backend unitário 46/46, typechecks, lint, build Nest e a prova de regressão R4 (versão original 0/2 pelo limite de renders; corrigida 2/2). A causa Android foi confirmada pela instrumentação real: remontagem do painel associada à alternância do RefreshControl, com 11 montagens, 10 desmontagens, 11 stores e 33 leituras iniciadas na janela observada.

## Publicação R4/R5

Preparação de publicação autorizada com a mensagem `fix(frontend): estabiliza atualização do staff e simplifica interfaces`. O remoto precisa ser consultado no momento da publicação; o tracking local reporta `origin/develop` igual à base `6b2ec5d`, mas a consulta remota falhou por indisponibilidade de conexão HTTPS. Nenhuma conclusão sobre sincronização atual do servidor ou push é registrada até a confirmação remota. O patch cumulativo e os nove arquivos de conteúdo permanecem preparados; `.gitattributes` está excluído.
