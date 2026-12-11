# ArenaGO — QA, homologação e evidências consolidadas

Referência: 10/12/2026, `develop` em 18bb819. Esta consolidação é documental: nenhum teste, lint, typecheck, build, auditoria de dependências, servidor ou banco foi executado. Números abaixo pertencem às versões e escopos dos relatórios; não certificam todas as funcionalidades em todos os ambientes.

## Natureza das evidências

| Classe | O que demonstra | Limite |
| --- | --- | --- |
| Unitário backend | Regra/serviço com mocks e dados sintéticos | Não executa PostgreSQL físico |
| HTTP simulado | Controller/validação/autorização/resposta em Nest/Supertest conforme fixture | Não implica persistência real ou teste remoto |
| Frontend Node/harness | Interações renderizadas, contratos, estado, callbacks e propriedades medidas | Não mede layout nativo completo nem integra hardware real |
| QA independente | React/Navigation reais com transportes/armazenamento/SQL simulados em partes | Não é E2E de aparelho; resultados antigos pertencem ao commit declarado |
| PostgreSQL físico | SQL, transações, locks, constraints e fixtures no banco dedicado aprovado | Prova limitada às suítes/destino/estado inicial; preservação vale nos checkpoints observados |
| Estática | Typecheck, lint, Drizzle check, análise de código ou Git | Não implica teste funcional nem schema aplicado |
| Build oficial | nest build e artefatos do comando | Não é execução implantada nem smoke autenticado |
| Homologação | Observação manual atribuída, aparelho e cenário definidos quando disponíveis | Não amplia a cobertura para todo fluxo, carga ou ambiente |
| Publicação | Commit local verificável ou estado remoto atestado pelo operador | Não substitui teste funcional autenticado remoto |

## Resultados por entrega, sem dupla contagem

| Entrega | Resultados registrados | Proveniência e ressalvas |
| --- | --- | --- |
| REFINAMENTO-01 | R5 frontend 95/95; backend dirigido 88/88; R6 dirigida 2/2, exit 0, 824,3904 ms | [Relatório](../refinamentos/REFINAMENTO_01_IMPLEMENTACAO.md). PostgreSQL e aceite visual atribuídos ao operador; não somar R6 à campanha sobreposta. |
| REFINAMENTO-02 R2 | Frontend 355/355; backend 46/46 | Execuções manuais e hashes de dist informados. Estado intermediário anterior a R4/R5. |
| REFINAMENTO-02 R4 | Frontend 359/359 | Base de campanha aprovada; prova antes/depois original 0/2 e corrigida 2/2 registrada separadamente. |
| REFINAMENTO-02 R5.2/R5.4 | 89/89 em seis arquivos; depois 25/25 no arquivo Staff | Resultado mais recente substitui o anterior para esse arquivo; falta discriminação integral confiável por arquivo para total deduplicado global. |
| REFINAMENTO-02 estáticas/build | Typechecks, lint e build exit 0 | Preservar incidente histórico de dist da primeira campanha separado do build oficial autorizado. |
| REFINAMENTO-03 T02 | 233/233 unitário/HTTP, revalidação guarda 17/17 subconjunto; integração 5/5 | Fixture UTC corrigida, aprovação física manual e typechecks/lint/build; não reabrir T02 por texto antigo. |
| REFINAMENTO-03 T07.1 | Inicial 1577/1628; dirigida 373/373; final 1628/1628 em 90 arquivos | R1 corrigiu quatro arquivos de testes e reconciliou 51 falhas; nenhum resultado sobreposto é adicional ao final. |
| REFINAMENTO-03 T07.2 | Final 1640/1640 em 102 arquivos | 31 falhas de journal e falhas textuais reconciliadas; experiences-http teve encerramento anormal anterior não reproduzido. Logs B–D faltavam no ZIP de consolidação; atribuir essas estáticas ao operador. |
| REFINAMENTO-03 T07.3 | Seis suítes físicas selecionadas: 14 resultados TAP aprovados | Inclui um resultado de grupo pai; não equivale a 14 casos independentes nem execução dos 56 arquivos inventariados. 13 checkpoints de 52 controles são integridade, não testes adicionais. |
| REFINAMENTO-03 T07.4 | Build oficial exit 0; 198/198 node --check; 594 artefatos preservados naquela versão | Não é prova de execução do Render. Contagem de artefatos muda em versões posteriores. |
| REFINAMENTO-03-R1 | Frontend 279/279; backend unitário/HTTP 296/296; typechecks/lint/Drizzle/build exit 0 | Relato manual aprovado na seção R1.3; não repetir nem somar a campanhas completas antigas. |
| R1 PostgreSQL roles | Criação 11/11 e BI consolidado 1/1, exit 0, preservação | `%TEMP%\arenago-r13-postgres-8d53bffb0e28475898899adda92b018b`, conforme relatório. |
| R1 PostgreSQL configuração | Campanhas anteriores: primeiro 0/188 por hook SQL; depois 187/188 com resíduo de fixture. Reexecução final: 188/188, exit 0, sem cancelamentos/skips/TODO, `preserved: true` | Evidência em `%TEMP%\arenago-r13-admin-configuration-retest-49d1b6d6e1f44496bdd096169ac28e8b`: `integration-result.json`, `result.json` e TAP conferidos diretamente. A reexecução substitui o estado final, sem somar campanhas. |
| R2 campanha anterior | Frontend 66/66 | Preservado como campanha anterior, sem soma ao conjunto recente afetado. |
| R2.18–21 primeira validação | 49/50, exit 1 | Expectativa antiga de localização editável após EVENT_CONFIGURATION_LOCKED. Histórico não apagado. |
| R2.19 revalidação | adminEventSettings 11/11, exit 0 | Substitui o resultado 9/10 anterior; preserva o teste legado corrigido e acrescenta dois ramos de prazo dentro de um novo caso. |
| R2.18–21 último resultado por arquivo | adminBi 21/21, settings 11/11, generalBi 19/19: **51/51** | Consolidação dos últimos resultados por arquivo. Os processos têm exit codes próprios. Não se atribui exit code único ao conjunto nem se adicionam esses casos aos 66 anteriores. |
| R2.13 backend | Unitário 4/4, exit 0 | Execução manual informada pelo responsável. |
| R2.13 PostgreSQL | 13/13, exit 0, preservação confirmada | `%TEMP%\arenago-ref03-r213-af24624798ef44a281eee9b7e8b19982`; duas ordens de lock entre entrada/remoção e preservação do catálogo no escopo da suíte. |

