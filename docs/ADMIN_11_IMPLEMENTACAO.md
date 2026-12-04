# ADMIN-11 — BI Geral, comparação de eventos e exportação

## Estado e base

Implementação A–D preparada na branch `feature/admin-analytics`, sobre `7fab1b616b7f96ddd9a5fbb85a3c3a20dd440067`. A revisão independente (E) foi concluída e a E-R1 incorpora as correções. F01-R1 e F02 foram aprovadas antes da G-R1. O responsável confirmou o aceite funcional e visual no Expo, incluindo os últimos refinamentos de Tempo de permanência. A ADMIN-11 está concluída no escopo homologado. A seção de encerramento registra o resultado de cada versão. As aprovações da ADMIN-08 pertencem à base. A ADMIN-11 não cria schema, índice, backfill ou migration. A 0009 mantém SHA-256 `DA259A3B79C6B939CE9F7C92FF637A2DB8B19B66A14485423CFDF5462682F4BE`.

## A — Inventário e decisões

| Decisões | Fontes e aplicação |
|---|---|
| D01–D04 | `eventIsEffectivelyClosed`, compartilhado com a projeção oficial de fase, observado pelo relógio da transação. O início é convertido para a data civil no fuso de cada evento. 30 e 90 dias incluem o dia local da consulta e os 29/89 dias anteriores. 12 meses retrocede 12 meses civis e inclui as datas de fronteira. O intervalo personalizado inclui os dois dias informados. A seleção padrão abrange todos os eventos elegíveis dos últimos 90 dias. |
| D05–D09 | `participations.arena_entered_at` conta entradas, inclusive reentradas. O contrato histórico `participations` da ADMIN-09 continua contando registros. `service_sessions.status='completed'` conta atendimentos. Uma linha vigente de `evaluations` por participação contribui com sua nota atual. Média e distribuição usam a população de avaliações válidas. A duração A usa entrada até última conclusão válida. B usa entrada até saída voluntária válida. Cada duração usa a média da própria população e exclui intervalos negativos. |
| D10–D13 | `experiences.experience_template_id` une modelos por UUID. O nome vem de `experience_templates`, inclusive para arquivados. Experiências personalizadas usam seus próprios UUIDs e exibem o evento de origem. O percentual usa o total de atendimentos concluídos do conjunto. Desempate no ranking por tipo e UUID. |
| D14–D17 | `admin-audience.ts` seleciona a primeira entrada da pessoa nos eventos selecionados, ordenada por instante e UUID, antes do LEFT JOIN do snapshot. Aplica categorias, compatibilidade e denominadores da ADMIN-10.1. Jogos são multisseleção e só nomes curados podem aparecer. A falta do primeiro snapshot permanece falta de histórico, sem substituição posterior ou leitura do perfil atual. A política de pequenos grupos da ADMIN-10.1 continua vigente e carrega risco de inferência, inclusive envolvendo menores. |
| D18–D21 | Dois ou três UUIDs distintos e elegíveis. Cada coluna mostra entradas, atendimentos, quantidade de avaliações e média. O gráfico compara entradas e cada evento traz até três experiências por conclusões, preservando o UUID e o nome local. |
| D22–D25 | PDF e CSV da visão geral e da comparação usam as mesmas regras e os filtros ativos da interface, com nova leitura autorizada e consistente no instante de geração. Os arquivos identificam o período, os eventos consultados, o instante UTC e o método. A exportação exclui comentários livres, identificadores de participantes, respostas individuais e snapshots brutos. RA-01 mantém a escolha do destino com a pessoa usuária no sistema operacional. |

## B — Backend e contratos

Rotas sob `/api/v1/admin/bi`. Todas respondem com `Cache-Control: no-store` e reutilizam o guard de sessão e a revalidação do Admin global ativo com vínculo e TOTP verificados. As leituras ocorrem em `REPEATABLE READ READ ONLY`. A seleção e as métricas usam o mesmo snapshot e relógio PostgreSQL. Uma revogação após o snapshot é uma janela residual do contrato de leitura. Os contratos do BI individual e do histórico permanecem compatíveis.

| Rota | Entrada | Resposta |
|---|---|---|
| GET `/events` | `period` em `30,90,12m,all,custom`, `from,to` somente em custom, `search` opcional literal, `offset` opcional | `{items,nextOffset}`, páginas de 30. Cada evento informa UUID, nome, fuso e data civil de início. |
| POST `/report` | Período, `mode` em `overview,comparison` e `eventIds` opcionais em visão geral, obrigatórios na comparação | `observedAt,period,mode,events`. A visão geral inclui totais, pessoas únicas, ranking, avaliações, durações e perfil. Cada evento inclui entradas, concluídos, avaliações e top 3 local. O total de eventos é o tamanho de `events`. |
| POST `/export` | `{report,format}`, com o mesmo filtro e formato `pdf` ou `csv` | `{filename,mimeType,encoding:"base64",content}` em JSON. O cliente HTTP autenticado continua responsável por sessão e renovação. |

UUIDs são normalizados antes da verificação de duplicidade. Eventos selecionados fora do período ou sem fase efetivamente encerrada produzem `BI_INELIGIBLE_EVENTS`. Filtros inválidos produzem `VALIDATION_ERROR`. O relatório admite até 250 eventos e 2.000 itens no ranking geral. Exceder o limite produz `BI_SCOPE_TOO_LARGE` com HTTP 422, sem truncar resultados ou exportações. A listagem paginada continua disponível para reduzir o conjunto. As ordenações dos eventos e rankings são determinísticas. As agregações independentes evitam fan-out. A seleção de perfis cruza a fronteira SQL apenas como contagens agrupadas. A implementação usa o esquema e os índices vigentes. Planos e latência no volume de produção ainda não foram medidos.

## C — Aplicativo

A aba BI abre a visão real com os componentes, cores, ícones e navegação do Admin. Há filtros de período, intervalo civil e eventos, seleção pesquisável e paginada, avisos de indisponibilidade, atualização por gesto, foco e retorno ao primeiro plano. Alterar o período limpa as seleções anteriores e avisa quando precisa refazê-las. Visão geral e comparação têm seleções próprias. O gráfico cronológico, o comparativo e os rankings usam componentes nativos. Gráficos e tabela admitem rolagem horizontal. O perfil apresenta as categorias oficiais e detalha jogos, enquanto as duas durações mostram populações independentes.

Cada consulta fica vinculada ao filtro, à conta, à sessão e ao ciclo de visibilidade. Alterações desses contextos cancelam a espera e descartam respostas tardias. Negação 401/403 oculta resultados e impede exportação até nova verificação. O aplicativo não tenta inferir os agregados ou recuperar resultados por dados demonstrativos.

## D — Arquivos e compartilhamento

O CSV usa UTF-8 com BOM, ponto e vírgula, CRLF e aspas em todas as células. As colunas são Seção, Evento, Indicador ou categoria, Valor e Percentual. Aspas internas são duplicadas e textos com prefixo de fórmula recebem apóstrofo antes do escape. A planilha recebe contagens e percentuais da consulta.

O PDF A4 usa Helvetica/WinAnsi, paginação e quebra de texto com margem. Português e caracteres latinos usuais são preservados. Glifos fora da fonte são substituídos por `?` no PDF e preservados no CSV. Texto de dados é codificado como bytes octais no PDF e não é interpretado como operadores ou HTML. Os relatórios são gerados no servidor sem arquivos persistidos e sem recomputar fórmulas no gerador.

No Android e iOS, o app grava o arquivo somente em diretório temporário exclusivo no cache e usa a folha nativa de compartilhamento. Ele verifica novamente o escopo antes de abrir a folha e remove o arquivo após retorno ou falha. O retorno nativo também cobre fechar a folha sem escolher destino, sem apresentar confirmação falsa de envio. Encerramento abrupto do processo pode deixar um arquivo temporário no cache. Uma folha já aberta é controlada pelo sistema operacional.

`expo-file-system` (~58.0.13) já era dependência transitiva do Expo e agora é declarado diretamente. `expo-sharing` resolve para 58.0.22 (MIT), versão indicada em `bundledNativeModules.json` do Expo instalado. Ambos constam no SDK 58 para Expo Go em Android e iOS. O lock fixa versão e integridade do registro npm e reutiliza as versões transitivas compatíveis já presentes. Nenhum pacote foi instalado nesta etapa. O ambiente de validação deve materializar o lock autorizado antes da execução do Metro e do Expo. A compatibilidade foi conferida documentalmente e pelos tipos locais de escrita de arquivos. A entrega no aparelho e o comportamento da folha por destino ainda precisam de homologação.

