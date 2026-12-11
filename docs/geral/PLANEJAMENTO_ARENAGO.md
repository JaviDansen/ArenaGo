# ArenaGO — reconciliação das decisões de produto

Referência: 10/12/2026, `develop`, commit `18bb819751aa473aa37bffea4542cdfc57a14410`. Este documento reconcilia requisitos existentes; não cria roadmap ou autorização de execução. O planejamento original foi anteriormente incorporado ao Panorama e preservado em [DOCUMENTO_ARENAGO_HISTORICO_V0_7_12.md](../historico/DOCUMENTO_ARENAGO_HISTORICO_V0_7_12.md). Não havia um arquivo versionado com este nome na baseline.

## Responsabilidades das fontes

O [Panorama](PANORAMA_ARENAGO_IMPLEMENTACAO.md) descreve o produto atual. A [Arquitetura](../arquitetura/ARQUITETURA_BACKEND_ARENAGO.md) descreve implementação e contratos. O planejamento histórico mantém as decisões D01–D11, C-01–C-15, DA-01–DA-03 e RA-01. Quando uma decisão foi substituída, a tabela abaixo identifica a regra vigente e sua evidência. Datas e pendências em relatórios antigos valem para as versões de cada campanha.

## Requisitos reconciliados

| Requisito ou decisão | Estado atual | Fonte de implementação/evidência |
| --- | --- | --- |
| DA-01/DA-02: monólito modular NestJS, TypeScript, PostgreSQL e Drizzle | Implementado; sem exigência de microsserviços, Fastify ou Redis | `backend/src/app.module.ts`, [Arquitetura](../arquitetura/ARQUITETURA_BACKEND_ARENAGO.md) |
| Identidade real, precedência Admin > Staff > Participante e sessão única | Implementado; precedência visual não concede autorização | [Sessão](../seguranca/AUTH_STABLE_SESSION_BINDING_IMPLEMENTACAO.md), `app/screens/auth/AuthSessionGate.js` |
| Cadastro, confirmação de e-mail e recuperação DA-03 | Implementados, incluindo redefinição e revogação de sessões. Entrega depende do transporte de e-mail configurado | [PARTICIPANTE-03](../participante/PARTICIPANTE_03_IMPLEMENTACAO.md), `backend/src/auth/password-reset.controller.ts` |
| Admin com TOTP; bootstrap restrito; convite de outros administradores | Implementados; o onboarding deixou de ser exclusivo do primeiro Admin | [ADMIN-12](../admin/ADMIN_12_IMPLEMENTACAO.md), `backend/src/auth/totp-enrollment.controller.ts` |
| Recuperação/reset geral de TOTP e contingência sem segundo Admin | Não comprovados como fluxo geral entregue. Códigos de recuperação existem; não equivalem a reset administrativo | Planejamento histórico, módulos Auth e ADMIN-12 |
| Dois administradores aptos antes de evento real | Diretriz de operação; proteção contra retirar o último apto não garante automaticamente dois | [T6.1-D](../seguranca/T6_1_D_IMPLEMENTACAO.md) |
| Questionário e jogos; snapshot por participação | Implementados; alteração de perfil não reescreve snapshots | Schemas, `profile-questionnaire.service.ts`, relatórios Participante |
| Código/QR, fila externa, chamada e entrada efetiva | Integrados à API; cadastro na fila não é entrada na Arena | [Controle de entrada](../staff/STAFF_ENTRY_CALL_FLOW_IMPLEMENTACAO.md) |
| Fila interna FIFO e atendimento por estação; desistência C-15 | Implementados; desistir da fila não finaliza a participação | Relatórios E07/E08, serviços de fila e ciclo de vida |
| Encerramento imediato/controlado, scheduler e prazos | Implementados; encerramento lógico não mede saída física | `backend/src/events/event-closure.policy.ts`, E08.6–E08.8 |
| Histórico/avaliação, edição e primeiro comentário tardio D08 | Integrados e homologados nos escopos registrados | PARTICIPANTE-03, REFINAMENTO-01/02 |
| Gestão administrativa real de eventos, estrutura, Staff e operação | Implementada; classificação antiga de 14 telas demonstrativas foi superada | ADMIN-01–12, REFINAMENTO-03 |
| Catálogo obrigatório para novas experiências | Implementado via `templateId`; leitura/operação de legados sem vínculo preservada | REFINAMENTO-03 T03/T04 |
| Fotografias de eventos | Removidas do escopo por decisão posterior. Somente ícone opcional e localização textual; sem upload ou serviço de imagem | REFINAMENTO-03 T03 |
| Estações padrão de modelos | Implementadas em `default_stations`, migration 0014. Copiadas na criação de experiência, sem sincronização destrutiva posterior | REFINAMENTO-03-R1 |
| Remoção de estações antes do início/sem inscrições | Regra substituída na R2.13: permitida até primeira entrada persistida de qualquer participação do evento, respeitando encerramento, prazo e histórico da estação | `backend/src/events/admin-station-removal.ts`, REFINAMENTO-03-R2 |
| Edição unificada de nome/ícone/localização | Implementada em um PATCH. Todos bloqueados após participação registrada; não só o nome. Sem `expectedUpdatedAt` nesse contrato | REFINAMENTO-03-R2 R2.19 |
| BI individual/consolidado e perfis demográficos | Implementados com bases distintas, snapshots e versões; não usar população de duração como usuários distintos | REFINAMENTO-03 T02/T05/T06, ADMIN-09–11 |
| RA-01: exportar resultados | PDF e CSV agregados implementados; Drive/XLSX não fazem parte da entrega | ADMIN-11 |
| Push de chamadas | Infraestrutura e opt-in implementados; provider `none` padrão. Distribuição nativa/credenciais e entrega física não inferidas de testes | PARTICIPANTE-02 e configuração push |
| Identidade visual dos três perfis | Refinamentos 01/02/03 e R1/R2 entregues; homologação visual final R2 aceita pelo responsável em 10/12/2026 | [Relatório R2](../refinamentos/REFINAMENTO_03_R2_IMPLEMENTACAO.md) |