Não há um total atual global de todos os refinamentos demonstrável sem sobreposição. O total histórico 3282 registrado na T07 somava 1628 + 1640 + 14 resultados TAP e incluía grupo pai; não reapresentá-lo como quantidade de casos independentes do HEAD final.

## R2.18–21: evidência final e limites

A validação de 50 testes usou Node v24.15.0, concorrência 1, NODE_ENV=test e TZ=UTC. Evidências `%TEMP%\arenago-r2-1821-directed-65e7206035f6469dacfb9aa4bc07fe93`: TAP 15131,2956 ms, processo 15261,76 ms, exit 1, stderr vazio. Gráfico validou x compartilhado, valores iguais/próximos/zero/ausentes e fonte 2 em viewport 320; a cor #9CAAF5 foi também inspecionada no código. BI confirmou refresh/erros/polling/foco; acesso confirmou copiar/QR e acessibilidade.

A revalidação exclusiva de settings está em `%TEMP%\arenago-r2-219-final-7d5fb0215b4f417c84c86e72b9713509`, TAP 7131,1224 ms, processo 7249,23 ms, exit 0 e stderr vazio. Corrigiu-se a expectativa legada de bloqueio integral e a mensagem enganosa de prazo operacional; não a regra. O teste percorre prazo oficial e operacional, bloqueio por participação/falha de consulta, PATCH único/idempotência e consulta antes de repetir resultado incerto. Node --check e whitespace do conteúdo aprovados conforme relatório.

Botões de acesso têm propriedades equivalentes inspecionadas; o harness não mediu pixels nativos sob todas as fontes. A homologação visual final R2 foi expressamente aprovada pelo responsável em 10/12/2026 e substitui a antiga pendência Expo; essa aprovação é evidência manual, não nova medição automatizada.

## Investigações e limites preservados

REF02 Android: experimento R4-A.1 demonstrou remontagem, sem reproduzir loop. Instrumentação R4-A.2 real identificou 11 montagens, 10 desmontagens, 11 stores, 33 leituras e erros de profundidade com container estável. RefreshControl condicional alimentava remount/registro/cleanup. R4 manteve estrutura desde início e guardas por disponibilidade. A regressão antes/depois falhou na versão antiga e passou na corrigida, com limite explícito.