## ADMIN-11.E-R1 — Correções da revisão independente

Astra emitiu parecer aprovado com ressalvas, com quatro achados P2 e dois P3. A inspeção confirmou as regras centrais da ADMIN-11.

| Achado | Causa, correção e regressão preparada |
|---|---|
| E01 | Sete comparações parciais de `problem` exigiam igualdade profunda no Node. Os predicados conferem a instância de `ProblemException`, o código e o status. As contagens comprovam que a negativa antecede as métricas. |
| E02 | Nomes sem schema podiam resolver para relações públicas. A transação fixa `search_path` em `pg_temp, pg_catalog`, confere os OIDs das oito relações antes do primeiro DML e grava exclusivamente em `pg_temp`. As cópias tipadas são criadas sem dados, e a transação termina com rollback. |
| E03 | O Nest aplicava os cabeçalhos de handler depois dos guards. O guard local de `no-store` agora precede o de sessão nas três rotas. A matriz HTTP cobre bearer ausente, token inválido, sessão expirada, Staff e segundo fator ausente, com verificação de que nenhuma métrica é lida. |
| E04 | O modo compacto ocultava o percentual no detalhe e origens homônimas podiam resultar em rótulos idênticos. Toda lista preenchida oferece detalhe com quantidade e percentual. A origem usa nome e data civil e acrescenta o UUID do evento em caso de colisão. A regressão renderiza duas experiências personalizadas com nomes, eventos e datas iguais e verifica ambos os percentuais e origens. |
| E05 | A guarda legada e a suíte podiam encerrar o pool após a mesma recusa. A guarda encerra o pool na rejeição inicial. O adaptador da ADMIN-11 assume o encerramento no callback admitido. A regressão verifica a mensagem original, uma única chamada de encerramento e zero inicializações de fixtures. |
| E06 | A descrição anterior sugeria identidade com o snapshot da tela. A exportação revalida a autorização e consulta novamente os filtros ativos. Novos encerramentos, avaliações editadas, renomeações de modelos ou mudanças da janela podem alterar o resultado. A regressão HTTP confere a inclusão de um novo evento e o instante próprio de geração. |

O preflight adicional lê o journal sob a identidade legada já verificada e compara os nove timestamps e hashes com `readMigrationFiles`, o leitor oficial do Drizzle. Divergências são recusadas antes da inicialização das fixtures. A rejeição por hash divergente é coberta por uma simulação do fluxo real de admissão.

A suíte física inclui relógios fixos com limites civis de 30 e 90 dias, 12 meses em fevereiro bissexto, duas zonas, intervalo personalizado inclusivo e o instante exato do encerramento. O quarto item de um evento fica fora do top 3 e participa do denominador. As regressões de PDF e CSV conferem o conteúdo de uma visão geral preenchida e validam os offsets xref e os comprimentos dos streams. No frontend há cenários de paginação, resposta obsoleta de pesquisa, cancelamento por filtro e foreground e recuperação após `BI_SCOPE_TOO_LARGE`. A cobertura simulada de arquivos usa conteúdo PDF/CSV representativo. Abertura no aparelho, legibilidade, compartilhamento e comportamento do destino dependem da homologação Expo.

O delta contém oito arquivos representados no patch, incluindo o novo adaptador de preflight. O patch cumulativo representa 25 arquivos, com nove rastreados modificados e 16 novos. A integração preparada usa SQL real sobre cópias temporárias e deixa para as campanhas autorizadas a validação de rede, tipos e ambiente físico. Desempenho em volume, alterações de elegibilidade entre páginas, a janela residual da autorização em snapshot e os glifos fora de WinAnsi mantêm as limitações já registradas.

### ADMIN-11.F — comandos recomendados

Com Luna Medium, usar um PowerShell dedicado. Depois da autorização para instalar dependências, materializar o lock do app antes da campanha. Os casos novos ou atualizados totalizam **12 no frontend dirigido**, **16 no backend unitário dirigido** e **18 no HTTP simulado**. As suítes completas já incluem esses casos. Executar os comandos dirigidos somente para diagnóstico quando necessário.

```powershell
$ErrorActionPreference = 'Stop'
Set-Location 'C:\DoJob\ProgramacaoMobile\app'
npm.cmd ci --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE) { throw 'Falha ao materializar o lock do aplicativo.' }

$env:NODE_ENV = 'test'
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:DATABASE_URL = 'postgresql://unused:unused@127.0.0.1:1/arenago_unit_test'
Remove-Item Env:DATABASE_DIRECT_URL, Env:EVENTS_TEST_DATABASE_URL -ErrorAction SilentlyContinue
Set-Location '..\backend'
npm.cmd run typecheck:test
if ($LASTEXITCODE) { throw 'Falha no typecheck dos testes.' }
node node_modules/typescript/bin/tsc --noEmit --incremental false -p tsconfig.json
if ($LASTEXITCODE) { throw 'Falha no typecheck da aplicação.' }
npm.cmd test
if ($LASTEXITCODE) { throw 'Falha na regressão simulada do backend.' }
Set-Location '..\app'
npm.cmd test
if ($LASTEXITCODE) { throw 'Falha na regressão do aplicativo.' }
```

Para diagnóstico dirigido, executar `node --test tests/adminGeneralBi.test.cjs` em `app` ou `node --import tsx --test test/unit/admin-general-bi.test.ts test/unit/admin-general-bi-http.test.ts` em `backend`.

A campanha física tem **um caso registrado** e exige autorização específica. Em PowerShell separado, reconfirmar a instância local e usar `NODE_ENV=test` e as três URLs explícitas e idênticas para `127.0.0.1:55432/arenago_roles_test`. Em `backend`, executar `node --import tsx --test --test-concurrency=1 test/integration/admin-general-bi.integration.test.ts`. A guarda confere identidade, privilégios e journal antes das fixtures.

As evidências desta rodada são inspeção estática, análise sintática JavaScript/JSX/TypeScript, UTF-8, aplicação isolada e reversão do diff. A aprovação das regressões, dos typechecks, da integração física e do Expo depende das respectivas campanhas.

## ADMIN-11.F-R1 — Correções e investigação delimitada após F01

A F01, executada pelo Codex após confirmação de Luna Medium, materializou o lock do aplicativo com exit 0 (expo-file-system 58.0.13 e expo-sharing 58.0.22), preservando os manifests. Os dois typechecks retornaram exit 2 pelo mesmo TS2345. Backend: 1.448 aprovados e oito falhas de arquivos, total reportado 1.456, exit 1. Frontend: 1.413/1.415, exit 1. Houve zero skips, cancelamentos e TODOs. Os 34 casos backend e 12 frontend próprios da ADMIN-11 passaram dentro desses totais. Não houve ENOMEM nesta campanha. Logs e diagnósticos originais: `%LOCALAPPDATA%\ArenaGo\qa-evidence\ADMIN_11_F01\20261203-142623`. A F02 física e a homologação Expo G continuam pendentes.

**F-R01.** `Row` tem quinto elemento opcional; `slice(0,4)` conserva `undefined` no tipo inferido, incompatível com `csvCell(Cell)`. A normalização agora constrói `Cell[][]` com os cinco acessos explícitos e `row[4] ?? null`. Permanecem cinco colunas, BOM UTF-8, CRLF, ponto e vírgula, escapes, neutralização de fórmulas e os testes existentes. A correção foi inspecionada, sem novo typecheck ou execução de exportações.

**F-R02.** O resolver de `roleRoutingIntegration.test.cjs` carregava a tela real mas substituía `adminGeneralBiService` por um stub genérico sem `validBiDate`. Agora carrega o serviço e seu compartilhador reais, com substituições somente de filesystem e compartilhamento nativos; nenhuma implementação permissiva de validação foi criada. O transporte simulado fornece um relatório vazio válido, incluindo cinco notas, populações independentes, motivos de indisponibilidade e o período solicitado. O cenário de evento selecionado confere POST e corpo do relatório. As expectativas antigas de placeholder e retorno da aba BI foram alinhadas ao título e estado vazio reais e ao retorno pela aba Home. Os dois cenários, autorização, restauração, logout, evento selecionado e `finally { app.dispose(); }` foram preservados. A integração de exportação nativa continua coberta pelos casos próprios já existentes, sem abrir filesystem ou share sheet neste harness.

