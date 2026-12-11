# ArenaGO — panorama atual do produto e da implementação

Referência: **10/12/2026**, fuso America/Sao_Paulo. Baseline local verificada: branch `develop`, commit `18bb819751aa473aa37bffea4542cdfc57a14410`. Esta revisão foi exclusivamente documental e estática. O [índice central](../README.md) relaciona toda a documentação e distingue referências vigentes de registros históricos.

## Produto e arquitetura

O ArenaGO gerencia eventos presenciais de entretenimento e jogos: ingresso, filas, experiências, estações, atendimentos, avaliações e análise administrativa. Participante, Staff e Admin compartilham os mesmos eventos e registros persistidos; o servidor é a fonte da verdade sobre identidade, elegibilidade, tempo e resultados. Estado visual não substitui autorização ou confirmação de operação.

O aplicativo React Native/Expo usa serviços HTTP sob `/api/v1`. A API NestJS é um monólito modular com PostgreSQL, Drizzle ORM, transações, índices/constraints, auditoria e idempotência. Não há dependência arquitetural obrigatória de Redis, microsserviços ou serviço externo de imagens. Há envio de e-mail e transporte push opcionais configuráveis. Os diretórios de demonstração permanecem para compatibilidade, mas não representam o fluxo administrativo autenticado real.

| Camada | Versões verificadas nos manifests | Localização |
| --- | --- | --- |
| Runtime backend | Node `>=24.15.0`, TypeScript `6.0.3` | `backend/package.json` |
| API | NestJS `12.1.3`, CLI `12.0.8`, Express via platform-express | `backend/` |
| Banco | PostgreSQL via `pg ^8.23.1`, Drizzle ORM `^0.45.4`, Kit `^0.31.11` | `backend/src/database/`, `backend/drizzle/` |
| App | Expo `~58.0.23`, React Native `0.88.1`, React/DOM `19.3.0` | `app/package.json` |
| Navegação | Native `^7.4.1`, native-stack/bottom-tabs `^7.19.2` | `app/App.js`, `app/navigation/` |
| Testes | Node test runner, tsx, Supertest; Babel e renderer do QA | `app/tests/`, `backend/test/`, `qa/regression/` |

São versões declaradas, não uma execução ou inventário de pacotes instalado. PostgreSQL 18.6 aparece nas evidências locais anteriores; não foi consultado nesta revisão. Journal atual: **14 migrations; 28 tabelas de aplicação**. A tabela técnica de histórico do Drizzle não integra essas 28 declarações. Dicionário, rotas e contratos estão na [Arquitetura](../arquitetura/ARQUITETURA_BACKEND_ARENAGO.md).

## Como interpretar o estado

Implementação significa código presente; integração significa percurso ligado à API; validação automatizada é execução identificada por versão/escopo; homologação é observação manual atribuída; publicação é código/serviço informado ou conferido. Nenhum desses estados sozinho prova produção. Não são calculados percentuais de conclusão nem somadas campanhas sobrepostas.

## Jornada do Participante

1. Cadastro real com nome, e-mail e senha; login, confirmação/reenvio de e-mail e recuperação/redefinição de senha. Falha no transporte não simula entrega. Recuperação invalida sessões e exige novo login.
2. Questionário em três etapas, com retomada, perfil e jogos. Datas civis, normalização, versão e snapshots preservam o contexto histórico. É possível editar nome e respostas dentro dos contratos; e-mail/papéis não são atualização livre do perfil.
3. Entrada por código ou câmera QR: lookup autenticado, confirmação e ingresso idempotente. A participação pode aguardar na fila externa ou entrar diretamente conforme o estado oficial. O código de ingresso não é URL de autenticação.
4. Na Arena, consulta experiências/estações, entra na fila interna e acompanha posição e chamada. Desistir de uma fila interna não encerra a participação. Chamada/atendimento dependem de Staff autorizado e controles persistidos.
5. Saída voluntária, cancelamento externo e encerramento pelo evento seguem comandos próprios. Histórico e detalhes apresentam resultados, experiências concluídas e elegibilidade de avaliação.
6. Avaliação de 1 a 5 estrelas e comentário opcional, com janelas de envio/edição/primeiro comentário tardio. Respostas incertas são verificadas antes de reenvio. Home e histórico mostram estrelas somente com nota válida, tags e prazo quando aplicáveis; API antiga sem nota não recebe estrelas fictícias.
7. Home correlaciona participação atual, retorno após finalização e pendências. Avaliações anteriores/múltiplas continuam acessíveis pelo histórico. A retirada do cartão permanente de pendência preservou mensagem compacta de erro, nova tentativa e verificação, sem transformar falha em ausência de avaliações.
8. Perfil mostra estatísticas reais: participações com entrada na Arena e minutos de participações finalizadas; espera externa não soma tempo.

