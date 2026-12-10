# REFINAMENTO-03-R2 — Home administrativa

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