### F-R03 — Evidências e limite da conclusão estática

Os logs completos da F01 contêm oito falhas `test failed` no nível do arquivo. O diagnóstico isolado reproduz seis casos aprovados seguidos de falha do arquivo; a seleção TAP do caso DI retorna `ERR_TEST_FAILURE`, exit 1, sem exceção causal. Não são oito assertions individuais comprovadamente reprovadas.

| Arquivo em `backend/test/unit` | Casos aprovados na ADMIN-08.F ausentes da saída aprovada F01 |
|---|---:|
| admin-close-http.test.ts | 2 |
| admin-schedule-http.test.ts | 2 |
| evaluation-read-http.test.ts | 2 |
| experience-queue-control-http.test.ts | 20 |
| experiences-http.test.ts | 2 |
| participant-queue-http.test.ts | 3 |
| queue-entry-di.test.ts | 1 |
| staff-queries-http.test.ts | 2 |
| Total | 34 |

A comparação nominal com `%TEMP%\ArenaGO-ADMIN08F-20261203\backend-full.log` identifica exatamente 34 nomes históricos ausentes entre os aprovados da F01. Os 1.448 aprovados atuais equivalem a 1.414 históricos mais 34 novos. O runner adicionou oito registros de arquivos falhos: 1.448 + 8 = 1.456. A referência de cobertura completa continua 1.448 + 34 = **1.482 casos**, sujeita à confirmação na revalidação. Os wrappers não demonstram execução dos 34 casos ausentes. Os testes parametrizados de experience-queue-control explicam seus 20 casos; não se deve contar somente declarações literais.

Há uma divergência comprovada de preparação: o comando F01 não define os TTLs explícitos exigidos pelos providers (nem registra os valores herdados). `parseOperationIdempotencyTtl` rejeita ausência; `EvaluationWriteIdempotencyPolicy` é instanciado por `EventsModule`, também alcançado por `AdminEventsModule` através de `ParticipationsModule`. Vários testes antigos definem somente Staff/Participante/Admin; `admin-configuration-http`, que passou, também define Evaluation. `experience-queue-control-http` exige Staff já no primeiro `before`. Os módulos e políticas anteriores não foram alterados nesta correção. O inventário e o log antigos da ADMIN-08 comprovam aprovação, mas não registram configuração completa de ambiente: não se pode reconstruir seus valores ou afirmar igualdade ambiental.

Na versão instalada do Nest 12.1.3, `ExceptionsZone` usa `process.exit(1)` por padrão; `NestFactory` só repropaga o erro de inicialização quando `abortOnError:false`. Com `logger:false`, a exceção pode ficar invisível. Isso explica um mecanismo possível para falhas genéricas e interrupção dos arquivos, mas os logs não comprovam qual provider lançou a primeira exceção em cada arquivo. **A causa das oito falhas permanece pendente de diagnóstico dirigido**, com TTLs sintéticos completos. Não foram alterados testes antigos ou produção backend além do CSV para acomodar essa hipótese.

### Revalidação recomendada — Luna Medium

Usar PowerShell dedicado, sem transcript de ambiente ou credenciais. Não repetir `npm ci`. Primeiro executar ambos os typechecks e os dois cenários frontend afetados; depois a regressão frontend completa. Antes do backend, preencher todas as configurações técnicas sintéticas. Os comandos abaixo são preparação para a Luna; **não foram executados na F-R1**.

```powershell
Set-Location 'C:\DoJob\ProgramacaoMobile\backend'
$env:NODE_ENV = 'test'
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:EVENT_CLOSURE_JOB_TEST_ENABLED = 'false'
foreach ($infraName in @('DATABASE_DIRECT_URL','EVENTS_TEST_DATABASE_URL','DATABASE_CA_CERT',
  'RESEND_API_KEY','RESEND_FROM','RESEND_TEST_RECIPIENT','EMAIL_VERIFICATION_CONFIRMATION_URL',
  'TOTP_ENCRYPTION_KEY','TOTP_RECOVERY_HMAC_KEY','NODE_OPTIONS','NODE_PATH',
  'EXPO_PUBLIC_API_BASE_URL','EXPO_PUBLIC_API_URL')) {
  Remove-Item "Env:$infraName" -ErrorAction SilentlyContinue
}
$env:DATABASE_URL = 'postgresql://unused:unused@127.0.0.1:1/arenago_unit_test'
$env:JWT_SECRET = 'ADMIN11_TEST_JWT_SECRET_SYNTHETIC_2026'
$env:JWT_TEMP_SECRET = 'ADMIN11_TEST_TEMP_JWT_SECRET_SYNTHETIC_2026'
foreach ($infraName in @('ADMIN_IDEMPOTENCY_TTL_SECONDS','STAFF_IDEMPOTENCY_TTL_SECONDS',
  'PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS','EVALUATION_IDEMPOTENCY_TTL_SECONDS')) {
  Set-Item "Env:$infraName" '60'
}
npm.cmd run typecheck:test
# Registrar exit code independentemente da etapa seguinte.
node node_modules/typescript/bin/tsc --noEmit --incremental false -p tsconfig.json
Set-Location '..\app'
node --test --test-name-pattern='Admin: restauração válida|Admin: painel real retorna' tests/roleRoutingIntegration.test.cjs
# Com os dois cenários corrigidos aprovados, executar npm.cmd test uma vez.
```

Para capturar a exceção original dos oito arquivos sem editar os testes ou ocultar `process.exit`, preparar o preload diagnóstico abaixo fora do repositório. Ele força somente a repropagação da exceção do Nest e recusa qualquer conexão SQL física. A execução deve continuar limitada aos oito arquivos, com TAP integral, stdout e stderr juntos e exit code próprio. Não usar esse preload como substituto da aprovação do comando oficial; ele serve apenas ao diagnóstico. Nenhum valor de ambiente ou argumento é registrado. O sanitizador retira URLs e e-mails das mensagens. As opções `logger:false` dos testes continuam vigentes.

```powershell
Set-Location 'C:\DoJob\ProgramacaoMobile\backend'
$infraDiagnostic = Join-Path $env:TEMP ('ArenaGO-ADMIN11-FR1-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $infraDiagnostic | Out-Null
$infraPreload = Join-Path $infraDiagnostic 'nest-diagnostic.mjs'
@'
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const localRequire = createRequire(process.cwd() + '/package.json');
const { NestFactory } = await import(pathToFileURL(localRequire.resolve('@nestjs/core')).href);
const { Pool } = localRequire('pg');
Pool.prototype.connect = function () { throw new Error('DIAGNOSTIC_SQL_CONNECTION_REFUSED'); };
Pool.prototype.query = function () { throw new Error('DIAGNOSTIC_SQL_QUERY_REFUSED'); };
const originalCreate = NestFactory.create.bind(NestFactory);
const sanitize = value => String(value).replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[URL]')
  .replace(/\b[^\s@]+@[^\s@]+\b/g, '[EMAIL]');
NestFactory.create = async (moduleType, options = {}) => {
  process.stderr.write('DIAGNOSTIC Nest create ' + moduleType.name + '\n');
  try { return await originalCreate(moduleType, { ...options, abortOnError: false }); }
  catch (error) {
    process.stderr.write('DIAGNOSTIC exception ' + sanitize(error?.stack ?? error) + '\n');
    throw error;
  }
};
process.on('exit', code => process.stderr.write('DIAGNOSTIC exit=' + code + '\n'));
'@ | Set-Content -LiteralPath $infraPreload -Encoding UTF8
$infraFiles = @('admin-close-http','admin-schedule-http','evaluation-read-http',
  'experience-queue-control-http','experiences-http','participant-queue-http',
  'queue-entry-di','staff-queries-http') | ForEach-Object { "test/unit/$_.test.ts" }
# A configuração sintética completa do bloco anterior é obrigatória.
node --import $infraPreload --import tsx --test --test-concurrency=1 --test-reporter=tap @infraFiles 2>&1 |
  Tee-Object -FilePath (Join-Path $infraDiagnostic 'backend-directed.tap.log')
$infraExit = $LASTEXITCODE
"Exit=$infraExit; evidência=$infraDiagnostic"
```

Se os oito arquivos passarem com a configuração completa, executar o backend oficial `npm.cmd test` uma vez, sem preload, e conferir os 1.482 casos efetivos. Se falharem, preservar a exceção original e escalar somente sua causa comprovada. Resultados dos diagnósticos dirigidos não devem ser somados aos totais completos. Não reexecutar campanhas físicas.