O polling da Arena e o recebimento de chamadas verificam contexto, foco e identidade. Vibração/notificação é sinal para consultar o estado oficial; não concede atendimento nem substitui leitura autenticada. Fontes: [Participante-03](../participante/PARTICIPANTE_03_IMPLEMENTACAO.md), [Refinamento-01](../refinamentos/REFINAMENTO_01_IMPLEMENTACAO.md), [Refinamento-02](../refinamentos/REFINAMENTO_02_IMPLEMENTACAO.md).

## Jornada do Staff

Login e identidade confirmada levam à descoberta de eventos autorizados por concessão vigente. Selecionar um evento estabelece contexto para painel, Controle de Entrada, experiências e estações. Parâmetros de rota não concedem acesso.

No Controle de Entrada, Staff acompanha a fila, chama o próximo e resolve a chamada persistida por `callId`, confirma entrada, ausência ou remoção e controla a fila externa. Contagem de aguardando e afetados por desativação têm bases próprias; uma chamada pendente também pode ser afetada. O resumo operacional redundante foi removido; contagem e controles permanecem nas seções operacionais.

Na estação, Staff consulta fila compartilhada da experiência e estado operacional, chama o próximo, conclui atendimento, registra ausência ou remove uma ocorrência. Disponibilidade da estação e aceitação da fila são controles distintos. Repetir legitimamente uma experiência gera nova ocorrência. A ordem FIFO e a exclusividade são decididas no banco, não pela ordem renderizada no app.

Leituras operacionais usam polling de 5s; fase/eventos, 60s nos stores correspondentes. Pull-to-refresh reutiliza as mesmas leituras e fica bloqueado durante POST crítico. Intenções persistidas, resultado incerto, troca de identidade e respostas tardias não autorizam POST duplicado. A correção R4 do REFINAMENTO-02 mantém RefreshControl estruturalmente montado desde a primeira renderização, preservando o painel e seu store no Android; as guardas internas continuam necessárias.

A antiga intermitência AUD-01/AUD-05 foi investigada e reescrita como sequência determinística na STAFF-R1/V1 do REFINAMENTO-03; não deve ser apresentada como causa administrativa confirmada nem como prova universal de ausência de falhas de autorização. Permanecem os limites históricos de origem/retenção de intenções e concorrência entre dispositivos descritos nos relatórios Staff.

## Jornada do Administrador

Acesso real por senha, TOTP ou código de recuperação, com identidade e concessão verificadas no servidor. Gestão de usuários inclui administradores, busca, concessão/revogação e convite de ativação TOTP conforme elegibilidade. Bootstrap do primeiro Admin é restrito; promoção não equivale a ativação automática do fator.

A Home administrativa é um painel real com acesso destacado a eventos, criação, catálogo e usuários/permissões. Logout é discreto e acessível; navegação inferior é preservada. Histórico, BI e gerenciamento usam serviços persistidos, não o antigo AdminDemoProvider.

