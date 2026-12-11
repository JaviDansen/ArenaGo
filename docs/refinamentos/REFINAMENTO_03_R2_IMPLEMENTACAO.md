# REFINAMENTO-03-R2 — Home administrativa

> **Encerramento atualizado — 10/12/2026:** 21 ajustes R2 implementados e homologação visual final expressamente aprovada pelo responsável. O aceite supera as menções anteriores a pendência visual, inclusive R2.20 com fonte ampliada, sem convertê-lo em medição automatizada nativa. Commit final publicado de referência 18bb819751aa473aa37bffea4542cdfc57a14410 (confirmado no Git local); backend e6fea4662b5f9edc43b300ee83b16fb090c45e61 informado no Render ArenaGO-Develop, deploy dep-dcdgvufb9u1s73beaa4g live às 17:48:52 de 10/12/2026, Brasília. Último commit contém somente frontend/testes frontend/documentação. Não requer migration ou novo deploy backend. Não houve nova comprovação independente de teste remoto autenticado pós-publicação.

Base: develop, 71251b9ff1b82551c690ff27b45fbb7fdcfc5d54.

A Home apresenta o acesso principal aos eventos, ações rápidas para criação e catálogo, acesso a usuários e permissões e aviso administrativo. A opção `compactLogout` é aplicada somente à Home no cabeçalho compartilhado, preservando o rótulo acessível e a verificação de identidade anterior ao logout. As rotas e a navegação inferior continuam existentes.

Foram preparadas regressões para texto, navegação, saída e acesso administrativo nas suítes `adminRealEvents.test.cjs`, `adminNavigation.test.cjs` e `roleRoutingIntegration.test.cjs`. A pedido do responsável, a execução foi deixada para uma etapa posterior com seleção manual de GPT-6 Luna Medium. Nenhum teste foi executado nesta rodada. A homologação visual no Expo permanece pendente.

Comandos sugeridos a partir de `app`, em ambiente sintético e sem serviços externos:

```powershell
$env:NODE_ENV = 'test'
$env:TZ = 'UTC'
$env:EXPO_PUBLIC_API_BASE_URL = 'http://127.0.0.1:1/api/v1'
node --test --test-concurrency=1 --test-reporter=spec tests/adminNavigation.test.cjs tests/adminRealEvents.test.cjs tests/roleRoutingIntegration.test.cjs
$LASTEXITCODE
```
## R2.01–R2.05 — Compactação e ajustes do Histórico

A Home foi compactada, mantendo o acesso aos eventos e os dois atalhos. O botão de saída é compartilhado pelas três telas principais, com 44 por 44 pontos, rótulo acessível e a mesma proteção de sessão. O aviso redundante foi removido do Histórico. O resumo usa a descrição do tempo médio com a população dinâmica e singular ou plural, sem alterar o cálculo. Os seis cartões compartilham a maior altura medida, recalculada quando a largura, escala de fonte ou evento muda.

O responsável confirmou seleção manual de Luna Medium. Campanha frontend dirigida com `NODE_ENV=test`, `TZ=UTC` e URL sintética em loopback, concorrência 1: `adminHistory.test.cjs`, `adminNavigation.test.cjs`, `adminRealEvents.test.cjs` e `roleRoutingIntegration.test.cjs`. Resultado: 163/163 aprovados, 0 falhas, skips, cancelamentos ou TODO, exit code 0, duração do processo 114390,97 ms e TAP 114233,47 ms. Evidências: `%TEMP%\arenago-r2-visual-8f0a798e64c74d90b630f80095f50513`.

Após acrescentar a assertion de sincronização das seis alturas, foi executado apenas o caso `ADMIN-10 resumo usa somente o evento real` em `adminHistory.test.cjs`: 1/1, exit code 0, TAP 654,06 ms. Evidências: `%TEMP%\arenago-r2-grid-489bcb033a27411eac3c82d70d52b34e`. Houve uma tentativa anterior desse mesmo filtro que passou sem a nova assertion porque o caminho da edição estava incorreto, em `%TEMP%\arenago-r2-grid-8888c6d5d7824f1499839d43686528ec`. Os resultados sobrepostos não são somados.

A medição do espaço vertical e a conferência com tela estreita e fonte ampliada permanecem para a homologação visual no Expo.
## R2.06–R2.08 — Catálogo de experiências

A listagem apresenta busca e criação na mesma linha, filtros equivalentes e cartões compactos com contagens. O detalhe separa a identificação, situação, indicadores, estações, descrição e datas. Criação e edição usam a mesma grade de 12 ícones e campos de estações com remoção acessível. A leitura, paginação, atualização por gesto, validações, confirmações e recuperação de operações preservam os mecanismos existentes.

Com seleção manual de Luna Medium já confirmada, foram executadas `adminExperienceCatalog.test.cjs` e `adminEventTemplatePicker.test.cjs` em ambiente sintético, concorrência 1. Resultado: 18/18 aprovados, 0 falhas, skips, cancelamentos ou TODO, exit code 0. Duração do processo: 3919,1 ms; duração TAP: 3784,9 ms. Evidências: `%TEMP%\arenago-r206-catalog-363c17ea4739404998c3ad6594decdf8`, com logs spec, TAP, stderr e exit code.

