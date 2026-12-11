# ArenaGO — panorama do produto implementado

Referência de revisão em 10/12/2026, branch `develop`, base documental `f063722`. A implementação funcional consolidada foi identificada na auditoria em `18bb819`. Os [relatórios de entrega](../README.md) conservam o histórico por versão.

## Visão geral

O ArenaGO gerencia eventos presenciais de entretenimento e jogos. Participantes ingressam nos eventos, aguardam em filas, usam experiências atendidas por estações e avaliam suas participações. Staff autorizado organiza entradas e atendimentos. Admins configuram o evento, o catálogo e os acessos e acompanham resultados agregados.

Os três perfis usam o mesmo estado persistido. O aplicativo apresenta informações e executa os comandos permitidos. O servidor confirma identidade, autorização, tempo, elegibilidade e resultados.

## Como ler o estado das capacidades

| Classificação da implementação | Significado |
| --- | --- |
| Implementada | O percurso funcional está presente no código e conectado às operações correspondentes. |
| Implementada com limitações | A capacidade existe e seus limites funcionais estão explicitados. |
| Parcialmente implementada | Existe apenas parte do alcance funcional declarado. |

Integração, validação automatizada, homologação manual, publicação e disponibilidade operacional são evidências próprias. Uma homologação pendente não altera, por si só, a classificação da implementação. Campanhas e seus escopos estão no [QA consolidado](../qa/QA_ARENAGO.md).

## Participante

| Capacidade | Implementação e comportamento atual |
| --- | --- |
| Cadastro e autenticação | **Implementada.** Cadastro com nome, e-mail e senha, login, confirmação e reenvio de e-mail e recuperação de senha. Redefinir a senha invalida sessões e exige novo login. |
| Entrega de e-mail | **Implementada com limitações.** O transporte depende de configuração e disponibilidade. A resposta pública protege a privacidade e não confirma que a mensagem chegou ao destinatário. |
| Questionário e perfil | **Implementada.** Questionário em três etapas com retomada, jogos e edição dos dados autorizados. Cada participação preserva o contexto do questionário da época. E-mail e papéis não são alterações livres do perfil. |
| Código e QR Code | **Implementada.** Consulta autenticada do evento, confirmação de elegibilidade e ingresso com proteção contra duplicação. O código identifica o evento e não autentica a pessoa. |
| Espera externa e entrada | **Implementada.** Conforme a fila externa, a participação aguarda ou registra entrada direta. Uma inscrição em espera ainda não é entrada na Arena. |
| Filas e atendimento | **Implementada.** Consulta de experiências e estações, entrada na fila interna, posição e chamada. A ordem é FIFO por experiência. Chamadas e atendimento dependem do Staff autorizado. |
| Desistência e saída | **Implementada.** Cancelar espera externa, sair só da fila interna e finalizar a participação são ações diferentes. Sair apenas da fila interna mantém a pessoa na Arena. |
| Histórico e avaliações | **Implementada.** Histórico, detalhes, experiências concluídas, nota de uma a cinco estrelas e comentário opcional. Participações anteriores e múltiplas continuam acessíveis no histórico. |
| Home e recuperação de pendências | **Implementada.** Correlaciona participação atual, retorno após finalização e avaliações. Mostra estrelas apenas com nota válida. Falha ao consultar pendências apresenta mensagem e nova tentativa, sem afirmar ausência de pendências. |
| Estatísticas pessoais | **Implementada.** Conta participações com entrada registrada e soma minutos válidos de participações finalizadas. A espera externa não acrescenta tempo de Arena. |
| Avisos e notificações | **Implementada com limitações.** Avisos no app, vibração e infraestrutura opcional de push sinalizam chamadas. A entrega física de push depende de configuração e distribuição próprias. O estado oficial sempre é consultado no servidor. |