AUD-01/AUD-05 apresentou intermitência na base e no checkout; experimentos de harness/teste não provaram causalidade Admin. A etapa STAFF-R1/V1 posterior identificou sequência de sincronização no teste e preparou/verificou cenários determinísticos sem afrouxar ocultação de dados pessoais. Os resultados e limites da campanha posterior estão no [REF03](../refinamentos/REFINAMENTO_03_IMPLEMENTACAO.md); a história anterior não deve ser apagada nem generalizada para todas as autorizações.

T07 física: detector de credenciais produziu falso positivo e o estado formal BLOCKED original permanece histórico; a aprovação técnica reconciliada exige as evidências adicionais, não ignorar o bloqueio. Quatro suítes físicas históricas foram listadas para manutenção (admin-configuration, admin-experience-templates, experiences-http, experiences). Aprovações unitárias homônimas não as substituem. Fixtures temporárias podem não reproduzir todos os triggers/FKs públicos; fingerprints medem checkpoints, não todo intervalo. A R1 subsequente registra a campanha de configuração anterior 187/188 e a reexecução integral aprovada 188/188 com preservação. Essa aprovação resolve a pendência daquela lane. Os demais limites das suítes e fixtures da T07 conservam seus escopos históricos.

Os erros uv_os_get_passwd/uv_os_homedir ENOMEM no tsx ocorreram antes dos casos em execuções Codex. Isso é bloqueio ambiental, não teste aprovado/reprovado funcionalmente. Comando manual fora do ambiente resolveu campanhas específicas; não presumir que futuras inicializações terão a mesma causa nem repetir automaticamente.

## Procedimento para novas campanhas autorizadas

Inspecionar scripts, confirmar branch/diretório e preservar alterações. Usar somente suítes afetadas; Node/tsx/tsconfig e concorrência conforme campanha. Ambiente unitário usa credenciais sintéticas, dotenv inexistente e loopback inacessível. PostgreSQL real exige autorização explícita por campanha, identidade/role/privilégios/journal e fixtures seguras, sem migration automática ou limpeza global. Os runners temporários históricos são evidências, não componentes versionados garantidos; validar existência e compatibilidade antes de indicar seu uso.

Guardar comando/args/inventário selecionado, TAP/spec, stdout/stderr, duração, exit code real, sinal/erro, casos descobertos e pós-flight. Ler JSON conforme sua estrutura real (files ou args), não inferir sucesso de zero casos ou de logs parciais. Analisar TAP hierárquico separando grupo/subprocesso/caso; não contar linhas ok como casos independentes.

Uma reexecução integral de arquivo substitui seu resultado anterior no consolidado. Filtro dirigido é subconjunto; não basta substituir a suíte inteira sem comprovar a preservação dos demais casos. Não atribuir exit code único a resultados consolidados de processos diferentes. Homologação, build e publicação recebem registros próprios.

## Estado remoto e produção

O responsável confirmou homologação e publicação frontend final 18bb819 e backend e6fea46 no Render. A inspeção local sustenta os commits e que o último não altera backend. Estado live do deploy e migrations remotas são relatos do responsável; não foram consultados nesta task. Falta nova comprovação independente de teste remoto autenticado após publicação. Não há declaração de produção, LGPD integral ou ausência de vulnerabilidades. Auditorias de dependências antigas não constituem auditoria renovada.

### Publicação informada e procedência preservada

O responsável informou serviço ArenaGO-Develop no Render, backend e6fea4662b5f9edc43b300ee83b16fb090c45e61, deploy dep-dcdgvufb9u1s73beaa4g live em 10/12/2026 às 17:48:52, horário de Brasília, e Neon de desenvolvimento com migrations 0001–0014. A origem pública informada é https://arenago-develop.onrender.com, com prefixo /api/v1. O commit 18bb819 de fechamento alterou frontend/testes frontend/documentação. Os ajustes finais R2.18–21 não exigem nova migration nem deploy backend. A homologação visual final R2 foi aprovada pelo responsável em 10/12/2026. A conferência documental destes registros conserva a origem informada e não acrescenta consulta remota autenticada.

As contagens de artefatos são históricas e dependem da versão. A consolidação documental preservou 597/597 arquivos locais de backend/dist. As contagens 577/591/594 pertencem às campanhas anteriores. A arquitetura de runtime e os comandos ficam nas respectivas referências técnicas.
