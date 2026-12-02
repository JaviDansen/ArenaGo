# ADMIN-10.1 — Comentários e perfil agregado

## Escopo e preparação

Base exclusiva `6ef39da18336f0b1669c62f3c5922a0ecd5ca01b`, branch feature/admin-analytics, ADMIN-10 commitada e working tree inicialmente limpo. Documento criado antes do código. Consultados AGENTS.md, arquitetura backend, Panorama D08/D10/§3.8, relatórios ADMIN-09/10 e código de ingresso, snapshots, questionário e avaliações. Rascunho v0.5 indisponível. INFRA-01 não incorporada. Executor sandbox falhou antes de iniciar processos; leituras, edições e inspeções realizadas pelo executor local autorizado, sem leitura de .env ou acesso a banco.

## Registro etário e transação

O varchar(30) existente suporta `under_18`, `18_24`, `25_34`, `35_plus`, correspondentes a Até 17 anos, 18 a 24 anos, 25 a 34 anos e 35 anos ou mais. Sem migration/backfill. A idade é calculada em anos civis completos, usando birth_date, instante decisivo autoritativo SQL do ingresso e data civil no fuso do evento via Intl/ICU. Regra explícita para 29/02: aniversário em 01/03 nos anos não bissextos. Ausência, data inválida/futura ou fuso/instante inconclusivo produzem null sem novo bloqueio de ingresso. Nascimento completo não é copiado ao snapshot.

Mantidos READ COMMITTED, ordem de locks evento → usuário, revalidação do corte e atomicidade de participação, snapshot e idempotência. Nascimento integra a leitura protegida do perfil, fuso integra a leitura do evento bloqueado. Nenhum snapshot antigo é atualizado; reentradas calculam nova faixa no novo instante. Alterar perfil posteriormente não reconstrói o passado.

## Agregados e supressão

admin-audience.ts centraliza consultas e divulgação. DISTINCT ON por usuário escolhe primeira participação com arena_entered_at, desempate UUID ASC, antes de juntar o snapshot. Snapshot incompleto/ausente não é substituído por posterior. Não consulta profiles nem carrega snapshots pessoais em memória: somente contagens agrupadas atravessam a fronteira SQL.

Gênero usa schemaVersion=1 e categorias canônicas Feminino, Masculino, Outro, Prefiro não informar; não retorna otherGender. Mais de uma questionnaire_version_id ou schema incompatível bloqueia gênero/jogos conservadoramente. Faixa etária usa exclusivamente age_band_at_event, com denominador independente que exclui nulos/inválidos. Jogos validam array, UUID e isCurated, agrupam por pessoa/ID e preservam nome histórico curado, sem nomes livres. Denominador de jogos: pessoas com seleção válida, inclusive jogos livres. Multisseleção pode somar mais de 100%.

Regra ADMIN-09 reutilizada: população mínima 20; célula positiva e complemento precisam de pelo menos 10 pessoas. Uma violação suprime a dimensão inteira, sem itens/contagens/denominador. Categorias etárias/gênero com zero podem aparecer quando a dimensão é divulgável. Contagens agrupadas são reutilizáveis internamente pela ADMIN-11, sem média simples de percentuais ou consolidação entre eventos nesta task. A proteção não garante anonimização.

## Contratos e apresentação

GET BI mantém indicadores A/B e demais métricas; audience passa a conter age, gender, games. GET summary mantém métricas e acrescenta audience somente age/gender e comments. Dimensão disponível: `{available:true,items:[{category,label,count,percent}]}`; indisponível: `{available:false,reason:NO_HISTORY|INSUFFICIENT_SAMPLE|INCOMPATIBLE_VERSION}`. Listagem paginada do Histórico não transporta comentários/demografia.

Prévia de no máximo três comentários: `{comment,rating,submittedAt}`. Filtro event_id; comentário atual não nulo/vazio/espaços; submitted_at DESC, UUID DESC. submittedAt significa primeiro envio da avaliação, não edição nem primeiro comentário. Edições e remoções refletem a linha atual sem duplicação. Limite de 2.000 pontos Unicode preservado. Não inclui nome, e-mail, IDs de pessoa/participação, pseudônimo ou respostas individuais. Nenhum novo log ou auditoria de comentários; wrapper administrativo mantém erros genéricos.

