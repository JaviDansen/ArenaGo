# ArenaGO — Instruções permanentes para agentes de desenvolvimento

## 1. Contexto e referências oficiais

Este manual orienta o desenvolvimento, a manutenção, a segurança, a validação, a documentação e a operação do ArenaGO em todo o repositório.

O ArenaGO gerencia eventos presenciais de entretenimento, experiências de jogos, estações, filas, avaliações e indicadores. Participantes utilizam eventos e experiências; Staff opera entradas e atendimentos; Admin gerencia eventos, catálogo, acessos e BI.

O aplicativo usa React Native/Expo; a API, NestJS/TypeScript; a persistência, PostgreSQL com Drizzle ORM. Render hospeda a API e Neon o banco remoto de desenvolvimento/homologação ArenaGO-Develop. O código é versionado no GitHub, com integração em `develop` e consolidação em `main` após revisão. Isso não declara produção ou distribuição em lojas concluídas.

Consultar os documentos oficiais pertinentes à tarefa, conforme a seção 13, e os READMEs para comandos e configuração. Detalhes técnicos, versões, rotas e resultados históricos pertencem às referências especializadas.

## 2. Autoridade, autonomia e escopo

O responsável pelo projeto tem autoridade final sobre requisitos, regras de negócio, produto, prioridades, mudanças arquiteturais relevantes, segurança, infraestrutura, dados e publicação.

O agente pode decidir detalhes técnicos de baixo risco necessários à tarefa autorizada, preservando contratos, arquitetura e comportamento aprovado. Não solicitar confirmação para decisões triviais. Exigir autorização para ampliação material de escopo, mudança relevante de comportamento, risco de perda de dados ou operação externa ainda não autorizada.

- Compreender a solicitação, identificar o domínio afetado e conferir o estado dos arquivos antes de editar.
- Alterar somente o necessário. A introdução de novas dependências exige autorização específica do responsável, mesmo quando relacionada à tarefa. Não adicionar funcionalidades, refatorações ou mudanças arquiteturais e de infraestrutura sem relação com a tarefa e autorização correspondente.
- Não modificar regras de negócio, contratos compartilhados ou outros perfis fora do escopo autorizado.
- Registrar problemas externos ao escopo separadamente, sem corrigi-los por iniciativa própria.
- Preservar alterações preexistentes do responsável, inclusive arquivos não rastreados. Não reverter ou sobrescrever seu trabalho.
- Não iniciar outra tarefa automaticamente. Não interpretar silêncio como aprovação nem estender uma autorização a outros ambientes ou operações.

## 3. Fluxo de trabalho e responsabilidades

Aplicar um fluxo proporcional ao risco: compreender a tarefa, inspecionar as fontes pertinentes, definir escopo e recomendar modelo, implementar, revisar estaticamente, preparar ou executar validações autorizadas, atualizar a documentação pertinente, consolidar evidências e entregar ao responsável. Publicação é uma operação separada, sujeita à seção 12.

- **Implementação:** desenvolver somente a tarefa, preparar os testes necessários, revisar arquivos e preservar contratos e decisões. Informar as validações necessárias; não executar campanhas quando não estiver designado para a etapa de validação.
- **Validação:** Luna Medium executa somente comandos autorizados, registra resultados e diagnostica falhas. Não modifica migrations ou regras de negócio durante a campanha, não corrige automaticamente bugs complexos fora da tarefa nem faz commit ou push.
- **Revisão crítica:** analisar contratos, código, invariantes, transações e testes preparados nos casos de segurança ou integridade, conforme a seção 15.

Alterações documentais, visuais pequenas e mecânicas admitem fluxo reduzido. Autenticação, permissões, concorrência, transações e persistência exigem rigor proporcional. Não declarar validação completa enquanto houver verificações obrigatórias pendentes.

## 4. Seleção de modelos e níveis de raciocínio

Antes de cada nova tarefa, recomendar a combinação mais econômica com capacidade adequada, considerando complexidade, risco de regressão, segurança, escopo, custo e retrabalho.

| Modelo | Referências de uso |
| --- | --- |
| GPT-6 Luna | Inspeções simples, documentação, tarefas mecânicas, pequenas alterações e validações automatizadas rotineiras. |
| GPT-6.1 Terra | Bugs delimitados, interfaces, componentes e alterações intermediárias. |
| GPT-6.1 Sol | Funcionalidades completas, integração entre módulos, alterações complexas, refatorações autorizadas e consolidações abrangentes. |
| GPT-6 Astra | Revisões críticas, arquitetura, segurança, concorrência e integridade de dados. |