A F-R1 manteve as decisões D01–D25 e E01–E06. A entrega foi inspecionada estaticamente e liberada para a campanha dirigida.

### Aprovações anteriores ao refinamento G-R1

- F01-R1 aprovada com 1.482/1.482 no backend, 1.415/1.415 no frontend e dois typechecks com exit 0. As suítes completas tiveram zero falhas, skips, cancelamentos e TODOs. Evidência em `%LOCALAPPDATA%\ArenaGO\qa-evidence\ADMIN_11_F01_R1\20261203-152638`.
- F02 aprovada com 1/1 na integração dirigida, preflight e postflight aprovados e comparação íntegra dos dados e da estrutura pública. Evidência em `%LOCALAPPDATA%\ArenaGO\qa-evidence\ADMIN_11_F02\20261203-182102-647b1089dda04e8ab7c5c8ef1f97715c`. A 0009 é da ADMIN-08. Sua aplicação local e na Neon foi confirmada pelo responsável.

## ADMIN-11.G-R1 — Refinamento mobile do BI Geral

A visão geral exibe as três primeiras experiências por atendimentos concluídos, com nome, contagem, percentual sobre as conclusões de todo o conjunto e barra horizontal abaixo dos valores. O ranking completo abre em tela própria, em páginas de 30. A escolha de um item abre seu detalhe dentro do mesmo BI. O acesso usa tipo e UUID e o retorno preserva os filtros. As avaliações do conjunto, as durações A/B e o perfil também têm vistas dedicadas. Os dados das vistas continuam vinculados à sessão, aos filtros, ao foco e ao retorno ao primeiro plano.

O modelo global da ADMIN-08 consolida as experiências vinculadas pelo UUID do catálogo, com o nome oficial ainda conhecido para modelos arquivados. Cada experiência personalizada conserva seu UUID e evento de origem. Nomes e estações não participam da chave do grupo. Só itens com conclusão aparecem no ranking. Para cada item classificado, a visão geral retorna também `byEvent`, com uma linha por evento selecionado onde o item esteve presente, inclusive presenças sem atendimento concluído. A tela mostra a quantidade de eventos presentes, o total de conclusões e a distribuição por evento. As barras do detalhe usam o total da própria experiência, enquanto as barras do ranking usam todas as conclusões dos eventos selecionados. A comparação conserva os rankings locais.

A nota pertence à participação inteira, que pode incluir várias experiências. Por isso, a contagem e a média de avaliações permanecem no escopo por evento ou conjunto. A sessão de atendimento registra chamada e resolução, mas não possui um instante de início efetivo. A diferença entre esses instantes não foi apresentada como tempo de atendimento. Nenhum indicador A/B foi reaproveitado como duração de uma experiência.

O relatório geral acrescenta `audienceDetails` com faixa etária, gênero, escolaridade, jogos curados, conhecimento e interesse no mercado de games. A interface agrupa as dimensões em Dados demográficos, Jogos selecionados e Mercado de games. Cada dimensão divulga sua base válida, contagens e percentuais ou o motivo de indisponibilidade. A consulta continua partindo da primeira entrada efetiva por pessoa. Usa as categorias oficiais e preserva os critérios de compatibilidade do questionário e multisseleção de jogos. A idade permanece indisponível quando não foi capturada. Gênero livre, nomes livres de jogos, respostas brutas e identificadores pessoais ficam fora do agregado. A política administrativa de pequenos grupos mantém o risco de inferência, inclusive para menores.

Os campos adicionados são aditivos no relatório geral. O BI individual e o histórico mantêm o contrato anterior. PDF e CSV incluem as novas dimensões e suas bases válidas, mantendo o ranking consolidado e as proteções de exportação existentes. A distribuição por experiência é apresentada no detalhe do aplicativo. O volume adicional é limitado aos itens classificados e aos eventos selecionados. A latência sob volume real continua pendente de medição.

### Complementação do escopo principal

- Os cards de evolução, ranking, avaliações, perfil e duração usam **Ver mais** no cabeçalho, com nome acessível específico e área de toque de 48 dp. O dashboard conserva período, seleção, modo e resultados ao retornar dos detalhes. O resumo restaura a posição vertical e a posição horizontal do gráfico de evolução. O ranking abre cada página no topo e restaura a posição da página ao voltar de uma experiência.
- A evolução ganhou tela própria com nomes completos, datas civis e contagens de entradas efetivas, incluindo reentradas. O gráfico conserva rolagem horizontal localizada e reserva espaço para valores e pontos. Os nomes ficam limitados a duas linhas. As datas incluem o ano quando a forma abreviada é ambígua.
- A visão geral mantém o Top 3 e usa a largura do card para nome, valores e barra. Origens aparecem de forma compacta quando há homônimos. A origem completa continua no ranking detalhado dos personalizados. O detalhe por experiência distingue eventos de mesmo nome pela data completa e, se necessário, pelo UUID.
- Avaliações ganharam escala visual da média no resumo e distribuição de uma a cinco estrelas no detalhe. O perfil apresenta a maior categoria de idade e gênero, incluindo indicação de empate. O detalhe distingue dimensão ausente de ausência de histórico. Os indicadores de duração A e B continuam em tela própria, com a população elegível de cada métrica.
- Na comparação, tabela, gráfico e ranking local usam a mesma numeração por evento. A tabela e o gráfico oferecem rolagem horizontal própria, com dimensões que consideram a escala de fonte. A contagem e o percentual dos cards usam formatação pt-BR. A avaliação física da legibilidade em 320, 360, 390 e 430 dp, com nomes longos, fontes ampliadas e retorno da rolagem, permanece pendente no Expo.
- Esta complementação é de interface. O backend que já sustentava agrupamento, distribuição, dimensões e exportações foi preservado, assim como autenticação, fórmulas, elegibilidade e contratos.

Regressões preservadas para Top 3, retorno ao BI, homônimos, grupos recolhíveis, denominadores e indisponibilidade. O caso PostgreSQL preparado no complemento cobre modelo arquivado com presença sem conclusão, personalizados distintos, primeira entrada efetiva e novas dimensões. Foram acrescentados três cenários frontend para evolução e avaliações com período e rolagem preservados, paginação e retorno ao ranking e comparação de eventos homônimos com fonte ampliada. Os testes, typechecks e a integração da G-R1 seguem pendentes.

A validação direcionada deve usar Luna Medium. Em `app`, executar `node --test tests/adminGeneralBi.test.cjs tests/adminNavigation.test.cjs tests/roleRoutingIntegration.test.cjs`. Em `backend`, executar os dois typechecks oficiais e `node --import tsx --test test/unit/admin-general-bi.test.ts test/unit/admin-general-bi-http.test.ts test/unit/admin-audience.test.ts` no ambiente sintético da F01-R1. A campanha física já prevista depende de autorização e deve usar o banco dedicado. O patch cumulativo representa 27 arquivos, além da própria evidência.

## ADMIN-11.G-R2 — Cabeçalho das abas administrativas

Home, Histórico e BI renderizam o mesmo cabeçalho de abas em `AdminLiveScreen`. A logo ArenaGO utilizada na Home fica à esquerda e o botão **Sair da conta** à direita. As três abas compartilham as dimensões, margens, alinhamento e tratamento da safe area. O selo ADMIN foi retirado da aba BI. O botão reutiliza o logout atual com a verificação de identidade da sessão. Os cabeçalhos internos preservam os controles de retorno. Os títulos, subtítulos e refinamentos da G-R1 permanecem como entregues.

O Histórico deixou de renderizar o botão **Atualizar histórico**. A leitura ao recuperar o foco continua atualizando as páginas já carregadas. Busca, filtros, paginação, gesto de atualização e recuperação de falhas continuam no fluxo existente.

Regressões preparadas para equivalência do cabeçalho nas três abas, logout no Histórico e no BI, atualização do Histórico por foco e gesto e ausência do botão removido. A revisão independente e a validação permanecem consolidadas com a G-R1. Para a validação frontend com Luna Medium, acrescentar `tests/adminHistory.test.cjs` e `tests/adminRealEvents.test.cjs` ao comando direcionado da G-R1. As verificações desta rodada são estáticas. O patch cumulativo representa 31 arquivos, além da própria evidência.

### Ajuste final de cabeçalhos e permanência