Admin global, conta ativa, sessão vinculada/vigente e TOTP continuam exigidos antes das consultas, no mesmo snapshot REPEATABLE READ READ ONLY e com no-store. Rotas de titularidade de avaliações não foram alteradas; sem parâmetro de bypass. Frontend valida contratos ampliados. AdminAudience compartilha barras compactas e motivos por dimensão; BI usa “Selecionaram”, resumo não inclui jogos. Comentários usam Text selecionável, nota e primeiro envio no fuso do evento, sem HTML/Markdown, identidade fictícia ou botão Ver tudo. Atualização de 30 segundos, foco/foreground, descarte de respostas, navegação e demais seções preservados.

## Testes preparados, não executados

- admin-audience unitário: fronteiras 17/18, 24/25, 34/35, aniversário, 29/02, fuso, dados inválidos/futuros, supressão/complementos, versões e SQL reduzido/parametrizado.
- Precisão do ingresso: fixture posicional inclui nascimento/fuso e assertion da faixa no INSERT sem nascimento no snapshot.
- Criação transacional: suíte existente redirecionada à guarda arenago_roles_test (três URLs, identidade, privilégios, migrations, ausência de Admins históricos). Nenhum fixture/cleanup começa se o preflight falhar. Mantidos rollback participação/snapshot/idempotência, concorrência, lock do perfil e imutabilidade; acrescentadas faixa persistida e reentrada após edição do perfil. Limpeza por UUIDs próprios, pools em finally. Não usar banco INFRA.
- Ensaio SQL novo: tabelas temporárias com tipos reais, rollback/finally, 20 pessoas, reentradas, ausência de entrada, outro evento, categorias, jogos múltiplos/duplicados/livres, supressão após nulo etário e comentário editado/removido/vazio, limite e desempate. CTAS não conserva constraints: ensaio SQL não equivale à integração real do ingresso.
- Frontend: dimensões independentes, mensagens corretas, Selecionaram, comentário longo com tags como texto, primeiro envio/nota, vazio, privacidade e navegação. Preservadas regressões de atualização/respostas obsoletas.
- Matriz HTTP e consultas administrativas existentes preservam sessão/TOTP/UUID/recusa de papéis. Fixtures e assertions do contrato ampliadas; suficiência da cobertura depende da revisão independente.

Comandos para Luna Medium após conferir ambiente isolado e scripts:

```powershell
$env:NODE_ENV='test'
Set-Location C:\DoJob\ProgramacaoMobile\app
node --test tests/adminBi.test.cjs tests/adminHistory.test.cjs tests/adminRealEvents.test.cjs tests/adminNavigation.test.cjs tests/roleRoutingIntegration.test.cjs
npm.cmd test
Set-Location ..\backend
npm.cmd run typecheck:test
node node_modules/typescript/bin/tsc --noEmit --incremental false -p tsconfig.json
node --import tsx --test test/unit/admin-audience.test.ts test/unit/admin-bi.test.ts test/unit/admin-configuration.test.ts test/unit/admin-configuration-http.test.ts test/unit/participant-admission-precision.test.ts
npm.cmd test
# Apenas após autorização separada e conferência do destino PostgreSQL:
node --import tsx --test --test-concurrency=1 test/integration/admin-audience.integration.test.ts test/integration/participations-creation.integration.test.ts
```

Destino preparado: role/banco arenago_roles_test em 127.0.0.1:55432, três URLs idênticas e NODE_ENV=test. Conferir instância local independentemente da URI e migrations existentes, sem aplicação automática. Não utilizar arenago_events_test. Nenhum comando de teste/typecheck acima foi executado.

## Inventário

Novos: backend/src/events/admin-audience.ts; backend/src/participations/age-band.ts; backend/test/unit/admin-audience.test.ts; backend/test/integration/admin-audience.integration.test.ts; app/services/adminAudienceService.js; app/screens/admin/components/AdminAudience.js; este relatório.