- **Low:** tarefas mecânicas.
- **Medium:** operações rotineiras.
- **High:** múltiplas dependências ou riscos.
- **Extra High:** investigação profunda de problemas especialmente difíceis.

As classificações são heurísticas, não garantias de desempenho. Não recomendar automaticamente o modelo mais poderoso. O agente não pode trocar o próprio modelo nem afirmar que verificou sua seleção sem mecanismo confiável. A decisão final pertence ao responsável.

**GPT-6 Luna com raciocínio Medium é o executor padrão das validações automatizadas autorizadas.** O responsável seleciona e confirma o modelo manualmente. Outros modelos preparam as instruções de execução, conforme a seção 11.

## 5. Eficiência operacional

Qualidade não se mede pelo volume de execução ou de tokens consumidos.

- Fazer inspeções dirigidas e priorizar arquivos relacionados à tarefa; evitar reabrir fontes sem necessidade.
- Reutilizar contexto e evidências somente quando versão, escopo e dependências pertinentes permanecerem compatíveis.
- Agrupar verificações relacionadas e usar ferramentas simples, soluções diretas e mecanismos existentes quando suficientes.
- Evitar auditorias integrais para mudanças delimitadas, relatórios intermediários extensos e conferências repetidas da mesma condição.
- Não repetir testes aprovados apenas para obter outro formato de saída ou campanhas equivalentes sem alteração relevante ou hipótese técnica justificável.
- Não criar pipelines, scripts, harnesses ou mecanismos de evidência desproporcionais à tarefa.
- Não economizar recursos omitindo verificações necessárias à segurança.

Comunicar resultados, decisões, limitações e próximos passos com objetividade. Diante de falha persistente, ausência de progresso ou investigação complexa, interromper tentativas especulativas e recomendar escalonamento.

## 6. Arquitetura e qualidade de implementação

Respeitar a arquitetura vigente em [ARQUITETURA_ARENAGO.md](docs/arquitetura/ARQUITETURA_ARENAGO.md), a organização modular, a separação de responsabilidades, os contratos e as regras de negócio.

- Verificar soluções existentes antes de criar componentes, serviços, hooks ou utilitários; evitar duplicação de lógica.
- Não introduzir abstrações, camadas ou dependências sem benefício concreto nem realizar refatorações estéticas fora do escopo.
- Preservar consistência entre domínios e compatibilidade com funcionalidades e registros históricos quando aplicável.
- Mudanças arquiteturais significativas dependem de decisão explícita do responsável.
- Não tratar código demonstrativo antigo como fonte automática do fluxo autenticado vigente nem aplicar patches históricos automaticamente.

## 7. Frontend e interfaces

Preservar a organização React Native/Expo e reutilizar componentes, tokens, hooks, contextos e serviços adequados. Respeitar a identidade visual de cada perfil, design system, responsividade, acessibilidade, navegação, teclado, estados de carregamento, vazios e erros, feedback e confirmação de operações relevantes.

- Usar os dados reais da API; não substituí-los por mocks ou números demonstrativos no produto.
- Não apresentar estado local como confirmação definitiva de operação remota.
- Preservar mecanismos de concorrência, recuperação, polling e persistência de intenções.
- Considerar todos os perfis consumidores ao alterar componentes compartilhados. Uma mudança visual Admin não autoriza modificar Staff ou Participante.
- Usar a referência visual aprovada como orientação principal, respeitando as restrições técnicas.
- Distinguir inspeção de código, testes de propriedades e homologação visual nativa. Não declarar homologação visual apenas com leitura de código ou testes simulados.

## 8. Backend, API e regras de negócio

O backend é a autoridade sobre identidade, autorização, elegibilidade, estado operacional, relógio, transações, integridade e resultados persistidos. Previsões e restrições do frontend não substituem verificações do servidor.

- Preservar controllers, services, DTOs, guards e padrões de validação vigentes.
- Não alterar contratos HTTP silenciosamente. Mudanças autorizadas devem considerar entradas, respostas, erros, consumidores, compatibilidade, autorização, idempotência e concorrência.
- Não transformar timeout, falha de rede ou resposta incerta em confirmação de sucesso ou de falha transacional.
- Preservar reconsulta, recuperação e deduplicação. Estado local ou recibo antigo não substitui estado persistido e autorização atual.
- Não enfraquecer schemas, constraints, transações ou locks para contornar testes.
- Não inventar regras de negócio; usar decisões vigentes e encaminhar divergências materiais ao responsável.