O responsável considerou satisfatória a homologação manual da G-R1 no iPhone. Neste ajuste, os rótulos superiores genéricos “ÁREA ADMINISTRATIVA” e “BUSINESS INTELLIGENCE” saíram junto com o espaço ocupado. As legendas que dão contexto ao evento continuam nas respectivas telas. Os detalhes do BI Geral abertos por **Ver mais** mantêm logo e retorno e dispensam o selo ADMIN. O padrão de logo e logout das três abas e a atualização do Histórico por foco e gesto foram preservados.

**Tempo de permanência** tem dois cards com ícones, tempo médio, base própria e descrição. O primeiro mede a entrada na Arena até a conclusão do último atendimento. O segundo mede a entrada até a saída voluntária. A interface mantém “Sem população elegível” quando aplicável. Os campos `durationA` e `durationB`, suas fórmulas e o significado das métricas continuam os mesmos.

### Faixa etária na entrada efetiva

O questionário valida e grava a data de nascimento civil em `profiles.birth_date` (tipo PostgreSQL `date`). O ingresso direto já gravava somente a categoria no snapshot, usando o mesmo instante de `arena_entered_at` e o fuso do evento. Foi confirmada uma falha na fila externa. O snapshot calculava a idade na criação da participação em espera e nenhum dos caminhos para entrada posterior completava ou corrigia essa idade. Isso permitia usar a categoria de antes de um aniversário e deixava snapshots pendentes antigos sem faixa após a entrada.

Novas participações em espera começam com `age_band_at_event` nulo. A confirmação de chamada pelo Staff e a liberação pela desativação da fila gravam a categoria na mesma transação da entrada, usando a data civil de `arena_entered_at` no fuso do evento e a data de nascimento do perfil naquele momento. Os dois caminhos escrevem apenas nos snapshots das participações que acabam de entrar e que ainda têm a faixa nula. Categorias já gravadas permanecem preservadas, inclusive em pendências legadas que já tinham valor. Ausência, remoção, replay e alterações posteriores do perfil não escrevem a faixa. As categorias oficiais continuam `under_18`, `18_24`, `25_34` e `35_plus`, com aniversário de 29/02 completado em 01/03 em ano não bissexto. Nenhuma data de nascimento é copiada ao snapshot.

A leitura dos dois BIs continua usando somente `age_band_at_event` da primeira entrada efetiva por pessoa no escopo consultado. O BI Geral aplica essa seleção ao conjunto de eventos. Valores ausentes ou fora das categorias ficam fora do denominador etário. A compatibilidade do questionário se aplica às dimensões dependentes das respostas, enquanto a faixa vem do campo histórico próprio. A consolidação do diagnóstico somente leitura, apresentada ao final desta seção, confirma faixa histórica nula nos cinco casos observados na Neon. O defeito confirmado da fila não prova a origem dos cinco registros. As projeções HTTP e a política de divulgação foram preservadas. A correção não requer migration ou backfill.

A consulta abaixo foi preparada para o diagnóstico somente leitura, concluído pelo responsável conforme os resultados consolidados ao final desta seção. Ela usa os UUIDs do mesmo conjunto de eventos mostrado pelo BI em `$1::uuid[]`. Para o BI individual, o escopo tem um único evento. O resultado agregado diferencia snapshot faltante, campo nulo e categoria não reconhecida e permite comparar os instantes de entrada com a versão implantada, sem retornar dados pessoais. Eventual execução posterior continua dependendo de sessão autorizada `READ ONLY`.

```sql
WITH first_entry AS (
  SELECT DISTINCT ON (p.user_id) p.id, p.arena_entered_at
  FROM participations p
  WHERE p.event_id = ANY($1::uuid[]) AND p.arena_entered_at IS NOT NULL
  ORDER BY p.user_id, p.arena_entered_at, p.id
), classified AS (
  SELECT f.arena_entered_at, CASE
    WHEN s.participation_id IS NULL THEN 'snapshot_ausente'
    WHEN s.age_band_at_event IS NULL THEN 'faixa_nula'
    WHEN s.age_band_at_event IN ('under_18', '18_24', '25_34', '35_plus') THEN 'faixa_valida'
    ELSE 'categoria_desconhecida'
  END AS estado
  FROM first_entry f LEFT JOIN participation_profile_snapshots s ON s.participation_id = f.id
)
SELECT estado, count(*) AS pessoas, min(arena_entered_at) AS primeira_entrada,
       max(arena_entered_at) AS ultima_entrada
FROM classified
GROUP BY estado
ORDER BY estado;
```

Regressões preparadas para os cabeçalhos e os dois cards com bases independentes. Os testes backend foram ajustados para cobrir ingresso direto, fila sem faixa antes da entrada, gravação somente na confirmação ou liberação, rollback em falha de captura e preservação da primeira faixa após edição do perfil e reingresso. As integrações de criação e fila externa verificam a liberação real e a preservação dos demais dados dos snapshots. Os testes e a validação visual deste ajuste final permanecem pendentes. O diagnóstico somente leitura da Neon foi concluído pelo responsável, conforme a consolidação abaixo. O patch cumulativo passa a 39 arquivos, além da própria evidência.

### Ajustes após aprovação visual da organização do BI

O responsável aprovou a organização geral, os cards compactos, os gráficos, o ranking e as telas de detalhamento. A conferência estática desta rodada confirmou a remoção dos rótulos genéricos e seu espaço, a ausência de selo ADMIN nos detalhes abertos por **Ver mais**, a presença da logo e do retorno e a remoção do botão de atualização do Histórico. A tela **Tempo de permanência** já apresenta os dois cards pedidos, com médias, populações e descrições independentes e a observação sobre registros válidos. Esses itens foram aproveitados como implementados.

A Home ainda usava margens de 10/22 dp na descrição e mais 16 dp antes do primeiro card. As três abas agora usam as margens compactas do Histórico, de 4/8 dp. O primeiro card da Home passa a ter margem superior zero. Tipografia, safe areas, títulos, descrições e organização do cabeçalho permanecem os mesmos. A regressão do cabeçalho foi ampliada para conferir também os estilos de título e descrição entre as três abas e a ausência da margem adicional do primeiro card.

**Investigação etária somente leitura de código.** A origem da data é o questionário de perfil, que valida a data civil e a grava como `profiles.birth_date`, tipo `date`. O snapshot possui apenas `age_band_at_event`, sem data de nascimento. No working tree atual, o ingresso direto calcula a categoria a partir do instante autoritativo da entrada e do fuso do evento. A correção prospectiva preparada na rodada anterior deixa a faixa nula na fila e a completa na confirmação pelo Staff ou na liberação da fila. Ela continua pendente de revisão e validação. O mecanismo de captura e seus testes permaneceram idênticos nesta rodada.

Os BIs individual e geral consultam o snapshot da primeira entrada efetiva por pessoa, com denominador etário independente. A incompatibilidade de versões do questionário não bloqueia a dimensão etária, que utiliza seu campo histórico. Gênero disponível com idade indisponível indica ausência de categorias etárias reconhecidas na população selecionada. As hipóteses de snapshot ausente, faixa nula ou categoria inválida foram submetidas ao diagnóstico somente leitura do responsável. O resultado confirmado foi faixa nula nos cinco snapshots da primeira entrada. A seleção da primeira entrada também conserva essa ausência quando uma reentrada posterior tem snapshot preenchido. A versão de backend responsável pela gravação original e a causa histórica exata do não preenchimento continuam sem comprovação.

O defeito histórico de calcular a faixa ao entrar na fila externa foi tratado pela alteração prospectiva já presente, ainda sem aprovação automatizada. O encaminhamento funcional é revisar e validar essa alteração existente. A classificação dos registros observados foi confirmada pelo responsável. Categorias históricas ausentes continuam indisponíveis. Esta rodada não altera captura, agregações, contratos, regras de negócio ou dados.

Foram realizadas inspeções estáticas, conferência sintática, UTF-8, whitespace e correspondência do patch com o working tree, incluindo sua reversão. Testes e typechecks desta revisão permanecem pendentes para a campanha consolidada com Luna Medium. A contagem cumulativa continua em 39 arquivos, além do patch.

### Consolidação do diagnóstico etário na Neon e entrega para revisão

O responsável informou a conclusão do diagnóstico somente leitura no banco `arenago_develop_test`, na Neon. Os resultados abaixo são evidência de execução manual do responsável. O Codex incorporou os resultados e inspecionou o código nesta rodada.