As jornadas usam serviços reais da API. As evidências de integração e homologação têm seus recortes nos relatórios [PARTICIPANTE-03](../participante/PARTICIPANTE_03_IMPLEMENTACAO.md), [REFINAMENTO-01](../refinamentos/REFINAMENTO_01_IMPLEMENTACAO.md) e [REFINAMENTO-02](../refinamentos/REFINAMENTO_02_IMPLEMENTACAO.md).

## Staff

| Capacidade | Implementação e comportamento atual |
| --- | --- |
| Eventos autorizados | **Implementada.** Descoberta e seleção dos eventos com concessão vigente. Um identificador de rota não concede acesso. |
| Controle de entrada | **Implementada.** Consulta fila externa e chamada atual, chama o próximo e registra confirmação, ausência ou remoção. Exibe aguardando e efeitos da desativação da fila nos seus contextos operacionais. |
| Fila externa | **Implementada.** Pode desativar ou reativar a espera conforme autorização. Desativação libera quem aguarda, com tratamento das chamadas pendentes. Reativação afeta novos ingressos. |
| Experiências e estações | **Implementada.** Seleção de experiência e estação, fila compartilhada, disponibilidade da estação e aceitação de fila como controles distintos. |
| Atendimento | **Implementada.** Chamada, conclusão, ausência e remoção de ocorrência. Nova visita à mesma experiência gera outra ocorrência. A estação resolve a chamada pendente antes da seguinte. |
| Atualização e recuperação | **Implementada com limitações.** Atualização periódica e por gesto, recuperação de resultado incerto, proteção contra respostas antigas e bloqueio de comandos incompatíveis. Os limites de origem/retenção de intenções e de concorrência entre aparelhos estão na Arquitetura. |