| Área | Comportamento atual |
| --- | --- |
| Criação | Wizard com nome/código/fuso/horários/fila; ícone opcional validado e localização textual opcional até 240 caracteres. Fotografias foram excluídas do escopo. |
| Catálogo | Criar/editar/arquivar/reativar modelos; ícones controlados e estações padrão. Modelos arquivados não são seleção para criação nova; vínculos históricos continuam legíveis. |
| Experiências | Novas experiências exigem `templateId`, sem criação livre; nome vem do catálogo. Duplicidade por modelo/evento protegida. Experiências legadas sem vínculo continuam operáveis. |
| Estações | As estações padrão são copiadas para cada experiência do evento. Renomear, remover/adicionar no evento não edita o modelo nem outros eventos. Ações compactas respeitam `canRemove`. |
| Informações | Nome/ícone/localização reunidos, somente campos alterados em um PATCH; bloqueio integral após participação registrada, consulta incerta falha fechada, prazos e encerramento respeitados. Intenção e chave preservadas para reconciliação. |
| Horários/operação | Comandos separados para horários com versão, fila externa e encerramento; permissões, prazos, justificativas e confirmação continuam no servidor. Não existe botão global de salvamento. |
| Acesso | Copiar código e QR Code de dimensões equivalentes, ícones e rótulos acessíveis; código não é editável após criação. |
| Staff | Concessões por evento, consulta de elegibilidade e gestão com autorização real. |
| Histórico | Eventos encerrados com pesquisa/filtros, resumo, comentários paginados e perfil agregado simplificado/completo. |
| BI individual | Contagens separadas, ranking, avaliações, durações e perfil agregado. Polling/foco e pull-to-refresh, sem botão rotineiro Atualizar indicadores. |
| BI consolidado | Períodos, comparação de 2–3 eventos, ranking, perfis, PDF/CSV e evolução com duas séries reais: entradas efetivas e participações únicas por evento. Mesma coordenada horizontal, escala comum, segunda cor `#9CAAF5`; ausente não é zero. |

A R2.13 substituiu a regra temporal antiga de remoção de estação: pode remover antes da **primeira entrada persistida de qualquer participante do evento**, mesmo depois do início oficial ou com inscrições sem entrada. Após a primeira entrada, o bloqueio permanece mesmo se a participação terminou. Histórico operacional da estação, fechamento e limite `min(officialEndsAt, operationalDeadlineAt)` também bloqueiam. Entrada e remoção serializam no mesmo evento. Isso não amplia as permissões de edição geral de `update_event`.

O PATCH de informações ainda **não recebe `expectedUpdatedAt`**. Locks/transação e idempotência não equivalem a detecção otimista de toda edição concorrente. Não documentar controle de versão inexistente nesse endpoint; horários e outros comandos têm contratos próprios.

## Integração, persistência e métricas

`events → experiences → stations` descreve estrutura; `participations → queue_entries → service_sessions` descreve operação; avaliações e snapshots se vinculam à participação. Papéis Staff se vinculam ao evento; Admin é global. Relações compostas e unicidades parciais impedem cruzamento de contextos e múltiplas ocorrências correntes incompatíveis.

- `participations`: todos os registros de participação, inclusive sem entrada.
- `arenaEntries`: participações com `arena_entered_at` persistido; um usuário pode ter várias.
- `uniqueParticipants`: usuários distintos com participação no evento, inclusive registros sem entrada, conforme consulta individual/Histórico.
- `uniquePeople`: usuários distintos com entrada efetiva no conjunto consolidado filtrado; não é soma dos únicos por evento.
- Duração A: da entrada até a última conclusão elegível; B: da entrada até saída voluntária elegível. Bases independentes; sem população, média `null`, não zero. Detalhes na Arquitetura.

## Segurança e privacidade

Senhas Argon2id; sessões/refresh rotativos com limite absoluto; tokens temporários Admin não substituem sessão. Access em memória, refresh no SecureStore nativo; web mantém tokens em memória. Logout limpa local e tenta revogar remoto, sem declarar revogação se a resposta é desconhecida. Guards e serviços revalidam sessão, papel e fator. Rate limits são locais ao processo; proxy depende de allowlist explícita.