| Escopo | Resultado confirmado |
|---|---|
| Eventos encerrados nos últimos 90 dias | 4 |
| Entradas efetivas nesse conjunto | 36 |
| Pessoas únicas no conjunto | 5 |
| Primeiras entradas efetivas com snapshot | 5 de 5 |
| Faixas nulas nessas primeiras entradas | 5 de 5 |
| Categorias inválidas nessas primeiras entradas | 0 |
| Pessoas desse conjunto com `birth_date` no cadastro atual | 5 de 5 |
| Snapshots no banco inteiro | 43 |
| Snapshots com faixa nula no banco inteiro | 40 |
| Snapshots com categoria válida no banco inteiro | 3 |

O denominador etário válido do conjunto consultado é zero. Por isso, a indisponibilidade apresentada pelo BI é coerente com os dados históricos. Os 36 ingressos não equivalem a 36 pessoas. A existência atual de data de nascimento para as cinco pessoas não permite preencher retroativamente sua faixa histórica. As três categorias válidas no banco inteiro não substituem os snapshots das primeiras entradas do conjunto. A consulta etária não depende de compatibilidade de versões do questionário.

A conferência estática da correção prospectiva já preparada cobriu todos os caminhos oficiais de entrada.

| Caminho | Captura conferida |
|---|---|
| Ingresso direto | `createParticipation` grava `arena_entered_at` e calcula a categoria com o mesmo `decision.iso`, a data civil de nascimento e `event.timezone`. A participação e o snapshot pertencem à mesma transação. |
| Entrada pela confirmação de chamada Staff | `StaffEntryCallService.execute('confirm')` copia o instante decisivo de `resolved_at` para `arena_entered_at` e chama `captureDeferredEntryAgeBands` na mesma transação. |
| Entrada pela desativação da fila | `setExternalQueueEnabledWithTx` retorna os UUIDs efetivamente liberados e completa a faixa desses snapshots na mesma transação. O cálculo lê a data civil de `arena_entered_at AT TIME ZONE e.timezone`. |

Os limites de 18, 25 e 35 anos conservam as categorias oficiais. O ingresso direto compara aniversário e data civil do evento. Na entrada diferida, o SQL calcula anos completos entre as datas civis. As duas formas mantêm a regra de 29/02 completar idade em 01/03 nos anos não bissextos. A gravação armazena somente a categoria. Os snapshots novos em espera começam sem faixa, e a conclusão da captura fica restrita à entrada efetiva. O helper limita a escrita aos UUIDs recém-admitidos com campo nulo. Faixas já capturadas e snapshots de participações anteriores permanecem preservados. Replays e alterações posteriores do perfil não recalculam o histórico.

Os contratos do BI individual e Geral permanecem os mesmos. Ambos usam a faixa do snapshot e preservam a primeira entrada efetiva por pessoa, com desempate por UUID. O BI Geral mantém essa seleção dentro do conjunto de eventos escolhido.

A implementação prospectiva está completa na inspeção estática dos caminhos conferidos e segue pronta para revisão independente. Sua execução automatizada e comprovação física continuam pendentes para a campanha autorizada de validação. Esta consolidação atualiza somente o relatório e o patch cumulativo. Código, testes, migrations e dados históricos foram preservados. O patch continua representando 39 arquivos, além da própria evidência.

## ADMIN-11.G-R3 — Correções da revisão independente

A revisão consolidada da Astra registrou zero P0, um P1, dois P2 e um P3. A G-R3 trata os quatro achados e preserva as aprovações F01-R1 e F02 como evidência anterior a estas alterações.

| Achado | Resolução e cobertura preparada |
|---|---|
| R01 · P1 | A confirmação Staff e a liberação adquirem `FOR SHARE` sobre as linhas dos usuários a admitir antes de consultar o relógio. O lock persiste até o fim da transação e serializa a leitura de `profiles.birth_date` com a edição do questionário, que adquire `users FOR UPDATE` antes de escrever o perfil. A entrada usa uma consulta posterior ao lock para observar uma edição já confirmada. |
| R02 · P2 | A fixture administrativa E08.6 devolve três UUIDs por `RETURNING` e verifica a passagem desses mesmos UUIDs à captura antes da auditoria. A expectativa de três liberações foi mantida. |
| R03 · P2 | A matriz SQL cobre valores imediatamente abaixo e nos limites de 18, 25 e 35 anos, 29/02, mudança de data civil entre São Paulo e UTC, data futura, infinito e preservação de faixa já preenchida. Quatro casos da STAFF-05 exercitam confirmação e liberação nas duas ordens de edição e entrada. Verificam o bloqueador real por PID, a faixa persistida, a ordem temporal, o replay e a preservação de uma faixa previamente gravada no lote. A edição sintética usa o mesmo protocolo `users FOR UPDATE → profiles` do questionário. |
| R04 · P3 | O ranking completo, o Top 3 e o detalhe usam o UUID da experiência para desempatar personalizadas homônimas no mesmo evento. O ranking de cada evento na comparação também distingue nomes iguais. No ranking navegável o UUID aparece no nome acessível. A regressão exercita a distinção visual e a abertura dos dois detalhes por UUID, além de verificar que um item sem colisão dispensa identificação extra. |

A ordem da liberação é evento → participações em UUID crescente → autorização e reserva do chamador → usuários liberados em UUID crescente. A confirmação conserva evento → participações → chamadas → autorização e reserva → usuário chamado. Os locks acrescentados são compartilhados, compatíveis entre si e com os locks de leitura que a autorização já mantém no usuário do ator. Assim, o ator pode figurar no próprio lote sem promoção de lock. O questionário mantém seu lock exclusivo no usuário e não solicita lock de evento. O ingresso direto mantém evento → usuário com lock exclusivo antes de consultar o perfil. Os replays retornam antes dos locks adicionais. A captura mantém o mesmo `arena_entered_at`, a mesma transação e a condição de faixa nula.

### Validação direcionada e destinos físicos

O Codex inspecionou os caminhos e as fixtures nesta rodada. Testes, typechecks e provas PostgreSQL continuam pendentes. A validação automatizada utiliza Luna Medium. A prova física exige autorização específica e confirmação dos destinos, roles, migrations e isolamento antes de qualquer fixture.

| Banco local | Suítes e guardas |
|---|---|
| `127.0.0.1:55432/arenago_staff_homolog_20261111` | `staff05-concurrency.integration.test.ts`. Exige `NODE_ENV=test`, `STAFF05_POSTGRES_CONCURRENCY_TEST=authorized-local` e três URLs idênticas, sem parâmetros ou fragmento. A guarda específica permite esse banco e o preflight confere banco, porta e `external_entry_calls` da 0008. Confirmar previamente no PostgreSQL o host, a role dedicada e as migrations do checkout. O banco deve ser descartável. A suíte preserva eventos sintéticos que têm histórico imutável de chamadas. |
| `127.0.0.1:55432/arenago_events_test` | `external-queue.integration.test.ts` aplica `assertSafeTestDatabase` e exige que todas as URLs apontem exatamente para esse destino. A guarda legada dessa suíte confere as URLs. Confirmar previamente por SQL a identidade, role e migrations. `admin-external-queue-http.integration.test.ts` usa `adminEventOperationsTestHooks`, que exige `NODE_ENV=test`, scheduler desativado, três URLs idênticas com credenciais explícitas e sem parâmetros, role restrita, schema e os nove hashes do checkout em preflight somente leitura, além de tabelas de fixtures desocupadas. |
| `127.0.0.1:55432/arenago_roles_test` | `participations-creation.integration.test.ts` conserva a prova de ingresso e histórico. Usa `assertAdminRoleManagementTestDatabaseUrls` e `startAdminRoleManagementAfterPreflight`. Exige `NODE_ENV=test`, três URLs idênticas com credenciais explícitas, sem query ou fragmento, identidade e role restrita `arenago_roles_test`, tabelas, journal de migrations compatível e ausência de concessões Admin preexistentes. |

As três URLs são `DATABASE_URL`, `DATABASE_DIRECT_URL` e `EVENTS_TEST_DATABASE_URL`. A matriz SQL da G-R3 integra a suíte de fila externa e usa somente as fixtures próprias. Os quatro casos adicionados à STAFF-05 podem ser selecionados pelo nome `ADMIN-11.G-R3 STAFF-05` quando a campanha for limitada a estes achados. O destino Neon do diagnóstico não integra esta campanha. A execução não requer migrations, seeds ou backfill.