## Decisões e comprovações ainda abertas

Permanecem sem resolução documental suficiente: política integral de privacidade/retenção/anonimização e tratamento de menores; contingência e recuperação geral de TOTP; distribuição nativa e instalação do candidato final; capacidade operacional/carga, observabilidade e recuperação de desastre; comprovação atual da topologia de proxy confiável; prova independente de teste remoto autenticado após a publicação final. Não há autorização para implementar essas frentes nesta consolidação.

O [registro anterior do Panorama](../historico/PANORAMA_ANTES_CONSOLIDACAO_2026_12_10.md) preserva a transcrição detalhada das decisões e o estado antigo, inclusive afirmações hoje superadas. A aceitação dos refinamentos não certifica prontidão de produção nem conformidade LGPD integral.

## Rastreabilidade D01–D11 e C-01–C-15

As descrições integrais originais permanecem no planejamento histórico; esta matriz atualiza sua situação sem criar requisitos.

| ID | Regra e reconciliação atual |
| --- | --- |
| D01 | Fila FIFO por experiência, múltiplas estações e resolução de chamada: implementado. Sem prioridade especial/transferência arbitrária. |
| D02 | Sair da espera externa cancela e perde posição; novo ingresso é nova participação: implementado. |
| D03 | Uma participação corrente; finalizar Arena e desistir só da fila são comandos distintos: implementado; avaliar exige conclusão Staff. |
| D04 | Admin global, Staff por evento, papéis acumuláveis: implementado com gestão real. Jogar como participante a partir de conta Admin continua sem decisão de produto comprovada; navegação exclusiva não resolve essa intenção. |
| D05 | Conclusão/ausência manual e reinserção apenas antes do corte: implementado; ausência não é resultado técnico separado. |
| D06 | Desligar fila externa libera aguardando; religar afeta novas participações: implementado; regras de chamadas pendentes são transacionais. |
| D07 | Cortes oficial/operacional, margem 0–60 min, sem reabertura: implementado. Evidência não certifica presença física até o horário lógico. |
| D08 | Uma avaliação elegível por participação; envio 30d, edição 7d, primeiro comentário tardio até 30d do envio: integrado. |
| D09 | Fechamento imediato/controlado e auditoria implementados. A intenção histórica de antecipar novamente um encerramento controlado já solicitado não é aceita como novo comando: AdminCloseService trata closure existente como event_already_closed. Divergência mantida para decisão, sem alterar código. |
| D10 | Snapshots e BI agregado implementados; exclusão/anonimização/retenção integral e menores sem comprovação completa. |
| D11 | Avisos no app/polling/vibração implementados; push posteriormente implementado opcionalmente, com entrega/distribuição próprias. |
| C-01 | Ausência após corte não reinsere: preservado. |
| C-02 | Margem opcional 0–60 min: preservada; não presumir sempre 1h. |
| C-03 | Fechamento imediato encerra pendências e preserva conclusões: implementado. |
| C-04 | Retorno e avaliação elegível com Avaliar mais tarde: integrado; ressalvas físicas históricas mantidas. |
| C-05 | Readiness dinâmica antes de abrir/admitir; não exige Staff conectado: integrada ao Admin real e servidor. |
| C-06 | Conta precede questionário; questionário incompleto encaminha ao fluxo correspondente: implementado. |
| C-07 | Histórico individual só pode ter retenção anônima mediante validação real: política completa pendente. |
| C-08 | FIFO/atomicidade/idempotência/relógio servidor: implementados; não inferir garantia universal de concorrência dos mocks. |
| C-09 | Perfil mutável, versão e snapshot por participação; pendência derivada: implementado. |
| C-10 | Código imutável/único histórico e normalização: implementado no contrato. CHECK SQL de upper/btrim não cobre toda a gramática JavaScript; diferença já registrada, sem migration nova nesta tarefa. |
| C-11 | Refresh consumido reapresentado revoga sessão, sem alterar participação: preservado. |
| C-12 | Fechamento controlado finaliza espera externa e mantém apenas operação interna elegível até prazo: implementado. |
| C-13 | Configuração preserva restrições por operação. O código atual permite criar/renomear estação sob suas guardas próprias; experiências e metadata continuam bloqueadas por participação. Remoção de estação foi substituída expressamente na R2.13 pela primeira entrada persistida, respeitando histórico/encerramento/prazos. Não aplicar uma proibição genérica anterior a todas as operações. |
| C-14 | Perda de capacidade bloqueia novas admissões, sem fabricar ausência/fechamento ou destruir posições: preservado. |
| C-15 | Retirada interna mantém participação ativa, resolve chamada/ponteiros atomicamente e não autoriza reingresso após corte: integrado. |

Além das pendências operacionais acima, D04, D09 e C-10 mantêm limites/decisões específicos que não foram resolvidos por esta atualização documental. Ver a [Arquitetura](../arquitetura/ARQUITETURA_BACKEND_ARENAGO.md) e os serviços linkados antes de interpretar o desenho antigo como contrato atual.