A validação visual no Expo, inclusive em tela estreita e com fonte ampliada, permanece pendente.
## R2.09–R2.10 — Catálogo e identidade cromática

Os cartões do catálogo mostram nome, eventos vinculados e estações padrão em linhas separadas. O Admin usa os tokens existentes `staffColors.brand` (`#ae3466`), `staffColors.accent` (`#8e4585`) e `staffColors.onBrand` (`#fff`) para cores de destaque. A camada visual específica do Admin mantém o módulo e o tema compartilhados usados pelo Staff, preservando sua identidade. Cores semânticas e fundos escuros permanecem disponíveis.

A campanha dirigida inicial de dez arquivos retornou 163/164, exit code 1, devido à nova assertion do catálogo usar `findAll`, método inexistente no harness. Após adequá-la ao helper de árvore existente, a suíte de catálogo passou 15/15, exit code 0. Evidências: `%TEMP%\arenago-r209-r210-6391081a187a420aa1f6c267da5efae1` e `%TEMP%\arenago-r209-catalog-recheck-26b79f011ebd47509dddfd9664f48bef`.

Após o ajuste adicional das bordas, as seis suítes diretamente relacionadas passaram 116/116, exit code 0, sem skips, cancelamentos ou TODO. Duração do processo 16749,8 ms e TAP 16617,9 ms. Evidências: `%TEMP%\arenago-r210-final-2ecec0c7a37845d0bdf555e50a35c986`. O teste dirigido dos tokens também passou, 1/1, em `%TEMP%\arenago-r210-colors-92fe7df8f0404e70962fc6e7738b85b5`. Na tentativa anterior, a edição desse teste não ocorreu por erro de caminho e a suíte do catálogo existente passou 15/15, em `%TEMP%\arenago-r210-colors-d1534b91b7c94a559723ec52eb521a1a`. Campanhas sobrepostas não são somadas.

A conferência de contraste, proporções e disposição em tela estreita ou com fonte ampliada permanece para a homologação Expo.
## R2.10 — Correção da referência cromática

A referência correta da tela Eventos Staff foi identificada em `StaffEventsNavigator.js` e `StaffLiveScreen.js`: ambos usam `liveColors` de `AdminLiveUI.js`. A tentativa anterior usou `staffTheme.js`, de outra apresentação Staff, e foi substituída. O Admin agora reutiliza o próprio objeto `liveColors` e os componentes visuais atuais de Eventos Staff. Os valores efetivos incluem destaque `#b960f5`, borda `#c476ed`, ação primária `#7c3aed`, superfície `#151020`, fundo `#090412`, preenchimento de ícone `#38204f` e texto sobre ação `#ffffff`. Estados semânticos mantêm seus valores.

A campanha dirigida após a correção executou dez suítes Admin em ambiente sintético e concorrência 1: 165/165 aprovados, sem falhas, skips, cancelamentos ou TODO, exit code 0. Duração do processo 30190,3 ms e TAP 30055,7 ms. Evidências: `%TEMP%\arenago-r210-fix-27123e7d58ae4e1fbc418c1835348407`. A regression de equivalência compara os valores da camada Admin diretamente ao objeto consumido por Eventos Staff. O resultado anterior sobre a paleta vinho permanece no histórico e foi substituído nesta correção. Nenhuma tela Staff ou Participante foi modificada.
## Padroniza??o das a??es e op??es selecionadas