As operações estão integradas à API com controle de permissão no servidor. A correção do ciclo de remontagem Android e as investigações de autorização têm histórico e evidências nos relatórios [REFINAMENTO-02](../refinamentos/REFINAMENTO_02_IMPLEMENTACAO.md), [REFINAMENTO-03](../refinamentos/REFINAMENTO_03_IMPLEMENTACAO.md) e no [QA](../qa/QA_ARENAGO.md#investigações-e-limites-preservados).

## Admin

A autenticação administrativa exige **senha seguida de TOTP ou código de recuperação**. Após a senha, um desafio temporário permite concluir o segundo fator. O convite de ativação é um fluxo distinto, usado na preparação da credencial do administrador.

| Capacidade | Implementação e comportamento atual |
| --- | --- |
| Acesso e permissões | **Implementada.** Identidade e concessão confirmadas no servidor, bootstrap restrito do primeiro Admin, busca de contas, concessão/revogação e convite de ativação TOTP conforme elegibilidade. Promover uma conta não ativa automaticamente o fator. |
| Home administrativa | **Implementada.** Acesso a eventos, criação, catálogo e usuários/permissões, com navegação inferior preservada. |
| Criação de eventos | **Implementada.** Cadastro por etapas com nome, código, fuso, horários, fila externa, ícone opcional e localização textual opcional de até 240 caracteres. Fotografias foram retiradas do escopo. |
| Catálogo | **Implementada.** Criação, edição, arquivamento e reativação de modelos com ícones e estações padrão. Modelos arquivados deixam de ser opção para novas experiências e continuam legíveis nos vínculos históricos. |
| Experiências e estrutura | **Implementada.** Novas experiências exigem seleção do catálogo e herdam nome e estações padrão. Há proteção de duplicidade por modelo/evento. Experiências legadas sem vínculo continuam operáveis. |
| Estações individuais | **Implementada.** Adição, renomeação e remoção autorizada na estrutura do evento. Alterar uma estação não muda o catálogo nem outro evento. A disponibilidade continua sendo um controle operacional próprio. |
| Informações e acesso | **Implementada.** Nome, ícone e localização têm formulário e gravação unificados. Somente mudanças são enviadas. Código imutável, cópia e QR Code permanecem acessíveis conforme as regras. |
| Horários e encerramento | **Implementada.** Ajustes autorizados de programação, controle da fila externa e encerramento imediato ou controlado, com motivo, confirmação e restrições próprias. |
| Equipe do evento | **Implementada.** Concessões Staff por evento e consulta de elegibilidade, com autorização real. |
| Histórico | **Implementada.** Eventos efetivamente encerrados, pesquisa e filtros, resumo, comentários paginados e perfil agregado simplificado ou completo. |
| BI individual | **Implementada.** Contagens, ranking, avaliações, duração e perfil agregado. Atualização automática e pull-to-refresh, com estados de carregamento e falha. |
| BI consolidado e exportações | **Implementada com limitações.** Períodos, comparação de dois ou três eventos, ranking, perfis, PDF e CSV. Evolução compara entradas efetivas e participações únicas com escala comum. Limites de volume e incompatibilidades de versões são comunicados. |

As telas administrativas estão ligadas a serviços persistidos. Os detalhes de homologação por entrega constam em [ADMIN-01–12 no índice](../README.md), [REFINAMENTO-03](../refinamentos/REFINAMENTO_03_IMPLEMENTACAO.md), [R1](../refinamentos/REFINAMENTO_03_R1_IMPLEMENTACAO.md) e [R2](../refinamentos/REFINAMENTO_03_R2_IMPLEMENTACAO.md).

## Integração entre os perfis

O Admin prepara evento, catálogo, estrutura e equipe. A disponibilidade desses recursos determina se o Participante pode ingressar e entrar em uma fila. O Staff confirma entradas e resolve atendimentos. As conclusões habilitam avaliações nas condições previstas, e os resultados persistidos alimentam Histórico e BI.

Uma conta pode acumular papéis. A navegação autenticada prioriza Admin, depois Staff e Participante. Cada operação mantém suas próprias verificações de acesso. Dados de uma fila, estação ou evento não autorizam operar outro contexto.

Falha de rede ou de sessão não cancela participação nem altera uma posição por conta própria. Após recuperação, o aplicativo consulta o estado persistido antes de decidir os próximos comandos.

## Regras de negócio vigentes

### Participações, filas e atendimento

Uma conta tem no máximo uma participação corrente. Espera externa e participação ativa na Arena são etapas diferentes. A entrada efetiva fica registrada mesmo após saída ou finalização.

Sair da espera externa cancela aquela participação e perde a posição. Um novo ingresso permitido cria outra participação. Sair da fila interna mantém a participação ativa. Finalizar a participação resolve suas pendências e preserva conclusões anteriores.

A fila interna é compartilhada por experiência e segue FIFO. Disponibilidade de uma estação não significa ausência de atendimento pendente. Ausência pode reinserir ao fim da fila somente antes do corte efetivo permitido. Perda de Staff ou de capacidade bloqueia novos ingressos nos contextos afetados e preserva posições e resultados já existentes.

### Configuração e catálogo

A remoção de estação é permitida até a **primeira entrada persistida de qualquer participante do evento**, inclusive depois do início oficial e com inscrições sem entrada. Depois dessa primeira entrada, a saída ou finalização do participante não libera a remoção. Histórico operacional da estação, encerramento e prazo aplicável também bloqueiam. Entrada e remoção concorrentes são decididas no servidor.

Nome, ícone e localização do evento ficam todos bloqueados após participação registrada, inclusive espera externa. Sem confirmação da elegibilidade, a tela não os oferece como editáveis. Horários possuem regras próprias. O código de ingresso permanece único no histórico e imutável.

As estações padrão de um modelo são copiadas para a nova experiência. A estrutura do evento segue independente. Nenhuma alteração posterior do modelo sincroniza destrutivamente estações dos eventos.

### Prazos, encerramento e avaliações

No corte oficial ou administrativo efetivo, novos ingressos e novas inscrições em filas são bloqueados. A margem operacional permite resolver apenas as operações elegíveis e respeita o limite de até uma hora. O evento não reabre pela alteração posterior de um horário.

O encerramento imediato finaliza participações e cancela pendências preservando conclusões. O controlado finaliza a espera externa naquele instante e mantém a operação interna elegível até seu limite. O encerramento lógico não mede a presença física de uma pessoa.

A avaliação exige participação elegível e conclusão confirmada pelo Staff. Primeiro envio até 30 dias após finalização, edição até sete dias do envio e primeiro comentário tardio nas condições previstas até 30 dias do envio. Editar não reinicia os prazos nem duplica a avaliação.

### Significado dos indicadores

| Indicador | População |
| --- | --- |
| Participações | Todos os registros do evento, inclusive sem entrada. |
| Participações únicas por evento | Pessoas distintas com participação naquele evento. |
| Entradas efetivas | Participações com entrada na Arena registrada. Uma pessoa pode ter mais de uma. |
| Pessoas únicas no BI consolidado | Pessoas distintas com entrada efetiva no conjunto filtrado. |
| Tempo entre entrada e última experiência concluída | Participações com entrada e conclusão elegível, com população própria. |
| Tempo entre entrada e saída voluntária | Participações com saída voluntária elegível, com população própria. |

O BI mantém dados ausentes como indisponíveis e zero como valor observado. Não soma únicos por evento para calcular pessoas únicas do conjunto. O perfil agregado usa os snapshots históricos compatíveis, sem completar ausências com respostas atuais. Fórmulas e contratos estão na [Arquitetura](../arquitetura/ARQUITETURA_ARENAGO.md#bi-populações-e-agregação).

## Funcionalidades parciais e limites atuais

| Área | Situação atual |
| --- | --- |
| Exclusão, retenção e anonimização integral | **Parcialmente implementada no alcance de D10/C-07.** Há snapshots e agregações, mas o fluxo integral de direitos, exclusão e retenção compatibilizado com todos os dados não está comprovado como entregue. A parte existente não certifica anonimato ou conformidade integral. |
| Recuperação de acesso Admin | **Implementada com limitações.** Convite de ativação e códigos de recuperação existem. Reset geral de TOTP e contingência não têm fluxo integral comprovado. |
| Push | **Implementada com limitações.** Permissão, instalação e transporte existem. A configuração e a entrega em aparelhos têm dependências operacionais próprias. |
| Edição concorrente | **Implementada com limitações.** Informações do evento e catálogo usam proteção transacional e idempotência. Nem todo comando oferece comparação otimista de versão. |
| Recuperação de operações Staff | **Implementada com limitações.** Há intenções persistidas e consultas de resultado. Prova de origem, retenção e coordenação entre aparelhos têm os limites documentados. |

As decisões futuras estão no [Planejamento](PLANEJAMENTO_ARENAGO.md). Capacidade sob carga, recuperação de desastre, distribuição nativa e políticas integrais de privacidade permanecem sem comprovação completa de prontidão. A aprovação de uma campanha ou tela não amplia sua cobertura para todos os fluxos e ambientes.

## Disponibilidade operacional e evidências

O ambiente remoto informado é **ArenaGO-Develop**, destinado a desenvolvimento e homologação, com API NestJS no Render, PostgreSQL no Neon e aplicativo React Native/Expo. A base pública é `https://arenago-develop.onrender.com`. O aplicativo pode utilizá-la sem backend ou PostgreSQL locais.

O responsável informou publicação do backend e aplicação das migrations desse ambiente. A homologação visual final R2 foi aprovada por ele em 10/12/2026. Esta revisão não realizou consulta remota nem acrescentou comprovação de percurso autenticado pós-publicação. Produção e distribuição em lojas continuam sem conclusão declarada.

O [QA consolidado](../qa/QA_ARENAGO.md) identifica campanhas, proveniência e limites. Os [READMEs](../../README.md) orientam execução e configuração. A [Arquitetura](../arquitetura/ARQUITETURA_ARENAGO.md) explica os mecanismos técnicos. A [reconciliação histórica](../consolidacoes/CONSOLIDACAO_DOCUMENTAL_01_IMPLEMENTACAO.md#apêndice--rastreabilidade-histórica-preservada-em-10122026) preserva decisões substituídas sem convertê-las em regras atuais.