Modificados: backend/src/events/admin-bi.ts, admin-configuration-query.service.ts, admin-event-history.ts; backend/src/participations/participations.service.ts; backend/test/unit/admin-bi.test.ts, admin-configuration.test.ts, participant-admission-precision.test.ts; backend/test/integration/participations-creation.integration.test.ts; app/screens/admin/AdminRealEventBiScreen.js, AdminHistorySummaryScreen.js; app/services/adminBiService.js, adminHistoryService.js; app/tests/adminBi.test.cjs, adminHistory.test.cjs, adminRealEvents.test.cjs, roleRoutingIntegration.test.cjs.

Evidência única qa-evidence/ADMIN_10_1-changes.diff, excluída de seu conteúdo. Inspeções: parsers Babel/TypeScript (parseDiagnostics) de 22 arquivos, UTF-8 estrito, git diff --check, aplicação em índice/objetos temporários na base inicial, comparação de blobs e reversão contra working tree. Não são testes ou typecheck. Índice real vazio, HEAD/branch preservados; sem commit/push/merge, dependências, migrations, seeds ou banco.

## Limitações e pendências

Execução unitária/HTTP/frontend, typechecks, SQL PostgreSQL, concorrência real e Expo pendentes. Resultados ADMIN-09/10 não aprovam esta ampliação. Sem carga/EXPLAIN ou ADMIN-11. A revisão independente deve conferir segurança e suficiência dos cenários preparados. Implementação e homologação com dados sintéticos estão autorizadas, sem bloqueio genérico de política.

Antes de implantação com dados pessoais reais, permanecem decisões externas: finalidade/base do tratamento, transparência, retenção, exclusão, menores e governança dos comentários. Retirar identificadores não torna textos anônimos. Backfill, moderação, Ver tudo, divulgação nominal e implementação integral de D10 estão fora do escopo.

## Conferência pontual do fuso antes da validação

Confirmado defeito na revisão de entrada `3F4FFD5D331567DB68283AAD8173480AABC9B31F74CD7E49F4DA2AF1AF8D38A8`: timezone havia sido acrescentado à consulta de alteração da fila externa, enquanto a projeção posterior do ingresso continuava retornando somente externalQueueEnabled. Assim, event.timezone não estava disponível na chamada etária. A projeção foi corrigida no createParticipation e a inclusão desnecessária removida do fluxo da fila externa.

A leitura corrigida ocorre na mesma transação, após evaluateJoinEligibilityWithTx obter e manter o lock FOR UPDATE do evento e do usuário. Não foram alterados a ordem dos locks, a revalidação do corte nem os INSERTs atômicos. birthDate permanece date em modo string no schema, preservando a data civil sem conversão para Date na leitura do perfil. A fixture posicional já retornava [false, 'UTC'] e nascimento civil no primeiro campo; agora contém assertions explícitas da ordem das duas projeções para impedir divergência silenciosa. Nenhum outro fluxo foi ampliado.

Sintaxe e UTF-8 conferidos; evidência regenerada e validada por aplicação isolada, comparação de blobs e reversão. Testes/typechecks não executados nesta correção, nenhum banco acessado. A revisão anterior permanece como histórico de implementação, sem aprovação automatizada.


## Correcoes delimitadas apos validacao independente

Entrada: 891EE2465A527A70F3166D20AEB71F6A634739CBC744BFD3B01C506A1957D18C. A campanha anterior registrou frontend direcionado 129/130, backend direcionado 177/177 e ambos os typechecks aprovados. Esses resultados antecedem as correcoes atuais e nao as validam. A execucao backend completa de 1362/1362 foi realizada na rodada anterior, apesar da instrucao de limitar a campanha; nao deve ser repetida nesta correcao.

Causa SQL comprovada: o LEFT JOIN produz NULL para snapshot inexistente e IS DISTINCT FROM classificava essa ausencia como versao incompativel. A CTE de compatibilidade agora considera somente snapshots existentes (participation_id nao nulo). A primeira entrada continua escolhida antes do join; reentradas nao preenchem o passado. Ausencia de populacao valida retorna NO_HISTORY; versao realmente incompativel permanece conservadoramente bloqueada. Preparadas regressao unitaria de contrato e fixtures SQL para populacao suficiente com ausencia, todos sem snapshot, versao incompativel e primeira entrada sem snapshot seguida por reentrada valida; denominadores e supressao preservados.