Snapshots mantêm versão histórica do questionário; demografia agrega dados compatíveis sem completar ausências com perfil atual. Agregação não comprova anonimização. Política integral LGPD, menores, retenção e exclusão segura permanece pendente. Não há auditoria nova de dependências, garantia de ausência de vulnerabilidades nem aprovação de produção nesta revisão.

## Ambientes, publicação e evidências

O operador informa banco de desenvolvimento com migrations 0001–0014; a presença do journal no checkout não comprova bancos remotos. Backend informado no Render: serviço ArenaGO-Develop, commit `e6fea4662b5f9edc43b300ee83b16fb090c45e61`, deploy `dep-dcdgvufb9u1s73beaa4g` live concluído em 10/12/2026 às 17:48:52 (Brasília), API pública `https://arenago-develop.onrender.com` com prefixo `/api/v1`. O commit final `18bb819` só mudou frontend/testes frontend/documentação, confirmado no Git local; não exige novo deploy backend ou migration. Essas informações remotas são fornecidas pelo responsável, sem nova consulta a Render/Neon/GitHub.

A homologação visual final R2 foi expressamente aprovada pelo responsável em **10/12/2026**, superando as pendências visuais históricas do relatório. Não há nova comprovação independente de teste remoto autenticado depois da publicação final. Publicação e aceite visual não substituem essa prova.

| Campanha histórica identificada | Resultado | Como interpretar |
| --- | --- | --- |
| REFINAMENTO-01 | R5 frontend 95/95; backend 88/88; R6 2/2 | Recortes e homologação no relatório; não somar subconjuntos. |
| REFINAMENTO-02 | R4 359/359; R5.2 89/89; R5.4 25/25; backend 46/46 | Suítes sobrepostas; não há total deduplicado reconstruído. Homologação Android/iOS aprovada. |
| REFINAMENTO-03 T07 | Frontend 1628/1628; backend unitário/HTTP 1640/1640; físico selecionado 14 resultados TAP | Físico inclui grupo pai. Não representa execução de todas as suítes PostgreSQL existentes. |
| R1 | Frontend 279/279; unitário/HTTP 296/296 e estáticas/build aprovados no registro manual; integração administrativa 188/188, exit 0 | O 187/188 permanece como campanha anterior; a reexecução final consta no TAP e nos resultados estruturados da lane local, sem somar as campanhas. |
| R2 anterior | Frontend 66/66 | Aprovação anterior, não adicionar à campanha recente de componentes sobrepostos. |
| R2.18–21 final por arquivo | 21 + 11 + 19 = **51/51** | Último resultado por suíte: adminBi, adminEventSettings, adminGeneralBi. |
| R2.13 | Unitário 4/4 e PostgreSQL 13/13, exit 0 | Operador; integração com preservação e concorrência nas duas ordens no escopo registrado. |

A [consolidação QA](../qa/QA_ARENAGO.md) reúne proveniência e limites, sem fabricar totais. Esta task não executou testes ou build. O dist local contém **597 arquivos**, observados estaticamente e preservados por hashes nesta revisão; as contagens 577/591/594 pertencem a versões anteriores.

## Pendências reais e continuidade

Persistem: ausência de nova prova remota autenticada pós-publicação; lacunas documentais da integração R1 de 188 casos; manutenção de quatro suítes físicas históricas da T07; limites de concorrência física e de snapshots/fixtures daquela campanha; retenção/prova de origem de intenções Staff; governança de dados, reset TOTP geral e prontidão operacional/distribuição nativa não demonstradas integralmente. Nenhuma é resolvida por somar testes ou relabelar históricos.

Não há migration ou deploy backend adicional requerido por R2.18–21. O aceite visual final foi registrado; não permanece como pendência atual. O [Planejamento reconciliado](PLANEJAMENTO_ARENAGO.md) discrimina decisões implementadas, substituídas e abertas. O [Panorama anterior](../historico/PANORAMA_ANTES_CONSOLIDACAO_2026_12_10.md) preserva requisitos detalhados e estados antigos; não é orientação operacional vigente.