Na validação pontual, executar os dois typechecks oficiais do backend e as suítes unitárias `admin-external-queue.test.ts`, `external-queue.test.ts`, `staff-entry.test.ts`, `staff-entry-call.test.ts`, `staff-entry-http.test.ts`, `staff-call-publication.test.ts` e `admin-audience.test.ts`. No aplicativo, executar `adminGeneralBi.test.cjs`. O patch cumulativo representa 41 arquivos, além da própria evidência.

### ADMIN-11.G-R3.1 — Prova do instante decisivo

Nos dois cenários com edição antes da entrada, a confirmação Staff e a liberação em lote são iniciadas enquanto a edição mantém `FOR UPDATE` na linha do usuário. A fixture aguarda a confirmação do bloqueio pelos PIDs e só então grava `profiles.updated_at` e confirma a edição. Após concluir a entrada, as assertions existentes exigem `arena_entered_at >= updated_at`, a faixa do perfil editado e a preservação do snapshot no replay. Assim, um instante de entrada fixado antes da espera produz falha na comparação temporal.

Foram conferidas a sintaxe TypeScript e a integridade do patch cumulativo de 41 arquivos. A execução da prova física segue pendente da campanha autorizada.

### ADMIN-11.G-FINAL-R1 — Assertion da falha na captura etária

O Codex executou a campanha dirigida autorizada da G-FINAL sobre o patch de 41 arquivos com SHA-256 `9CBA8CD0101DF18854052FF5C9919E534F9836A114E533CFC7E2304FECC3293D`. Os dois typechecks passaram com código 0, assim como os 172 testes de frontend. O backend teve 124 aprovações em 125 testes e código 1. Não houve skips, TODOs ou cancelamentos. Os logs e os manifestos de integridade da campanha estão em `%LOCALAPPDATA%/ArenaGO/qa-evidence/ADMIN_11_G_FINAL`.

O único teste reprovado foi E05, em `backend/test/unit/external-queue.test.ts`. O Drizzle encapsula a falha injetada em `Failed query` e mantém a exceção original em `cause`. A assertion percorre a cadeia iniciada em `cause` e exige a mensagem exata da falha de captura. A verificação de rollback e as outras assertions do cenário foram preservadas.

A R1 passou por inspeção estática. A revalidação focada com o ambiente sintético da G-FINAL passou em 6/6, com exit code 0, e aprovou E05. O arquivo cumulativo continua representando 41 arquivos.

### Ajuste visual da Home administrativa

A Home exibe os cards **Gerenciar eventos**, **Usuários e permissões** e **Acesso restrito**. A retirada dos cards **Histórico de eventos** e **Visão geral**, de seus indicadores **Em breve** e da linha que os acomodava reduz a altura do conteúdo. **Histórico** e **BI** continuam acessíveis pela barra inferior. O cabeçalho e o espaçamento compacto foram mantidos. A área de conteúdo permite rolagem quando a altura da tela ou a escala de fonte exigir.

A regressão da Home verifica a ausência dos cards retirados, a presença de um único indicador **Em breve** no conteúdo, o aviso de acesso restrito dentro da área rolável e a ação de sair da conta. A revalidação focada passou em 135/135. O responsável aprovou a apresentação final da Home no Expo.

### Tempo de permanência no BI Geral

O card do dashboard exibe as médias consolidadas **Até o último atendimento** e **Até a saída voluntária**, com suas respectivas bases e o link **Ver mais**. A tela de detalhe mantém os dois cards consolidados e lista **Permanência por evento**, com nome, data local, médias e bases dos eventos do relatório filtrado. Uma base vazia é exibida como **Indisponível**. Uma duração válida de zero é exibida como **0min**.

A resposta de visão geral agora inclui `durationA` e `durationB` em cada item de `events`, com o mesmo formato dos valores consolidados, `meanSeconds` e `population`. A consulta usa o mesmo conjunto de eventos selecionados e as duas populações já elegíveis. Calcula cada média consolidada diretamente sobre as participações válidas e agrupa essas mesmas linhas por evento para o detalhe, dentro do snapshot somente leitura existente. O aplicativo aceita relatórios anteriores sem o par por evento e sinaliza que a base por evento não foi informada. Os contratos de descoberta, comparação e BI individual permanecem como antes. PDF e CSV continuam exportando as médias e bases consolidadas no formato atual. O detalhe por evento é exibido no aplicativo.

As regressões preparadas verificam o dashboard e o detalhe, filtros de período e seleção, base vazia, zero válido, denominadores independentes, a resposta HTTP e o cálculo SQL com volumes diferentes por evento. A validação posterior deve cobrir `adminGeneralBi.test.cjs` no aplicativo e `admin-general-bi.test.ts` e `admin-general-bi-http.test.ts` no backend. Os 26 casos da campanha física consolidada pertencem à versão anterior a este refinamento. A prova SQL ampliada em `admin-general-bi.integration.test.ts` foi aprovada posteriormente em execução manual autorizada.

### Reforços de cobertura da G-R4

A revisão independente aprovou a G-R4 e registrou dois achados P3 de cobertura. A fixture SQL agora inclui uma segunda saída voluntária válida no primeiro evento. A prova exige 1.350 segundos para duas participações nesse evento, 600 segundos para uma no segundo e 1.100 segundos para três no consolidado. A média simples entre os dois eventos seria 975 segundos.

A regressão de exportação usa dois eventos com médias e bases diferentes. PDF e CSV devem conter exatamente quatro linhas de permanência, com as duas médias e suas bases consolidadas. O teste também altera as médias e bases por evento com os totais consolidados fixos e exige arquivos idênticos nos dois formatos. O reforço de exportação passou na validação dirigida. A prova SQL com as bases ponderadas (P3.1) foi aprovada na revalidação física registrada abaixo.

### Correção da regressão frontend de permanência

Na validação dirigida da G-R4, os dois typechecks do backend e os 34 testes unitários e HTTP passaram. No aplicativo, 17 de 18 testes passaram. A falha ocorreu na busca pelo card de permanência. O `textOf` do harness não inclui, no texto do `View` pai, a saída dos componentes funcionais filhos.

A regressão consulta os nós `Text` renderizados dentro de cada card ou linha de evento. No dashboard, verifica o título, as médias e as respectivas bases e abre o detalhe pelo link **Ver mais** do próprio card. No detalhe, verifica os dois cards consolidados, além do nome, da data, das médias e das bases de cada evento. A seleção de período e evento continua verificada na requisição e na tela, incluindo a exclusão dos demais eventos e a distinção entre `0min` e **Indisponível**. A correção passou por inspeção estática e pela checagem de sintaxe. A revalidação automatizada do cenário continua pendente.

### Compactação do detalhe de permanência

Os cards consolidados do detalhe mantêm o título, a média e o texto **Média de X participações**. A retirada das duas descrições individuais reduz a altura dos cards. A observação geral sobre a validade dos registros continua visível. Em **Permanência por evento**, as bases exibem a contagem direta, com singular e plural. A regressão distingue **1 participação**, **10 participações** e **0 participações** e mantém a verificação de **Indisponível** quando falta uma base válida.

Na validação dirigida após a compactação, 17 de 18 testes passaram. A comparação estrita dos filtros falhou porque a requisição e o array `eventIds` vinham de outro contexto JavaScript do harness. A regressão agora usa `structuredClone` para trazer a requisição inteira ao contexto do teste e mantém a comparação estrita de `mode`, `period` e `eventIds`, incluindo a estrutura e a ausência de campos extras. A execução final com a comparação corrigida passou em 18/18, com exit code 0, sem falhas, skips, cancelamentos ou TODOs.


## Encerramento definitivo — 04/12/2026

A ADMIN-11 está concluída. A revisão independente foi aprovada nos respectivos escopos. A Astra confirmou a resolução dos quatro achados G-R3 após a prova temporal G-R3.1. Na G-R4, a revisão registrou zero P0, P1 e P2 e dois P3 de cobertura, incorporados às regressões. O responsável aprovou as funcionalidades e os refinamentos visuais no Expo, incluindo a apresentação final de Tempo de permanência.

### Resultados por versão