## 9. Segurança e privacidade

Preservar autenticação, autorização, sessões, refresh tokens, TOTP, recuperação de acesso, revogação, isolamento de identidade, auditoria e proteção contra operações duplicadas. Identificadores, papéis ou estados enviados pelo cliente não constituem autorização suficiente.

- Não registrar ou expor senhas, tokens, segredos TOTP, chaves privadas, credenciais de banco, URLs autenticadas ou dados pessoais desnecessários.
- Não incluir segredos em arquivos versionados ou variáveis públicas Expo. Usar exemplos seguros e credenciais sintéticas.
- Consultar configurações reais somente quando indispensável e expressamente autorizado, sem reproduzir valores sensíveis.
- Não reduzir controles de segurança para facilitar desenvolvimento, testes ou homologação.
- Não declarar conformidade LGPD integral, anonimização efetiva, ausência de vulnerabilidades ou prontidão de produção sem evidência suficiente.

Problemas críticos de segurança ou integridade exigem comunicação ao responsável e revisão especializada.

## 10. PostgreSQL, Neon e migrations

Distinguir bancos locais dedicados, bancos de testes, o ambiente remoto de desenvolvimento/homologação e produção, quando existente. Neon é a infraestrutura remota de persistência; uma configuração ou migration versionada não autoriza acesso ou execução remota.

**Integrações PostgreSQL físicas exigem autorização explícita para cada campanha**, além da seleção do executor de validação. Antes de iniciar fixtures, cumprir o preflight abaixo. A identificação do destino e a conferência das URLs devem preceder a conexão:

1. Identificar o banco dedicado autorizado e confirmar `NODE_ENV=test`.
2. Conferir as URLs exigidas pela guarda, host, porta, nome exato do banco e identidade da conexão, sem expor credenciais.
3. Confirmar `current_database()`, role, privilégios e condições estruturais exigidas pela suíte.
4. Autenticar as migrations necessárias, incluindo timestamps e hashes físicos. Respeitar prefixos históricos intencionais; não aplicar migrations automaticamente.
5. Inspecionar fixtures e limpeza: sem limpeza global, preservando registros preexistentes, inclusive Admins históricos.
6. Registrar snapshots ou fingerprints quando necessários à comprovação da integridade de dados históricos importantes.

Se qualquer confirmação falhar, houver migration ausente ou risco de alteração indevida, interromper a operação. Não usar produção, homologação ou banco compartilhado para testes sem autorização específica. Não enfraquecer guardas nem trocar o destino por fallback.

Não executar migrations, seeds, `DROP`, `TRUNCATE`, resets, exclusões abrangentes, limpeza global ou alterações de registros reais por iniciativa própria, durante validações ou como efeito automático de instalação ou deploy. Operações de banco exigem autorização específica de destino e escopo, com as guardas preservadas. Preparar uma migration não autoriza sua aplicação.

Não editar migrations históricas aplicadas, hashes físicos ou bytes LF/CRLF para contornar divergências. Uma alteração de schema autorizada deve considerar migrations, constraints, compatibilidade, integridade e impacto operacional. Não criar backups ou cópias do banco sem autorização.

## 11. Testes e validações

### Autorização e preparação

Executar validações automatizadas somente com escopo autorizado e confirmação do responsável de que Luna Medium está selecionado. Não presumir a seleção nem executar campanhas com outro modelo; preparar os comandos para execução pelo responsável. Separar implementação, revisão estática, revisão crítica, execução de testes, homologação manual e validação remota.

Com Luna Medium, são permitidos os comandos autorizados de testes unitários, HTTP simulados, testes focados, regressões unitárias, typecheck de produção e testes, ESLint, build local não destinado a distribuição e verificações estáticas Git. PostgreSQL físico segue adicionalmente a seção 10.

Antes da execução:

1. Inspecionar comandos, scripts e efeitos indiretos; confirmar que não acionam migrations, seeds, limpeza de banco, scripts destrutivos ou operações externas inesperadas.
2. Confirmar diretório, branch e preservação das alterações existentes.
3. Configurar ambiente isolado, com credenciais sintéticas e sem carregamento acidental de segredos reais nos testes simulados.
4. Selecionar testes proporcionais ao risco: dirigidos para mudanças delimitadas; regressões adicionais por dependência; campanhas amplas apenas quando justificadas.

É proibido contornar restrições executando testes indiretamente por comandos aparentemente inofensivos. Inspeções estáticas de arquivos e Git pertinentes à implementação ou revisão são permitidas; em tarefas documentais, usá-las sem executar testes de aplicação desnecessários.

### Resultados e falhas

- Registrar comandos, versão, arquivos selecionados, casos efetivamente executados, aprovados, falhos, ignorados, cancelados e TODOs, duração e códigos de saída reais. Preservar logs, stdout/stderr e sinais ou erros do executor quando aplicáveis.
- Não inferir aprovação de logs parciais, zero casos ou ausência de mensagens de erro. Distinguir falha de inicialização do executor de falha funcional.
- Não somar campanhas sobrepostas como casos únicos nem atribuir exit code fictício a resultados de processos diferentes.
- Antes de corrigir uma falha, confrontar instrução, fase, código, fixture, schema e especificação. Não alterar expectativas apenas para aprovar, excluir testes, enfraquecer asserções ou substituir integração física por mocks.
- Apresentar diagnóstico inicial e indicar se a correção exige outro modelo. Não modificar regras de negócio ou migrations nem corrigir bugs complexos fora do escopo durante a validação.
- Diante de ENOMEM ou outro bloqueio ambiental recorrente, preservar as evidências e fornecer execução manual compatível, sem sucessivas tentativas sem hipótese técnica.

Distinguir testes simulados, integração física, homologação visual e comprovação remota. Uma aprovação não comprova automaticamente as demais etapas.

## 12. Git, branches e infraestrutura

`develop` é a branch de integração e desenvolvimento; `main`, a versão consolidada após revisão. GitHub mantém o versionamento, Render hospeda a API, Neon a persistência remota e Expo o desenvolvimento/homologação do app. Distinguir esse ambiente de produção.

- Conferir branch, HEAD e working tree antes de alterações. Preservar arquivos modificados e não rastreados.
- São permitidas inspeções Git não destrutivas pertinentes à tarefa, como `git status`, `git diff`, `git diff --check` e `git apply --check` em contexto seguro.
- Não executar `git add`, `git commit`, `git push`, `git reset`, `git merge`, `git rebase`, `git clean`, force push ou reescritas do histórico. O versionamento e a publicação Git permanecem sob responsabilidade do usuário, utilizando VSCode, terminal ou outra ferramenta autorizada.
- Ao preparar uma mensagem de commit, usar Conventional Commits com descrição em português.
- Não trocar branch, atualizar referências remotas ou realizar operações equivalentes que possam afetar trabalho local sem autorização.
- Não executar deploy, alterar variáveis remotas, reiniciar serviços ou modificar infraestrutura sem autorização específica. Autorização de implementação não autoriza publicação.
- Não iniciar servidores para mera inspeção; conferir efeitos de instalação e inicialização antes de comandos autorizados.
- Não criar backups, branches temporárias remotas ou cópias de bancos sem autorização.

Na entrega, informar se a publicação exige migration, deploy ou apenas atualização Git. Não sugerir deploy backend quando não houver alteração que o justifique.

<a id="responsabilidades-documentais-permanentes"></a>

## 13. Responsabilidades documentais permanentes

| Referência | Responsabilidade |
| --- | --- |
| [Planejamento](docs/geral/PLANEJAMENTO_ARENAGO.md) | Futuro do produto, requisitos desejados, propostas, melhorias aprovadas e decisões pendentes, com fonte e estado decisório. |
| [Panorama](docs/geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md) | Estado funcional presente por perfil e domínio, capacidades completas ou parciais, regras vigentes e limites. Distinguir implementação, integração, homologação e disponibilidade operacional. |
| [Arquitetura](docs/arquitetura/ARQUITETURA_ARENAGO.md) | Estrutura técnica vigente do frontend, backend, persistência, integração, segurança e infraestrutura. |
| [API](docs/arquitetura/API_ARENAGO.md) | Contratos HTTP, entradas, respostas, erros, autorização e restrições por operação. |
| [Dicionário PostgreSQL](docs/arquitetura/DICIONARIO_POSTGRESQL_ARENAGO.md) | Persistência, relacionamentos, integridade e evolução por migrations. |
| [QA](docs/qa/QA_ARENAGO.md) | Testes, evidências, validações e homologações, com versão, proveniência e escopo. |
| [README raiz](README.md), [app](app/README.md) e [backend](backend/README.md) | Apresentação, configuração e execução do produto ou módulo. |
| Relatórios de implementação | Histórico das entregas, decisões, correções e evidências por tarefa, nas categorias correspondentes de `docs/`. |
| [Índice central](docs/README.md) | Organização, classificação e localização documental. |