Causa frontend comprovada por inspecao do resolver: adminAudienceService nao integrava a lista de modulos reais, retornando stub sem validAudience/validComments. O resumo falhava na leitura, antes de renderizar comentarios. Incluido o servico real no harness, mantidas assertions de rota, evento e vazio, conferida uma leitura do endpoint e acrescentado assentamento explicito via act/setImmediate. Nao foi alterado o componente de producao nem o timeout; finally continua desmontando a arvore.

Revisados todos os quatro lockers da integracao de ingresso. Setup BEGIN/lock passou a helper que executa rollback em falha, agrega erro de rollback e descarta a conexao. Todos os caminhos posteriores liberam o cliente com descarte; falhas de rollback nao sao ocultadas. O primeiro bloco agora tambem protege COMMIT e release. Encerramento dos dois pools usa allSettled e agrega falhas junto ao cleanup. Guarda antes dos writes e remocao por UUIDs proprios preservadas. Interrupcao abrupta ainda pode impedir cleanup e deixar fixtures; exige inspecao manual autorizada antes de nova campanha, sem recuperacao automatica.

Inspecoes desta rodada: parsers TypeScript/Babel, UTF-8 estrito, whitespace, aplicacao em indice e objetos isolados, correspondencia de blobs e reversao do patch. Testes, typechecks e integracoes nao executados. Branch/HEAD preservados e indice real vazio. Sem acesso a bancos ou publicacao.

## Ajustes pontuais da homologação visual do resumo

Removido o botão Atualizar resumo. Mantidos RefreshControl (puxar para atualizar), recuperação Tentar novamente, leitura na montagem, foco e descarte de respostas obsoletas. O hook useAdminHistory atual não implementa polling nem listener AppState; não foram acrescentados mecanismos novos nesta correção visual. A menção anterior genérica a foco/foreground e 30 segundos descreve o BI, não comprova esses dois últimos mecanismos no resumo.

O escudo ADMIN pertence ao componente compartilhado AdminLiveScreen. Acrescentada a opção hideAdminBadge, falsa por padrão, habilitada exclusivamente no resumo. Logo, retorno, autorização e cabeçalhos de outras telas preservados. A engrenagem azul sobreposta não foi alterada. AdminButton permanece necessário para Tentar novamente; nenhum estilo exclusivo do botão removido existia.

Testes preparados: ausência do botão e indicador no resumo, presença da marca, padrão do cabeçalho compartilhado, atualização via RefreshControl com falha de rede, retry e perda de acesso. Mantidas navegação, dimensões, comentários e respostas tardias. Desmontagem em finally. Resultados anteriores de validação permanecem históricos; estes ajustes ainda exigem revalidação e inspeção no Expo.

Revalidação focada recomendada em app, com NODE_ENV=test: node --test --test-timeout=60000 --test-reporter=spec tests/adminHistory.test.cjs tests/adminNavigation.test.cjs tests/roleRoutingIntegration.test.cjs. Não executados testes, typechecks ou campanhas nesta rodada. Inspeção sintática por parser, UTF-8 e integridade Git/patch conferidos. O relatório ADMIN_10_1_VALIDACAO.md preexistente foi preservado e incluído no inventário acumulado junto ao componente compartilhado agora modificado.


## Revisao explicita da politica de divulgacao administrativa

Decisao aprovada pelo responsavel nesta rodada: retirar exclusivamente do perfil agregado administrativo os limites 20/10/10 herdados da preparacao sintetica da ADMIN-09 e ativados na ADMIN-10.1. As secoes anteriores de supressao e campanhas permanecem historicas. A politica vigente permite divulgacao com uma pessoa valida, celula unitaria e complemento zero/100%. Zero populacao valida continua NO_HISTORY; snapshots existentes incompativeis continuam INCOMPATIBLE_VERSION. INSUFFICIENT_SAMPLE permanece aceito no contrato e cliente para compatibilidade, mas nao e emitido por tamanho de amostra.

