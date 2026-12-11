# ArenaGO — planejamento da evolução do produto

Referência de revisão em 10/12/2026, branch `develop`, base `f063722`. Este documento reúne requisitos futuros e decisões ainda abertas registrados nas fontes existentes. A autorização desta revisão é exclusivamente documental.

## Visão de evolução e classificação

A evolução registrada concentra-se em privacidade e recuperação de acesso, distribuição do aplicativo e preparação operacional. As capacidades já entregues são descritas no [Panorama](PANORAMA_ARENAGO_IMPLEMENTACAO.md). A [Arquitetura](../arquitetura/ARQUITETURA_ARENAGO.md) explica a estrutura vigente, e o [QA](../qa/QA_ARENAGO.md) conserva comprovações e limitações de validação.

| Classificação | Uso |
| --- | --- |
| Requisito aprovado a detalhar | Há uma decisão de produto registrada, com especificação ou execução futura ainda necessária. |
| Proposta aguardando decisão | Existe uma intenção documentada cuja aceitação ou alcance permanece aberto. |
| Em planejamento | Há trabalho de planejamento explicitamente registrado. |
| Em implementação | Há execução atual comprovada para o item futuro. |
| Questão de prontidão ou comprovação | A fonte registra uma condição operacional ou uma evidência faltante. Sua presença não autoriza uma nova funcionalidade. |

Esta revisão não atribui prioridades, prazos ou responsáveis. As fontes consultadas não comprovam novos itens futuros em implementação. As anotações de implementação futura nos documentos antigos devem ser lidas junto da reconciliação, pois várias entregas ocorreram posteriormente.

## Participante

D10 e C-07 registram o requisito de tratamento de exclusão de conta e de contribuições estatísticas seguras, subordinado à definição de retenção, anonimização e direitos dos titulares. O fluxo integral permanece a detalhar e validar. O desenho deverá considerar participação e sessões, conforme a decisão já registrada na seção de segurança abaixo.

A disponibilização de notificações de chamadas em aparelhos distribuídos depende da frente de distribuição e configuração operacional. A infraestrutura de push já entregue é descrita no Panorama. As fontes não registram outra nova funcionalidade específica do Participante aprovada e ainda pendente nesta revisão.

## Staff

O desenho de origem e retenção de intenções registra decisões e limites para recuperação segura e eventual expurgo. Qualquer evolução deverá seguir o [desenho especializado](../staff/STAFF_IDEMPOTENCY_ORIGIN_RETENTION_DESIGN.md) e a validação de sua implementação efetiva. A existência de uma lacuna de comprovação não constitui aprovação para refazer a infraestrutura.

Não foram identificados outros requisitos futuros formalmente registrados para novas telas ou operações Staff nas fontes reconciliadas.

## Admin

| ID e classificação | Decisão pendente | Fonte e limite |
| --- | --- | --- |
| D04 — proposta aguardando decisão | Definir se e como uma conta Admin poderá jogar como Participante. | Papéis acumuláveis e precedência visual existem, mas não resolvem essa intenção de produto. |
| D09 — proposta aguardando decisão | Resolver a intenção histórica de antecipar novamente um encerramento controlado já solicitado. | A regra vigente trata fechamento existente como `event_already_closed`. Esta questão não autoriza novo comando nem mudança da regra. |
| Recuperação geral de TOTP — questão de segurança a especificar | Definir recuperação/reset e contingência quando os mecanismos disponíveis não bastarem. | Convite de ativação e códigos de recuperação não comprovam um fluxo geral de reset entregue. |

Não há nova implementação de fotografias planejada. Sua remoção do escopo foi uma decisão explícita, preservada no registro histórico. A entrega atual contém ícone opcional e localização textual.

## Segurança e privacidade

D10 e C-07 aprovam a diretriz de preservar apenas contribuições estatísticas efetivamente seguras quando aplicável e de tratar os dados identificáveis conforme sua finalidade. Permanecem em aberto bases legais, prazos, responsabilidades, direitos dos titulares, proteção de menores, exclusão, retenção, anonimização validada e tratamento de comentários e pequenos grupos. Esses pontos exigem especificação própria antes de concluir o fluxo integral.

O planejamento histórico registra a diretriz de pelo menos dois administradores aptos para operação real. A proteção técnica do último Admin não substitui essa preparação. Recuperação geral de TOTP e contingência exigem definição dos procedimentos aplicáveis. Fontes em [D10/C-07 e diretrizes de segurança](../historico/DOCUMENTO_ARENAGO_HISTORICO_V0_7_12.md#9-registro-de-decisões-de-negócio--d01-a-d11-e-c-01-a-c-15) e [T6.1-D](../seguranca/T6_1_D_IMPLEMENTACAO.md).

## Infraestrutura e capacidade operacional

As fontes registram necessidades de comprovação de capacidade/carga, observabilidade, recuperação de desastre e topologia efetiva de proxy confiável. São condições de prontidão operacional a especificar ou comprovar, sem decisão registrada nesta revisão sobre novos serviços, ferramentas ou fornecedores.

O percurso remoto autenticado após a publicação final continua como questão de comprovação em [QA](../qa/QA_ARENAGO.md#estado-remoto-e-produção). A existência de Render/Neon no ambiente de desenvolvimento está descrita no Panorama e na Arquitetura.

C-10 registra a diferença entre a gramática canônica de código de ingresso e o CHECK SQL parcial. Uma eventual restrição adicional requer avaliação dos dados e decisão própria. Não há migration autorizada por esta revisão.

## Distribuição e disponibilização

Distribuição nativa, assinatura, publicação em lojas, instalação do candidato final e entrega física de push ainda dependem de configuração, decisões e evidências específicas. O planejamento histórico permite a evolução de avisos para push, e a implementação posterior de transporte não comprova essas etapas de disponibilização. Nenhuma data de produção ou de loja está definida neste documento.

## Melhorias aprovadas e propostas

Os requisitos aprovados a detalhar são os de privacidade D10/C-07 e as diretrizes operacionais citadas. D04 e D09 permanecem decisões abertas. Não foram identificadas outras melhorias futuras aprovadas, propostas ainda não aprovadas ou trabalhos em planejamento com detalhamento comprovado que devam ser adicionados nesta rodada.

## Rastreabilidade das decisões

A matriz completa D01–D11, C-01–C-15, DA-01–DA-03 e RA-01, com formulações históricas, reconciliação e evidências posteriores, foi preservada no [apêndice datado da consolidação documental](../consolidacoes/CONSOLIDACAO_DOCUMENTAL_01_IMPLEMENTACAO.md#apêndice--rastreabilidade-histórica-preservada-em-10122026). O [planejamento histórico integral](../historico/DOCUMENTO_ARENAGO_HISTORICO_V0_7_12.md) permanece disponível.

O ingresso de novo item neste planejamento exige fonte e estado decisório identificáveis. Limitações técnicas e evidências ausentes permanecem nas referências correspondentes até que uma decisão de evolução esteja registrada.