As a??es principais e op??es selecionadas usam o token accent (#b960f5) do bot?o Acessar eventos. Os estados desabilitados do componente compartilhado mant?m o preenchimento anterior. Inspe??o est?tica preservou os demais elementos visuais. Valida??o dirigida frontend: 61/61 aprovados, exit code 0, sem skips ou cancelamentos (cat?logo, navega??o, eventos e hist?rico).

## R2.11 e R2.12 ? andamento

Os usos diretos administrativos de CatalogIcon receberam a cor branca onAccent; o componente compartilhado e os demais perfis foram preservados. Su?tes adminEventSetup, adminEventStructure e adminExperienceCatalog: 56/56 aprovados, exit 0. A remo??o de esta??es permanece pendente de diagn?stico e implementa??o: a interface depende de canRemove e o servidor calcula essa propriedade. N?o foi comprovada a causa do relato nem validada a persist?ncia no cen?rio VR.

## R2.12 ? atalhos de esta??es

Atalhos de edi??o e remo??o compartilham controles de 44 pontos; a remo??o continua dependente de canRemove e confirma??o. A indisponibilidade ? indicada na interface. O respons?vel confirmou que o bloqueio observado em UNDB7 ocorreu ap?s o in?cio oficial. Testes dirigidos existentes: cria??o e estrutura 40/40; estrutura ap?s o ?ltimo ajuste 22/22, ambos exit 0. A apresenta??o renderizada e a homologa??o Expo permanecem pendentes de verifica??o.

## R2.13 — Regra de remoção e cobertura dirigida

A regra compartilhada pela projeção e pela escrita usa `participations.arena_entered_at` persistido, sem filtrar pelo estado atual da participação. A revisão final incluiu eventos com status armazenado `scheduled` ou `open` e bloqueio a partir do fim oficial ou operacional, além dos estados de encerramento, dos marcadores de fechamento e do histórico da estação. A ordem existente de locks foi mantida. O schema já contém os campos necessários.

A primeira rodada registrou typecheck de produção e build oficial com exit code 0, referentes à versão anterior do predicado. A segunda rodada iniciou a adaptação das fixtures. A cobertura agora reúne 13 testes físicos na suíte administrativa e quatro testes unitários dirigidos à operação de remoção. A campanha física usa a fixture já guardada de `arenago_events_test`.

| Cenário | Verificação preparada | Resultado nesta rodada |
| --- | --- | --- |
| Antes do início | Remoção, releitura, prontidão, replay e auditoria única | Pendente |
| Após o início, sem inscritos | Projeção elegível, remoção e releitura | Pendente |
| Participação aguardando | Timestamp nulo persistido, projeção elegível e remoção | Pendente |
| Primeira entrada | Ingresso real sem fila externa, timestamp persistido e recusa na projeção e na escrita | Pendente |
| Após finalizar | Saída voluntária pela API, timestamp mantido e remoção recusada | Pendente |
| Histórico da estação | Atendimento concluído sem timestamp de entrada, recusa sem alterações | Pendente |
| Concorrência física | Espera observada no PostgreSQL nas duas ordens do lock. Entrada primeiro recusa remoção. Remoção primeiro preserva uma segunda estação apta à entrada | Pendente |
| Catálogo VR | Duas estações copiadas ao evento, remoção individual, releitura da estrutura e comparação integral do modelo pela API | Pendente |
| Encerramento e prazo | Estados closing e closed, fechamento solicitado, fim oficial e expiração do prazo operacional durante espera pelo lock | Pendente |

O executor `%TEMP%\arenago-ref03-r213.ps1` reaproveita o preflight e o pós-flight anteriores. O modo físico seleciona apenas os casos `R2.13 PostgreSQL` e exige 13 aprovações e preservação do estado do banco. Solicita a senha por entrada oculta, confirma o histórico 0001–0014 e usa os bytes CRLF da 0010 em cópia isolada. O modo `-UnitOnly` seleciona quatro casos relacionados à remoção com URLs sintéticas. Os dois modos registram TAP, stderr, duração e códigos de saída em diretórios exclusivos. O modo `-ValidateOnly` validou a preparação da cópia e do journal com exit code 0. A sintaxe dos três arquivos TypeScript alterados e dos dois componentes do executor foi inspecionada. Nenhuma suíte foi executada neste modelo, conforme a política de validação do AGENTS.md. O predicado final ainda requer typecheck e build para atualizar a evidência anterior.

## R2.14 a R2.17 — ajustes em andamento

O cabeçalho de permissões usa o retorno no topo, com logo e navegação inferior. A lista recebeu iniciais e etiquetas de estado. Os controles de edição e acesso foram ajustados. A visualização de evolução recebeu uma série baseada em `uniqueParticipants`, com valores e escala compartilhada. A apresentação responsiva do gráfico, especialmente valores próximos ou iguais, permanece pendente de validação e refinamento. Os testes dirigidos ainda não foram executados nesta rodada.

## R2.17 — refinamento do gráfico

As duas séries usam uma escala comum desde zero e pontos com deslocamento horizontal fixo. Os valores ficam em linhas separadas abaixo da área do gráfico, associados ao evento e identificados pela cor da legenda. Valores ausentes aparecem como traço e interrompem a linha correspondente; zero permanece representado na linha de base. A largura de cada evento acompanha o tamanho da fonte e permite rolagem horizontal. Acessibilidade anuncia cada métrica e sua eventual ausência. Inspeção estática realizada; validação automatizada e homologação visual permanecem pendentes.

## Validação final dirigida do REFINAMENTO-03-R2

Esta consolidação cobre a versão final dos ajustes R2.14–R2.17 e a revisão do estado da R2.13. O checkout está em `develop`, HEAD `e6fea4662b5f9edc43b300ee83b16fb090c45e61`, descendente da base `71251b9` indicada para o R2. O código backend da regra R2.13 está no commit atual e não há alterações backend pendentes no working tree.

### Frontend diretamente afetado

Com Luna Medium confirmado, foi executado uma vez, em `app`, com `NODE_ENV=test`, `TZ=UTC`, URL sintética em loopback e concorrência 1:

`node --test --test-concurrency=1 --test-reporter=spec tests/adminUsersPermissions.test.cjs tests/adminEventSettings.test.cjs tests/adminEventStructure.test.cjs tests/adminGeneralBi.test.cjs`

Resultado: 65 testes, 63 aprovados, 2 reprovados, 0 ignorados, 0 cancelados e 0 TODO; exit code 1. Duração do processo: 14.166,77 ms; duração TAP reportada pelo Node: 14.049,55 ms. Evidências completas: `%TEMP%\arenago-r2-final-frontend-2a2e4f81c9214c189a4707024e73d4aa` (`frontend.spec.log`, `frontend.stderr.log`, `result.json`). Stderr está vazio.

As falhas são expectativas que antecedem os rótulos aprovados nesta versão:

- `adminEventSettings.test.cjs:221`, cenário “ADMIN-03 copia e mostra QR local…”: o teste busca o botão `Copiar`, mas a interface R2.16 o apresenta como `Copiar código`. A execução não indica falha da ação de cópia; o teste não encontra o novo rótulo.
- `adminGeneralBi.test.cjs:390`, cenário “ADMIN-11 abre evolução…”: a expectativa antiga usa `totalParticipations` (`23.456`, “Participações”), enquanto a visualização atual usa a série requerida de entradas efetivas (`arenaEntries`: `12.345`, “Entradas efetivas na Arena”) e a série real de participações únicas (`3.456`). A divergência é da expectativa legada, não dos dados recebidos.

As regressões existentes de Usuários e permissões, estrutura do evento e demais casos das quatro suítes passaram. A suíte atual não contém verificações explícitas completas para valores iguais ou próximos nas séries, ambas em zero e dados ausentes; esses casos do requisito R2.17 continuam sem cobertura demonstrada nesta campanha. As duas expectativas antigas e essa lacuna precisam ser resolvidas antes de declarar a validação frontend final aprovada; nenhuma foi alterada para forçar aprovação.

Os quatro arquivos de produção JavaScript modificados passaram `node --check`, cada um com exit code 0: `AdminEventSettingsScreen.js`, `AdminUsersPermissionsScreen.js`, `AdminEventAccess.js` e `AdminGeneralBiResults.js`. O app não declara script ESLint e não tem ESLint instalado localmente. O `git diff --check` dos arquivos de conteúdo, excluindo o patch unified diff, não reportou erros; avisos informativos de normalização LF/CRLF do Git não são falhas de whitespace.

### Backend R2.13 e verificações estáticas

O teste unitário dirigido foi iniciado uma vez com Node v24.15.0, `tsx`, configuração `tsconfig.test.json`, concorrência 1, URLs sintéticas em `127.0.0.1:1` e sem carregar dotenv. O processo falhou durante a inicialização do loader por `uv_os_get_passwd returned ENOMEM` (Node `ERR_SYSTEM_ERROR`, errno `ENOMEM`), antes de carregar os casos de `admin-configuration.test.ts`. Assim, nenhum dos quatro cenários unitários R2.13 foi executado. Log e resultado: `%TEMP%\arenago-r2-final-r213-unit-ae5e9341a91a4b03ae5d554f2b16cfc1` (`unit.spec.log`, `unit.stderr.log`, `result.json`); exit code 1, duração do processo 216,51 ms e TAP 104,89 ms. Não houve retry.

A integração PostgreSQL física não foi executada: o executor existente requer entrada oculta da senha local do operador, indisponível nesta sessão. Portanto, preflight de identidade/histórico e os 13 casos físicos R2.13 — inclusive as duas ordens de concorrência e preservação do catálogo VR — permanecem pendentes. O executor `%TEMP%\arenago-ref03-r213.ps1`, sem opções, é o caminho manual preparado: em uma sessão PowerShell local do operador, executar `& "$env:TEMP\arenago-ref03-r213.ps1"`. Ele pede a senha por `Read-Host -AsSecureString`, restringe o alvo a `127.0.0.1:55432/arenago_events_test`, role `arenago`, confirma o journal 0001–0014, exige fixtures vazias, executa somente os testes `R2.13 PostgreSQL` e confere a preservação no pós-flight. Não reaplica migrations. A integração não deve ser considerada aprovada até esse comando completar com as 13 aprovações e pós-flight válido.

O backend não possui alterações locais posteriores às aprovações anteriores. Foram aproveitados, sem repetição, os typechecks de produção e testes e o build oficial Nest previamente aprovados com exit code 0. O ESLint backend foi executado nesta rodada com `npm.cmd run lint`: exit code 0, duração 6.470,85 ms, sem diagnósticos; evidências em `%TEMP%\arenago-r2-final-lint-a1e83218760743108f64136b1ce6408f`.

Uma chamada combinada intermediária dos typechecks e build invocou os comandos, mas o coletor PowerShell falhou ao armazenar os resultados; não se usa essa chamada como evidência nem se atribui a ela exit code. A saída registrada não contém diagnósticos, e a compilação deixou 597 arquivos em `backend/dist` (597 antes e depois). Mantém-se como evidência de aprovação somente a execução oficial anterior com código de saída registrado, adequada por não haver alteração backend posterior.

### Migration e estado de conclusão

A R2.13 não requer migration: sua regra utiliza `participations.arena_entered_at` e demais campos já existentes. Não houve conexão ou alteração de banco nesta rodada. A validação final permanece incompleta até a execução unitária fora do ambiente que causa ENOMEM e a integração física guardada.

Resultados históricos R2 anteriormente aprovados permanecem no histórico individual acima e não são somados a esta campanha. A campanha frontend atual não está aprovada (63/65); typechecks/build são aprovações anteriores reaproveitadas por ausência de alterações backend; lint e sintaxe JS estão aprovados nesta rodada. Nenhum código ou teste foi alterado durante a validação.
#### Exercício temporário de valores extremos do gráfico

Além das suítes versionadas, foi criado somente em `%TEMP%\arenago-r2-chart-cases-18a551c19019443a8eb349efdf3de91c` um harness temporário que renderiza a tela BI real a partir de respostas sintéticas válidas, sem alterar o repositório. A execução válida avaliou fonte ampliada e séries iguais, próximas, zero e ausência de `uniqueParticipants`; antes de interromper, observou corretamente as linhas `5 / 5`, `6 / 5`, `0 / 0` e `3 / —`, e confirmou a presença de rolagem horizontal. O processo terminou 0/1, exit code 1, TAP 886,07 ms/processo 1.009,12 ms porque a assertion temporária procurou o accessibilityLabel apenas em nós `View` e não encontrou o nó correspondente. Essa execução não é aprovada: a verificação de pontos/legendas e sobreposição não foi alcançada, e não houve retry. Logs `spec.log`, `stderr.log` e `result.json` no mesmo diretório. Uma tentativa anterior do harness inválida não alcançou o gráfico porque a fixture sintética não respeitava o contrato de `totalParticipations`; também não é contabilizada como campanha funcional.
## R2 final — revalidação das expectativas e regressão persistente do gráfico

As expectativas afetadas foram atualizadas: o teste de acesso ao evento aciona `Copiar código`; o detalhe de evolução espera `arenaEntries` (“Entradas efetivas na Arena”) como primeira métrica e `uniqueParticipants` (“Participações únicas”) como segunda. O helper de dimensões passou a aceitar `width` opcional, preservando o padrão anterior de 390 pontos. A busca de acessibilidade localiza o elemento pelo conteúdo de `accessibilityLabel`, sem pressupor seu tipo.

Foi acrescentada em `adminGeneralBi.test.cjs` uma regressão renderizada usando a tela e o harness reais. Com viewport de 320 pontos e escala de fonte 2, cobre séries iguais (5/5), próximas (6/5), zero (0/0) e ausência de `uniqueParticipants` (3/—). Verifica legenda e cores distintas, rótulos acessíveis, omissão do ponto ausente, zero na linha de base, pontos iguais separados horizontalmente por 18 pontos (diâmetro 10) e valores em fluxo abaixo, fora da área absoluta dos pontos. Isso comprova a geometria/layout no harness automatizado; não substitui homologação visual nativa Expo em telas e escalas reais.

Campanha única após as alterações, em `app`, com Node, ambiente sintético e concorrência 1:

`node --test --test-concurrency=1 --test-reporter=spec tests/adminUsersPermissions.test.cjs tests/adminEventSettings.test.cjs tests/adminEventStructure.test.cjs tests/adminGeneralBi.test.cjs`

Resultado final: 66/66 aprovados, 0 falhas, 0 ignorados, 0 cancelados, 0 TODO; exit code 0. Duração do processo: 17.502,92 ms; TAP: 17.351,61 ms. Evidências: `%TEMP%\arenago-r2-final-frontend-r2-068f9a84870e4957bc3276d4e339096d` (`frontend.spec.log`, `frontend.stderr.log`, `result.json`). Stderr vazio. Este resultado substitui a campanha anterior 63/65; os resultados das duas campanhas não são somados.

A tentativa temporária anterior do exercício gráfico foi inconclusiva por uma busca de accessibilityLabel excessivamente restrita no harness; a regressão persistente acima corrige essa busca e passou dentro dos 66 casos. A homologação visual nativa continua sendo uma validação separada.

### Backend unitário R2.13 — execução manual se persistir ENOMEM

Não houve nova tentativa automática. O último processo Codex continuou bloqueado antes da carga dos casos por `uv_os_get_passwd returned ENOMEM`; nenhum cenário unitário R2.13 foi executado. Para execução manual pelo operador, em PowerShell interativo fora desta sessão, no diretório `backend`, usar ambiente sintético sem banco real e sem dotenv:

```powershell
$env:NODE_ENV = 'test'
$env:TZ = 'UTC'
$env:DOTENV_CONFIG_PATH = Join-Path $env:TEMP 'arenago-dotenv-inexistente'
$env:DATABASE_URL = 'postgresql://synthetic:synthetic@127.0.0.1:1/unused'
$env:DATABASE_DIRECT_URL = $env:DATABASE_URL
$env:EVENTS_TEST_DATABASE_URL = $env:DATABASE_URL
$env:TSX_TSCONFIG_PATH = 'tsconfig.test.json'
$env:JWT_SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
$env:JWT_TEMP_SECRET = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
$env:ADMIN_IDEMPOTENCY_TTL_SECONDS = '60'
$env:STAFF_IDEMPOTENCY_TTL_SECONDS = '60'
$env:PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS = '60'
$env:EVALUATION_IDEMPOTENCY_TTL_SECONDS = '60'
node.exe --import tsx --test --test-concurrency=1 --test-reporter=tap '--test-name-pattern=R1[.]2 remo|E08[.]13 remove_station' test/unit/admin-configuration.test.ts
$code = $LASTEXITCODE
"exitCode=$code"
```

O filtro seleciona os quatro casos unitários preparados para remoção. Se a inicialização ainda retornar ENOMEM, registrar o bloqueio sem retry e executar manualmente fora do Codex. A integração física permanece para o operador; não foi repetida. Não houve alterações de migration: R2.13 continua usando `arena_entered_at` existente.

Lint, typechecks e build oficial anteriormente aprovados não foram repetidos, pois não houve alteração backend desde aquelas validações. Nesta rodada só foram alterados os três arquivos de teste/helper acima, este relatório e o patch cumulativo; o código de produção permanece intocado.
## R2.18–R2.21 — refinamentos de homologação em andamento

A R2.18 teve alteração preparada: os pontos das séries usam a mesma coordenada horizontal; a segunda série usa `#9CAAF5` e um marcador menor, preservando a visualização do primeiro marcador quando os valores coincidem. Os valores permanecem em linhas separadas abaixo do gráfico. A regressão existente foi atualizada para exigir a mesma posição horizontal. Ela ainda não foi executada nesta rodada e a homologação nativa permanece pendente.

Na R2.21, foi removido o botão de atualização do BI individual; o `RefreshControl` já existente continua associado à mesma função de leitura. As chamadas correspondentes no teste foram adaptadas para o controle de atualização. A regressão ainda não foi executada.

R2.19 e R2.20 permanecem pendentes. A unificação de informações requer preservar o tratamento de falhas parciais entre as operações independentes de renomeação e metadata, inclusive a intenção persistida em caso de resultado incerto. Nenhuma dessas operações foi alterada nesta rodada. As dimensões e ícones dos botões de acesso ainda não foram alterados.

Nenhuma campanha foi executada nesta rodada. A política do AGENTS.md atribui a execução de testes ao Luna Medium selecionado manualmente; é necessária sua seleção para validar as alterações. Não foram alterados backend, migrations ou dependências.
## R2.19 e R2.20 — edição e acesso

As informações gerais reúnem nome, ícone e localização em um formulário. O contrato existente de `update_event` aceita os três campos opcionais em um único PATCH transacional; o formulário envia somente os campos modificados, com uma chave de idempotência. Em caso de resultado incerto, a intenção e os campos ficam bloqueados para alteração e descarte; ao reconciliar, a tela primeiro consulta o evento persistido e só repete o mesmo corpo e chave se a leitura não confirmar os campos. Uma resposta de bloqueio de nome preserva o rascunho de ícone/localização. A API existente não expõe `expectedUpdatedAt` para esse PATCH; a coordenação usa a transação e os locks existentes no servidor, sem criar um contrato de controle de versão.

Limitação comprovada: `admin-configuration.mutation.ts` aplica `NOT f.history` a `update_event` inteiro, inclusive PATCH apenas de ícone ou localização. Portanto, depois de uma participação registrada, o backend atual também recusa esses campos. A interface não contorna essa regra. Para permitir metadata nessa condição é necessária alteração específica da regra no backend e validação das restrições, concorrência e contrato; o comportamento pedido não pode ser garantido apenas pelo frontend.

Os botões de acesso usam linhas de mesma largura com `flex: 1`, altura igual pelo esticamento dos itens, mesmo componente/tipografia e ícones de copiar e QR. O rótulo visual é `QR Code`, mantendo `Visualizar QR Code` como rótulo acessível. A verificação visual em tela estreita e fonte ampliada permanece pendente.

Foram adaptadas expectativas da edição e preparada regressão para o corpo combinado, resposta incerta e consulta antes de reenvio. Nenhum teste foi executado nesta rodada; as regressões exigem execução pelo Luna Medium conforme AGENTS.md. Nenhuma alteração foi feita em banco, migrations, contratos ou backend.
## R2.19 — respeito ao bloqueio existente

O formulário unificado consulta o BI administrativo existente para verificar a contagem de participações antes de oferecer edição de nome, ícone e localização. Quando a contagem é positiva, quando não é possível confirmá-la, ou após o prazo, mantém os campos somente para leitura e apresenta orientação. Uma recusa `EVENT_CONFIGURATION_LOCKED` também bloqueia os três campos, preservando o rascunho. A contagem é uma consulta pontual: a validação transacional no servidor continua necessária caso uma participação seja registrada concorrentemente. O PATCH unificado, intenção de idempotência e reconciliação de resultado incerto foram preservados; o endpoint não oferece token de versão para esse PATCH.

Foram preparadas regressões de consulta com participação e falha de leitura; fixtures da tela foram adaptadas para fornecer a resposta de BI. Não houve execução de testes nesta rodada. A validação dirigida da edição, falhas de leitura, concorrência e recuperação permanece pendente com Luna Medium. Nenhum backend, contrato ou migration foi alterado.
## R2.18–R2.21 — validação frontend dirigida final

Com a seleção manual de GPT-6 Luna Medium confirmada, foi executada uma campanha única, com Node v24.15.0, `NODE_ENV=test`, `TZ=UTC`, concorrência 1 e clientes HTTP sintéticos dos harnesses:

`node.exe --test --test-concurrency=1 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=tap --test-reporter-destination=<frontend.tap.log> tests/adminGeneralBi.test.cjs tests/adminEventSettings.test.cjs tests/adminBi.test.cjs`

Resultado: 50 testes; 49 aprovados, 1 reprovado, 0 ignorados, 0 cancelados e 0 TODO; exit code 1. O TAP reporta 15.131,2956 ms; o processo PowerShell mediu 15.261,76 ms. Evidências integrais: `%TEMP%\arenago-r2-1821-directed-65e7206035f6469dacfb9aa4bc07fe93` (`frontend.spec.log`, `frontend.tap.log`, `frontend.stderr.log`, `result.json`). O stderr está vazio.

| Arquivo | Aprovados | Reprovados | Total |
| --- | ---: | ---: | ---: |
| `adminBi.test.cjs` | 21 | 0 | 21 |
| `adminEventSettings.test.cjs` | 9 | 1 | 10 |
| `adminGeneralBi.test.cjs` | 19 | 0 | 19 |
| **Total** | **49** | **1** | **50** |

A única reprovação foi `ADMIN-03 salva nome uma vez e reconsulta, preservando dados oficiais em conflito`, em `app/tests/adminEventSettings.test.cjs:120`. Após o mock devolver `EVENT_CONFIGURATION_LOCKED`, a fixture antiga exige que `Localização física (opcional)` continue como `TextInput`; o resultado observado foi ausência do input. A implementação marcou a verificação como bloqueada e tornou nome, ícone e localização não editáveis, em linha com a regra atual de `update_event` e com R2.19. Assim, a falha é uma expectativa antiga do teste que contradiz o comportamento de bloqueio integral solicitado; a expectativa não foi alterada durante a validação. R2.19 não fica totalmente aprovada enquanto esse caso legado não for alinhado e revalidado.

As regressões específicas de R2.19 passaram: bloqueio de edição quando há participação ou quando a consulta falha; PATCH único com somente os campos modificados, chave de idempotência e consulta ao estado persistido antes de repetir uma resposta incerta. A tela verifica também prazo oficial e prazo operacional antes de oferecer edição. Não foi encontrada nesta campanha uma asserção dedicada que exercite prazo encerrado, portanto esse ramo permanece sem confirmação automatizada específica.

A regressão R2.18 passou para valores iguais, próximos, zero e ausentes em viewport estreita e escala de fonte 2. Ela confirma coordenada horizontal comum, escala/layout, valores acessíveis, omissão do ponto ausente, linha de base para zero e cores distintas. A inspeção estática confirmou `#9CAAF5` para a segunda série. Isso valida o harness e as propriedades medidas, sem substituir homologação visual nativa.

R2.20: o cenário de acesso ao evento passou para cópia e exibição do QR, incluindo o rótulo acessível. A inspeção estática confirmou os dois wrappers com `flex: 1` e o uso do mesmo `AdminButton` (`minHeight: 48`, tipografia e raio compartilhados). A campanha não mede diretamente dimensões renderizadas sob fonte ampliada; a equivalência visual nessas condições ainda requer homologação.

R2.21: passaram os cenários do BI individual para atualização manual, preservação/limpeza de dados em falha de rede ou negação, polling com foco e descarte de resposta obsoleta. A inspeção da tela confirmou `RefreshControl` ligado à função de atualização e ausência do botão textual `Atualizar indicadores`.

Verificações estáticas: `node --check` passou nos três arquivos de teste (3/3); `git diff --check` passou para os arquivos de conteúdo, excluindo o cumulativo unified diff, cujos avisos conhecidos são espaços estruturais do próprio patch. Não foram repetidos testes backend, integração PostgreSQL, lint ou build.

Evidências manuais anteriores da R2.13 foram preservadas, sem reexecução: backend unitário 4/4, exit code 0, informado pelo responsável; integração PostgreSQL local 13/13, exit code 0 e preservação confirmada, conforme evidências em `%TEMP%\arenago-ref03-r213-af24624798ef44a281eee9b7e8b19982`. Essas aprovações não alteram o resultado frontend de 49/50.

Conclusão: R2.18 passou na regressão automatizada; R2.21 passou nos cenários de atualização e inspeção estática; R2.19 tem uma regressão legada incompatível e cobertura dedicada de prazo ainda ausente; R2.20 ainda requer confirmação visual de dimensões com fonte ampliada. A homologação visual Expo permanece necessária. Esta seção consolida a situação atual; as notas anteriores permanecem como histórico cronológico.
## R2.19 — alinhamento do bloqueio e revalidação

A revisão do teste ADMIN-03 confirmou que a expectation após `EVENT_CONFIGURATION_LOCKED` estava obsoleta. O cenário ainda verifica que a gravação ocorreu uma vez, que o evento foi reconsultado e que os dados oficiais permanecem visíveis; a expectativa foi corrigida para exigir todos os campos não editáveis, inclusive nome/localização e seleção/remoção do ícone desabilitadas. Nenhuma asserção de gravação única, reconsulta ou preservação dos dados oficiais foi removida.

A criação dos casos de prazo revelou uma lacuna real na mensagem frontend: quando apenas `operationalDeadlineAt` havia passado, a edição já estava bloqueada, mas a orientação dizia que a tela ainda estava verificando. Foi ajustada somente a mensagem da interface para explicar que o prazo operacional terminou. A guarda de elegibilidade não foi alterada; nome, ícone e localização continuam bloqueados depois do prazo oficial ou operacional. Backend, contrato, migration e regra de negócio não foram modificados.

Com Luna Medium confirmado, executou-se exclusivamente `adminEventSettings.test.cjs`, em Node v24.15.0, concorrência 1, `NODE_ENV=test` e `TZ=UTC`. Resultado: 11/11 aprovados, 0 falhas, skips, cancelamentos ou TODO; exit code 0. Duração TAP: 7.131,1224 ms; duração do processo: 7.249,23 ms; stderr vazio. Evidências: `%TEMP%\arenago-r2-219-final-7d5fb0215b4f417c84c86e72b9713509` (`settings.spec.log`, `settings.tap.log`, `settings.stderr.log`, `result.json`). `node --check` passou no teste e na tela alterados; `git diff --check` passou nos arquivos de conteúdo, excluindo os avisos estruturais do cumulativo unified diff.

O resultado anterior de 49/50 permanece como histórico da primeira validação. Para o consolidado sem sobreposição, o resultado anterior de 10 casos de `adminEventSettings.test.cjs` foi substituído por esta execução integral de 11 casos. Reutilizando as aprovações ainda válidas de `adminBi.test.cjs` (21/21) e `adminGeneralBi.test.cjs` (19/19), o conjunto mais recente por arquivo é 51/51 aprovado (21 + 11 + 19); as campanhas não foram somadas entre si.

As evidências manuais R2.13 permanecem sem repetição: backend unitário 4/4 e integração PostgreSQL local 13/13, exit code 0, conforme os registros anteriores, incluindo `%TEMP%\arenago-ref03-r213-af24624798ef44a281eee9b7e8b19982`. Não foram repetidos testes backend, PostgreSQL, lint ou build. A homologação visual nativa para R2.20, inclusive com fonte ampliada, continua pendente.

## CONSOLIDAÇÃO-DOCUMENTAL-01 — encerramento reconciliado

O conjunto mais recente por arquivo mantém 51/51 (adminBi 21, settings 11, generalBi 19), substituindo a execução 49/50, sem somar a campanha anterior 66/66. Backend unitário R2.13 4/4 e integração física R2.13 13/13, exit 0 e preservação confirmada, são evidências manuais anteriores; lint, typechecks e build aplicáveis permanecem aprovados nas versões registradas. Nenhum teste, build, banco ou consulta remota foi repetido para esta consolidação.

Homologação visual final aprovada pelo responsável em 10/12/2026. O PATCH unificado mantém a limitação contratual preexistente de não receber expectedUpdatedAt. Bloqueio após participação registrada vale para nome, ícone e localização; remoção de estação usa a primeira entrada efetiva persistida e mantém demais guardas. A ausência de nova prova autenticada remota continua explicitamente registrada. Patches históricos, inclusive o cumulativo R2 publicado, foram preservados integralmente; esta atualização pertence à evidência documental própria.

### Matriz dos 21 ajustes R2 entregues

| Ajuste | Implementação consolidada |
| --- | --- |
| R2.01 | Home compacta, hierarquia e ações principais preservadas. |
| R2.02 | Bloco redundante de encerrados removido do Histórico. |
| R2.03 | Legenda humana de duração, base dinâmica e sem Indicador A na apresentação. |
| R2.04 | Seis cartões do resumo com dimensões equivalentes. |
| R2.05 | Logout compartilhado com ícone e acessibilidade nas três telas principais. |
| R2.06 | Listagem do catálogo compacta, busca/criação, filtros e refresh preservados. |
| R2.07 | Detalhe de modelo com identidade, indicadores e ações hierarquizadas. |
| R2.08 | Formulários de modelo, grade de 12 ícones e estações padrão compactos. |
| R2.09 | Nome, eventos vinculados e estações padrão em linhas separadas. |
| R2.10 | Tokens efetivos compartilhados com Eventos Staff; ação principal usa accent atual. |
| R2.11 | Contraste branco para ícones monocromáticos, emojis preservados. |
| R2.12 | Atalhos compactos de estação, lixeira visível/desabilitada e confirmação. |
| R2.13 | Remoção até primeira entrada efetiva, guards e concorrência no evento, sem migration. |
| R2.14 | Cabeçalho de permissões com retorno/logo, sem logout na subtela. |
| R2.15 | Administradores com iniciais, etiquetas, busca e estados sem alterar segurança. |
| R2.16 | Botões das informações/horários e acesso padronizados. |
| R2.17 | Evolução com entradas e participações únicas, dados reais e escala comum. |
| R2.18 | Pontos com x idêntico e segunda série lavanda, sem deslocar os dados. |
| R2.19 | Nome/ícone/localização em PATCH único com recuperação e bloqueios vigentes. |
| R2.20 | Copiar código/QR Code com dimensões, tipografia e acessibilidade equivalentes. |
| R2.21 | BI individual sem botão Atualizar indicadores; pull-to-refresh preservado. |

Esta matriz descreve o código incorporado e o aceite final informado. Não cria execução retrospectiva de casos nem altera os resultados históricos registrados acima.