| Campanha | Versão e evidência | Resultado |
|---|---|---|
| F01-R1 e F02 | Linha de base anterior aos refinamentos G | Aprovações históricas descritas neste relatório. |
| G-FINAL e G-FINAL-R1 | Patch `9CBA8CD0101DF18854052FF5C9919E534F9836A114E533CFC7E2304FECC3293D`, seguido da correção E05 em `ECF40DC77F04811C2E487EF05080F82AED9A1D203561A001D924607B5C398B29`. Evidências em `%LOCALAPPDATA%/ArenaGO/qa-evidence/ADMIN_11_G_FINAL`. | Typechecks 2/2, frontend dirigido 172/172 e backend dirigido 125/125 após revalidação. O primeiro backend passou em 124/125. A reexecução da mesma suíte de fila externa passou em 6/6 e resolveu a única falha. |
| Home e campanha física G-FINAL | Patch `6E0E29D79355239AEDB370C9AB1FC732FECFA6EA669C9A48E6C96918F07245BB`, anterior à extensão G-R4. | Home 135/135 e PostgreSQL 26/26 nas quatro suítes autorizadas. |
| G-R4 com reforços P3 | Patch `8D45D7A08E87DC9CD60E5C8F7588D8A058B6BFDF65E17803E365C5AD9D91D9A4`. Logs em `%LOCALAPPDATA%/ArenaGO/qa-evidence/ADMIN_11_G_R4_VALIDATION`. | Dois typechecks do backend com exit code 0. Backend dirigido do BI Geral 34/34, com exit code 0 e P3.2 de exportações aprovado. Frontend 17/18, com exit code 1 por falha na localização do card pelo harness. Contagens conferidas nos resumos dos logs. |
| G-R4 com textos compactados | Patch `5D828126512D18F90FA0E3EA67FF77445F434702C0D2C2021885D6B359DFD94A`. | Frontend 17/18. A única falha era a comparação estrita de filtros entre contextos JavaScript. |
| G-R4 final | Patch `C2169ACFC7A345FB053F77B13356D883F2D8AD75E071D6EEC02AB344C2BC63B2`, antes deste encerramento documental. | Frontend do BI Geral 18/18, exit code 0, zero falhas, skips, cancelamentos ou TODOs. A execução conferiu o SHA-256 e `structuredClone` na comparação dos filtros. Aceite manual final confirmado pelo responsável. |
| G-R4 final, revalidação física P3.1 | Patch `FFC79C34A8F84086306DCEEDC7BC6589BCA22A7093594A7986D1A8FD10753904` na execução manual de 04/12/2026. | PostgreSQL 1/1, exit code 0, com preflight e postflight aprovados. |

A integração física do BI Geral dentro dos 26 casos antecede a G-R4. A P3.1 reexecutou essa suíte com as assertions ampliadas e seu resultado não foi somado ao total anterior. A P3.2 comprova em PDF e CSV as duas médias e as duas bases consolidadas, sem linhas de permanência por evento.

### Aprovação física da P3.1

A execução manual autorizada de `backend/test/integration/admin-general-bi.integration.test.ts` registrou `resultado=APROVADO`. O TAP confirma 1/1 caso aprovado, exit code 0, zero falhas, skips, cancelamentos ou TODOs. As assertions verificam médias por evento e consolidadas ponderadas pela população de cada métrica, bases independentes, filtros e a distinção entre duração zero e ausência de base válida.

O preflight confirmou PostgreSQL 18.6 em `127.0.0.1:55432`, banco e role `arenago_roles_test`, as nove migrations esperadas e ausência de conexões concorrentes, locks consultivos e transações preparadas. O postflight comparou os snapshots somente leitura e confirmou igualdade dos hashes e contagens das 27 tabelas, da estrutura, do journal e do estado de sequências. Os registros preexistentes foram preservados. Os manifestos Git inicial e final coincidem nos hashes dos 42 caminhos pendentes e confirmam índice vazio.

Evidências em `%LOCALAPPDATA%/ArenaGO/qa-evidence/ADMIN_11_P31/20261204-025754-21315da90a8d40bb844456054cbceb81`. SHA-256 do runner executado `B5AE36D3BDC7D2266AAE116D57ABFF82DD0EFD9642CF93D7BD75875BA2BCD0E7`.

### Refinamentos homologados

- A Home conserva **Gerenciar eventos**, **Usuários e permissões** e **Acesso restrito**. Os cards **Histórico de eventos** e **Visão geral** foram removidos. Histórico e BI continuam acessíveis na barra inferior.
- As três abas principais compartilham o cabeçalho com a logo ArenaGO à esquerda e **Sair da conta** à direita. Os textos redundantes e o selo ADMIN dos detalhes foram retirados. Os detalhes mantêm retorno. O Histórico se atualiza por foco e gesto, sem o botão manual.
- O dashboard compacto abre telas próprias para evolução, avaliações, ranking, público e permanência. O ranking agrega por UUID do catálogo, inclusive modelos arquivados, e distingue experiências personalizadas por identidade e contexto. Os fluxos cobertos preservam filtros, seleção e rolagem.
- A faixa etária é capturada prospectivamente na entrada imediata, na confirmação Staff ou na liberação em lote. O cálculo usa a data civil de `arena_entered_at` no fuso do evento. A captura serializa a leitura com a edição concorrente do perfil e armazena apenas a categoria no snapshot. Ambos os BIs usam o histórico registrado. O BI Geral escolhe a primeira entrada efetiva por pessoa no conjunto filtrado, inclusive quando lhe falta faixa. O diagnóstico na Neon encontrou cinco primeiras entradas sem faixa no recorte e 40 snapshots sem faixa de 43 no banco. Não houve backfill.
- O dashboard exibe as duas médias de permanência e suas bases. O detalhe conserva as médias consolidadas e a observação sobre registros válidos, com nome, data, médias e bases de cada evento filtrado. A retirada das duas descrições individuais deixa os cards consolidados mais compactos. As bases por evento usam singular e plural e a interface distingue zero válido de **Indisponível**. Cada média consolidada usa todas as participações válidas da sua própria população, ponderando o volume de cada evento. PDF e CSV mantêm as duas médias e bases consolidadas.

### Integrações físicas e reconciliação STAFF-05

| Suíte | Resultado | Destino em 127.0.0.1:55432 |
|---|---|---|
| BI Geral | 1/1 | `arenago_roles_test` |
| Criação de participações | 9/9 | `arenago_roles_test` |
| Fila externa | 12/12 | `arenago_events_test` |
| STAFF-05 G-R3 | 4/4 | `arenago_staff_homolog_20261111` |

As três primeiras suítes tiveram postflights aprovados e snapshots integralmente preservados. Seus resultados estão em `%LOCALAPPDATA%/ArenaGO/qa-evidence/ADMIN_11_G_FINAL_PHYSICAL/20261204-011622-320d4aeadddf4e16990ed5a80add6014`.

Na STAFF-05, o preflight confirmou o prefixo exato das oito migrations e a role dedicada `arenago_staff_homolog`. O TAP confirma os quatro casos novos com exit code 0 e zero falhas, skips, cancelamentos ou TODOs. O filtro excluiu os oito cenários antigos. O runner marcou o postflight como inconclusivo porque o Windows PowerShell 5.1 interpretou o wrapper UTF-8 sem BOM como ANSI, corrompendo o nome esperado dos eventos e o marcador do resumo. A comparação das linhas preexistentes havia passado antes da falha. Os snapshots confirmam a preservação do schema, do journal e das definições das sequências, cujos valores não retrocederam.

O responsável autorizou a permanência das fixtures ligadas ao histórico imutável de chamadas externas. Os deltas registrados foram `events +4`, `users +10`, `sessions +10`, `user_roles +4`, `experiences +4`, `stations +4`, `participations +6`, `questionnaire_versions +4`, `profiles +6`, `participation_profile_snapshots +6`, `external_entry_calls +4`, `audit_logs +10` e `idempotency_operations +8`. As demais tabelas conservaram contagens e hashes. As quatro chamadas externas são protegidas pela migration 0008 e permanecem com os registros sintéticos vinculados.

O responsável confirmou a aprovação da reconciliação STAFF-05 para o encerramento. A evidência local disponível, `reconciliation-offline.md` em `STAFF05_ONLY/runs/20261204-014629-0c5f17c5aa984bddbabdf7e69feec2b1` dentro do diretório da campanha física, registra a preservação das linhas antigas e os deltas. Seus manifests e hashes não incluem as linhas novas necessárias para verificar de forma independente todos os vínculos. A consulta complementar `staff05-readonly-reconcile.sql` consta como não executada na evidência consultada.

O aceite manual cobre os fluxos homologados no Expo. Permanecem os limites já registrados para histórico sem faixa etária, identificação indireta em agregados pequenos e governança de privacidade. Este encerramento reúne evidências anteriores e verificações estáticas de documentação e Git.