O helper suppressAudienceDimension conserva o nome por compatibilidade com seus consumidores, porem agora valida integridade e calcula percentuais sem limiar de privacidade. Denominador e contagens precisam ser inteiros seguros nao negativos, cada celula nao pode ultrapassar seu denominador, linhas da mesma dimensao precisam concordar no denominador e categorias nao podem duplicar. Faixa etaria e genero precisam somar o denominador; jogos admitem sobreposicao. Agregados incoerentes geram erro generico, nao resultado aparentemente valido. Dimensao disponivel exige itens nao vazios. Categorias etarias/genero zeradas aparecem como zero quando existe populacao valida. Jogos exclusivamente livres continuam NO_HISTORY, sem retornar nomes livres ou lista disponivel vazia.

prepareAudience sintetico usa o mesmo helper atualizado. Consultas e garantias de Admin global/conta/sessao/TOTP, no-store, REPEATABLE READ READ ONLY, escopo por evento, primeira entrada efetiva e deduplicacao permanecem. Denominadores independentes e snapshots historicos nao foram alterados. A/B, ranking, notas, comentarios e contagens operacionais nao foram modificados. Idade historica nula nao e reconstruida pelo perfil atual; pode continuar indisponivel mesmo com esta revisao.

Testes preparados: matriz unitaria e SQL 0/1/5/19/20/30, celula zero/unitaria/unanimidade, complemento zero, contagens negativas/fracionarias/nao finitas, denominadores incoerentes, categorias duplicadas, populacoes independentes e jogos sobrepostos. Preparacao sintetica com uma pessoa e jogo repetido. Contrato aceita motivo legado e recusa lista disponivel vazia. SQL mantem testes de versao incompativel, snapshots ausentes/reentrada, outro evento e exclusao de nomes livres; acrescida matriz em tabelas temporarias, jogos exclusivamente livres e idade historica nula. Exclusoes da matriz qualificadas pg_temp, sem alterar limpeza de tabelas publicas. Frontend BI/resumo verifica uma pessoa, 100%, zeros e motivos independentes; autorizacao e demais indicadores mantem suas regresssoes existentes.

Resultados informados pelo responsavel antes desta revisao: frontend 1005/1005, backend 1363/1363 e PostgreSQL 10/10, ajustes visuais revalidados. ADMIN_10_1_VALIDACAO.md preservado integralmente como evidencia anterior; esses resultados nao validam esta politica nova. Nao executados testes/typechecks/builds nesta implementacao. Sintaxe por parsers, UTF-8 e integridade de patch por aplicacao isolada, blobs, reversao e whitespace conferidos.

Riscos aceitos para a revisao de produto: divulgacao agregada com grupos pequenos e 100% permite inferencias sobre pessoas conhecidas, inclusive menores, e comparacoes temporais. Autenticacao/TOTP nao garantem anonimato. Permanecem pendencias de finalidade, transparencia, retencao, direitos, menores e governanca. Nao se declara conformidade juridica integral. Nenhuma migration, backfill, dependencia, acesso a banco ou ADMIN-11 nesta rodada.

Arquivos alterados nesta revisao: backend/src/events/admin-audience.ts; backend/test/unit/admin-audience.test.ts; backend/test/unit/admin-bi.test.ts; backend/test/integration/admin-audience.integration.test.ts; app/tests/adminBi.test.cjs; app/tests/adminHistory.test.cjs; este relatorio e o patch acumulado. admin-bi.ts ja consome o helper compartilhado, sem necessidade de editar formulas ou duplicar politica. Frontend de producao ja aceita contagens pequenas e 100%, sem alteracao necessaria.

Revalidacao recomendada com Luna Medium: comandos direcionados frontend/backend e ambos typechecks registrados acima. Integracao admin-audience.integration.test.ts exige campanha separadamente autorizada no banco local dedicado arenago_roles_test, nunca Neon; preservar as guardas existentes. Revisao deve conferir invariantes e ausencia de limiares em discloseAudience/prepareAudience antes de homologar no Expo. Indice real vazio, branch/HEAD preservados.