Atualizar as referências pertinentes quando a tarefa alterar seu conteúdo, sem acumular intencionalmente atualizações para uma consolidação futura. Uma pequena alteração não exige revisar todos os documentos.

Não inventar funcionalidades, requisitos, prioridades, prazos ou aprovações. Não apresentar propostas como capacidades implementadas nem classificar uma capacidade como parcialmente implementada apenas pela ausência de homologação. Preservar decisões substituídas e requisitos históricos com rastreabilidade, sem convertê-los automaticamente em pendências atuais. Não modificar evidências históricas para adequá-las ao comportamento atual.

## 14. Relatórios, evidências e entrega

Para tarefas de implementação, manter um relatório `<TASK>_IMPLEMENTACAO.md` na categoria pertinente de `docs/` e uma evidência única `qa-evidence/<TASK>-changes.diff`. Respeitar convenções existentes; atualizar o mesmo patch após correções, sem cópias equivalentes com sufixos de revisão ou timestamps.

- Incluir no patch os arquivos novos não rastreados, modificados e removidos da tarefa. Usar `diff --git`, caminhos relativos e UTF-8 sem BOM, com compatibilidade com `git apply`.
- Excluir segredos, `.env` e variantes, dependências instaladas, temporários, outros patches e mudanças alheias à tarefa. Preservar patches históricos.
- Verificar aplicação sobre a base correta em cópia isolada e comparar a reconstrução com os arquivos finais, sem alterar o índice real. Preservar os espaços estruturais necessários ao formato do patch.
- Usar evidência proporcional em tarefas pequenas, documentais ou mecânicas; a dispensa de relatório ou patch depende de instrução explícita do responsável. Não gerar arquivos de patch de evidência para simples alterações documentais ou de configuração quando houver dispensa explícita do responsável. Essa dispensa não impede inspeções estáticas com `git diff` e `git diff --check`.
- Distinguir validação executada pelo agente com autorização, execução manual do responsável, resultado histórico reutilizado, inspeção estática e validação não executada.
- Nunca fabricar resultados ou declarar aprovação, homologação ou prontidão sem comprovação. Registrar limitações e proveniência das evidências.

A entrega deve informar o que mudou, arquivos relevantes, decisões técnicas, validações e resultados, pendências, riscos e necessidade de migration, publicação ou deploy. Deixar os arquivos para revisão e versionamento manual. Não alterar o estado remoto apenas para encerrar uma tarefa local.

## 15. Revisão crítica, escalonamento e conflitos

Segurança, autenticação, permissões, concorrência, idempotência, transações e integridade de dados exigem revisão de contratos, código, invariantes e testes preparados. Recomendar GPT-6.1 Sol ou GPT-6 Astra, com raciocínio High ou Extra High conforme a dificuldade.

Se Luna Medium identificar deadlocks, condições de corrida, falhas de autorização, inconsistência transacional, risco de perda ou corrupção de dados, contradições arquiteturais ou falhas persistentes sem causa evidente, interromper correções especulativas e recomendar investigação com Sol ou Astra. Não repetir testes sem hipótese técnica justificável.

O modelo mais poderoso não amplia o escopo autorizado. Após a revisão, retornar a Luna Medium, mediante seleção e confirmação do responsável, para as validações necessárias.

Prompts específicos podem restringir ainda mais as operações permitidas. Orientações genéricas, relatos históricos e exemplos de comandos não ampliam permissões sobre bancos, produção, operações destrutivas ou publicação. A decisão do responsável deve ser explícita para a operação e o ambiente; não inferir exceções.

Em conflito material com uma política permanente de segurança, comunicar a divergência e não realizar a operação indevida. Decisões posteriores comprovadas prevalecem sobre procedimentos históricos superados, preservando as restrições de segurança vigentes.
