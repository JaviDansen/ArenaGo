# PARTICIPANTE-VISUAL-01 — Consolidação visual

## Diagnóstico e estratégia antes da implementação

Base: branch `feature/heliom-participante-ux`, HEAD `6ac1abff218f6eee7439fbc62d53fa5bf91156b8`, working tree limpo. A fila externa real está em `ExternalQueueScreen`, dentro de `HomeFlowScreen.js`; `ArenaQueueScreen` pertence ao fluxo demonstrativo. Componentes de perfil, histórico, detalhes, avaliação, recuperação de senha e Minha Arena ainda usam destaques da paleta global. A confirmação utiliza um selo de marca de alta ênfase e separa informações em cards. A interface atual e a paleta R04 são as referências disponíveis; as capturas mencionadas não foram disponibilizadas nesta conversa.

Arquivos previstos: telas de confirmação, HomeFlow, RealArena, histórico, detalhes, avaliação, perfil e recuperação de senha, componentes visuais diretamente usados e testes de apresentação necessários. Estratégia: aplicar `participantColors` nos pontos de marca, manter semântica de erro/sucesso/alerta e estrelas de avaliação, preservar 02A/05A e não alterar contratos, handlers, serviços, autenticação ou regras. Antes de alterar estruturas, verificar acessibilidade e áreas de toque. A validação automatizada e visual no dispositivo permanece pendente; não executar testes, lint, typecheck ou build nesta etapa.

## Histórico da implementação — confirmação do evento

Na confirmação do evento, foram removidos o selo “Evento encontrado” e o botão permanente “Atualizar situação”; nome e status continuam visíveis. A revalidação automática ao retornar ao foco e ao primeiro plano permanece, com ação contextual “Tentar novamente” quando falha, bloqueada durante ingresso ou recuperação. A programação apresenta data, início e encerramento das entradas formatados no fuso do evento; os outros dois campos saíram apenas da apresentação e os avisos de programação foram mantidos. O texto da fila ativa foi simplificado apenas para elegibilidade confirmada e fila habilitada; os demais estados preservam seus textos. A nota inferior foi removida e os espaçamentos compactados, mantendo rolagem. `app/tests/eventEntry.test.cjs` foi adaptado para os elementos novos e removidos, preservando verificações de bloqueio, revalidação e horários. A execução dos testes e a conferência de casos específicos em telas pequenas e fontes ampliadas permanecem pendentes. Nenhum teste ou build foi executado nesta etapa.

Acabamento posterior: selo de sucesso reduzido; fila elegível identificada como “Entrada por fila”; programação reúne data e hora do início e apresenta data e hora completas do encerramento, usando a formatação existente no fuso do evento. Card da programação recebeu padding reduzido. Testes de apresentação foram ajustados, sem execução; o encaixe sem rolagem depende de conferência no aparelho.

## Fila externa real

`ExternalQueueScreen` apresenta a posição real como destaque ou, diante de chamada externa pendente vinculada à mesma participação e evento, selo e sino violeta com orientação para aguardar a confirmação da equipe. A transição continua dependendo do status `active`; o polling existente de cinco segundos não foi alterado. O botão permanente foi substituído por recuperação contextual para falhas de sincronização ou de nome. O nome usa histórico autenticado paginado, com guardas de conta, sessão, cliente, evento e participação, sem expor UUID; falhas usam fallback amigável. O helper `fetchCurrentArenaEventName` foi inspecionado e exige status `active`, incompatível com espera; por isso usa-se sua leitura subjacente `fetchParticipationHistory`, verificando `waiting`. Foram preparadas expectativas na regressão de sincronização para posição, chamada e falha, além das suítes existentes de isolamento e mudança para `active`; não foram executadas. Revisar em dispositivo com nome longo, fontes ampliadas e estados de conexão.

O teste `autoQueueSync.test.cjs` também pertence à evidência acumulada 02A; a alteração atual é da VISUAL-01 e a evidência histórica 02A foi preservada.

Refinamento da fila externa: card centralizado com altura mínima de 300 dp e expansão pelo conteúdo, posição ampliada de 56 para 73 dp, espaçamentos internos distribuídos e conjunto elevado por maior respiro inferior. A rolagem permanece disponível para telas menores e fontes ampliadas. As proporções e o comportamento visual ainda dependem de conferência em aparelho; não houve execução de testes nesta alteração.

Acabamento posterior da fila: altura mínima do card de 300 para 336 dp, posição de 73 para 78 dp e maior respiro entre selo, título, posição e informação de atualização. A altura continua mínima, permitindo expansão do conteúdo e rolagem; a verificação visual no aparelho permanece pendente.

## Minha Arena — logo e cores

O cabeçalho reutiliza o asset roxo existente `app/assets/images/logo-arenago.png`, visualmente correspondente à imagem fornecida, mantendo o dimensionamento e `contain`; o asset Admin/Staff não foi sobrescrito. A tela usa os tokens do participante para botões de ingresso, badges de marca, bordas e ícones violetas, preservando estados semânticos de sucesso, alerta e saída. Estrutura, espaçamentos, lógica e serviços não foram alterados. Asserções visuais 02A ainda referenciam cores anteriores, e o harness possui mapeamento específico da logo anterior; precisam ser adequados antes da campanha posterior. A evidência histórica 02A foi preservada, mas sua aplicação reversa pode deixar de corresponder ao arquivo compartilhado atualizado. Nenhum teste foi executado; a comparação da logo e das cores em aparelho permanece pendente.

Refinamento posterior da Minha Arena: a contagem existente aparece em indicador numérico acessível; o texto redundante de experiências abertas foi removido e o estado encerrado foi preservado. Cards com ação de ingresso receberam divisor e ícone; a orientação sobre atendimento foi posicionada após a lista e a saída recebeu divisor, ícone e aviso próprio. A contagem, ações e bloqueios existentes permanecem. A campanha visual 02A e seus testes de apresentação precisam ser adaptados e validados posteriormente; nenhuma execução foi realizada nesta etapa.

A logo do cabeçalho foi ampliada em 30%, de 96 × 32 para 124,8 × 41,6 dp, mantendo a proporção e o alinhamento vertical. O título mantém `flex: 1` e `minWidth: 0`, reservando espaço à imagem sem sobreposição; nomes longos e fontes ampliadas ainda requerem conferência no aparelho.

No card de espera da Minha Arena, o número da posição passou de 34 para 29 dp, preservando alinhamento. Avisos de sucesso de ingresso ficam ocultos quando o estado da fila já está visível; erros e sinalização de sincronização instável continuam independentes. Sem execução de testes nesta alteração.

O ordinal da posição foi mantido em um único elemento de texto com marcador menor e altura de linha centrada, preservando o rótulo acessível do container. O resultado óptico e a compatibilidade visual Android/iOS aguardam conferência no aparelho; testes não foram executados.

No estado de espera da Minha Arena, o valor da posição usa o destaque violeta `#A278FF` e o rótulo permanece branco; na conexão instável, a indicação amarela semântica permanece. A mensagem de atualização foi simplificada sem alterar sua frequência. Os textos informativos da equipe e da saída já utilizavam `colors.text.secondary` (`#A0A0B8`) e foram preservados. Nenhum teste foi executado nesta alteração.

No estado de chamada da experiência, o card usa selo violeta “VOCÊ FOI CHAMADO”, sino violeta e título “Chegou sua vez!” em destaque. O bloco da estação e a orientação de apresentação ao Staff permanecem; a orientação redundante abaixo da lista é ocultada somente nesse estado. Avisos de sincronização e as regras operacionais permanecem. Testes e inspeção visual no aparelho não foram executados.

Acabamento da chamada: título ampliado de 20 para 22 dp, sino de 22 para 26,4 dp e orientação alterada para “Apresente-se à equipe para iniciar sua experiência.” Sem alteração de comportamento ou execução de testes.

Na avaliação real, a mensagem “Esta avaliação será enviada ao ArenaGo.” foi removida junto com seu espaço; a indicação específica do modo de demonstração permanece. Estrelas, validação e envio não foram alterados. A verificação visual no aparelho e a campanha de testes permanecem pendentes.

O selo de avaliação, a borda do card e o botão primário utilizam a paleta participante por meio da opção existente nos componentes compartilhados. As estrelas mantêm a cor semântica amarela e a lógica de desabilitação não foi alterada. Sem execução de testes nesta etapa.

As rotas de avaliação real e demonstrativa ocultam o cabeçalho nativo e usam `ScreenHeader` com título “Avaliar evento” e retorno por `navigation.goBack()`. A avaliação indisponível também apresenta o cabeçalho, sem duplicá-lo na tela válida. Envio, avaliação posterior e recuperação não foram alterados; validação e inspeção visual no aparelho permanecem pendentes.

Na Home foi removido apenas o card visual “PARTICIPAÇÃO ENCERRADA”; os estilos compartilhados pelo aviso de questionário pendente foram mantidos. `returnState`, histórico e apresentação automática de avaliação não foram alterados. O espaço ocupado pelo card desaparece com sua remoção. Sem execução de testes nesta alteração.

O subtítulo “Sua participação em tempo real” foi removido do cabeçalho comum da Minha Arena junto ao seu estilo exclusivo. A linha do nome e da logo permanece alinhada verticalmente; o padding do cabeçalho e do conteúdo mantém a separação até o primeiro card. Sem execução de testes nesta alteração.

Na aba Eventos, o cabeçalho nativo foi ocultado e a marca textual segue a Home; o selo e subtítulo anteriores foram removidos. Cards reais recebem ícones de calendário, relógio e navegação em violeta, por opção específica do componente compartilhado. Dados, paginação, estados e destinos foram preservados. A verificação visual de área segura e fontes ampliadas e a adequação dos testes existentes permanecem pendentes; nenhum teste foi executado nesta etapa.

Atualização posterior: Home e Eventos utilizam o mesmo asset roxo existente `logo-arenago.png`, com `contain` e dimensões 124,8 × 41,6 dp. Os contêineres mantêm o mesmo padding superior e lateral; o cabeçalho nativo de Eventos continua oculto. Nenhum teste foi executado e a inspeção em aparelho permanece pendente.

Acabamento da aba Eventos: seta centralizada verticalmente em coluna própria dentro do mesmo Pressable, selo preservado no topo, borda participante discreta `#44306B`, padding vertical reduzido e título mais próximo à logo. Não existe token com essa cor exata; o valor fica restrito ao estilo opcional dos cards reais. A dimensão se ajusta ao conteúdo sem altura fixa. Testes e conferência física de nomes longos e fontes ampliadas permanecem pendentes.

Nos detalhes reais da participação, cards de resumo e informação usam superfície e destaques do participante, bordas violetas e rótulos com texto secundário. O comentário registrado aparece em bloco interno apenas quando presente; estrelas e estados semânticos foram preservados. A tela também integra a evidência histórica PARTICIPANTE-05A, mantida intacta; sua conferência reversa contra o working tree alterado pode divergir. Nenhum teste foi executado e a conferência em aparelho permanece pendente.

Simplificação posterior dos detalhes: o selo de participação finalizada, a linha de data duplicada e a nota sobre fuso do dispositivo foram removidos. Os selos de estados não finalizados permanecem; os horários reais continuam nas informações da participação. A retirada dos elementos elimina seus espaçamentos associados. Sem execução de testes nesta alteração.

A linha “Motivo da saída” foi removida apenas do card de informações, sem substituição. O dado e o formatador permanecem disponíveis; os selos para estados não finalizados e demais avisos existentes foram mantidos. Sem execução de testes nesta alteração.

O Perfil passou a usar a logo roxa compartilhada e cabeçalho nativo oculto; identificação horizontal, estatísticas compactas, dados em linhas flexíveis, jogos em chips e ações com aparência participante. Carregamento, isolamento de sessão, edição e saída foram preservados. Testes existentes com rótulos antigos precisam ser adaptados antes da campanha; a conferência física de valores extensos e fontes ampliadas permanece pendente. Nenhum teste foi executado.

Refinamento do Perfil: o botão de edição usa lápis de linhas nativas branco, centralizado no contêiner de ícone; as respostas de Mercado de Games ficam abaixo das perguntas, mantendo divisórias e espaçamento compacto. Sem execução de testes; conferir desenho e fontes ampliadas no aparelho.

### Confirmação de e-mail no Perfil

O card horizontal de identificação apresenta, abaixo do endereço, o estado real `emailVerified` retornado por `/profile` para a conta da sessão:

- **Não confirmado ou estado indisponível:** ação “Confirmar e-mail” com envelope, texto `#A278FF` e seta pequena. Ao tocar, um alerta informa que a confirmação ainda não está disponível no aplicativo; não há envio simulado. Quando o campo não for booleano verdadeiro, não se declara que o e-mail esteja confirmado.
- **Confirmado:** indicador exclusivamente informativo “E-mail confirmado” em verde semântico, sem seta ou comportamento de botão.

Avatar permanece à esquerda e nome/e-mail à direita, sem card adicional, com conteúdo flexível para endereços longos e fontes ampliadas. O fluxo funcional de confirmação continua reservado à PARTICIPANTE-04; não foram criados serviços, envio de códigos ou endpoints. Inspeção estática realizada; testes e conferência física dos estados, acessibilidade e fontes ampliadas permanecem pendentes.

Refinamento final dos detalhes: cards de resumo ganharam respiro vertical e valores ligeiramente maiores, sem altura rígida; informações receberam divisores e maior contraste de rótulos; estrelas passaram de 30 para 35 dp com espaçamento ampliado. Valores continuam flexíveis e alinhados à direita. A proporção e o comportamento em Android/iOS com fontes ampliadas ainda exigem conferência em aparelho. Nenhum teste ou build foi executado.

### Recuperação de senha

A tela de recuperação usa a logo roxa existente, retorno circular, aviso temporário amarelo separado, cadeado, campo de e-mail compartilhado com o login e ações principal e secundária. O campo aceita digitação, mas o botão de envio permanece desabilitado, sem chamada ao backend ou confirmação simulada; a recuperação funcional continua reservada à PARTICIPANTE-04. A frase explicativa descreve a finalidade futura, enquanto o aviso informa a indisponibilidade atual. Foi preparada cobertura para entrada de texto, bloqueio do envio, aviso e retorno; testes não foram executados. Conferência em aparelho, inclusive teclado e fontes ampliadas, permanece pendente.

Refinamento posterior: logo centralizada no cabeçalho e ampliada em 30%, com largura limitada em telas estreitas; o conteúdo permanece dentro da área segura do `AuthBackground`. O espaço entre o aviso e o cadeado foi reduzido e o texto do envio desabilitado recebeu maior contraste, mantendo a opacidade e o bloqueio do botão. Inspeção estática; testes e conferência física de dimensões e contraste permanecem pendentes.

Padronização posterior dos cabeçalhos de login, cadastro e recuperação: componente exclusivo compartilha a logo oficial roxa com `contain` em 124,8 × 41,6 dp e posicionamento absoluto explícito, centralizado na largura do cabeçalho e alinhado ao retorno circular existente. A correção substitui o uso anterior de `absoluteFillObject`, ausente na API registrada pelo harness do projeto; a compensação vertical de 1,2 dp considera as margens transparentes assimétricas do asset. O conteúdo continua na área segura de `AuthBackground`. Foi preparada cobertura da logo e do retorno nas três telas; testes e conferência física permanecem pendentes.

### Boas-vindas — refinamento visual

O arquivo informado pelo responsável em Downloads, `Welcome-Background.png`, foi copiado sem alteração como `welcome-art.png` (SHA-256 `ad70aa56f71d473395ffc4c41e6632cec19b192b4beecfa4f1cdd3e1388cc226`). Ele substitui o fundo anterior apenas no preset welcome, com `cover`, opacidade integral e camadas de escurecimento reduzidas. A logo oficial roxa aparece de forma independente no topo; título e descrição foram atualizados, preservando a área central livre e as ações de cadastro e login. Cobertura de conteúdo, fundo e navegação preparada, sem execução. Enquadramento, contraste, fontes ampliadas e conferência em Android e iOS seguem pendentes.

### Fundo compartilhado do participante

O arquivo disponível em Downloads, `Background.png`, corresponde à imagem fornecida e substituiu `shared-background.png` sem conversão ou edição (SHA-256 `bd255e2a4b21dcf9f9e39f8c7dfce685c35381bc2280f30e1ef94cc4d87393cf`). A imagem continua fixa atrás do conteúdo e das áreas seguras, preenchendo o contêiner por `cover`; a extensão atrás das barras do sistema depende da configuração nativa e requer conferência física.

A região inferior desaparecia pela combinação de imagem com opacidade de 0,52–0,65, camada global de 0,48–0,70 e uma camada inferior sobre 74% da tela com opacidade próxima a 0,9. Nos presets compartilhados, a imagem passa a opacidade integral, a camada global fica em 0,20 (limitada a 0,25 para valores locais) e a camada inferior fica transparente. A welcome conserva seu próprio asset e preset. Os cards não foram alterados. Cobertura para opacidade, `cover` e preservação da welcome foi preparada; testes não executados e contraste, rolagem, barras de sistema e enquadramento em Android/iOS pendentes de conferência visual.

Ajuste posterior de intensidade: o escurecimento uniforme do participante foi aumentado para reduzir em aproximadamente 25% a contribuição da imagem em relação ao ajuste anterior: a opacidade global passa de 0,20 para 0,40, e valores locais seguem a mesma proporção (0,25 passa a 0,4375). A camada inferior continua transparente e a welcome mantém seu preset. Imagem, conteúdo e cards não foram alterados. Inspeção estática realizada; testes e conferência visual permanecem pendentes.

Novo ajuste de intensidade: a contribuição da imagem foi reduzida em mais 20% em relação ao estado anterior, elevando a opacidade uniforme de 0,40 para 0,52 e, nas telas com valor local limitado, de 0,4375 para 0,55. O asset, a geometria, a welcome e a camada inferior transparente foram preservados. Testes e conferência visual permanecem pendentes.

Ajuste posterior: a camada uniforme do background compartilhado foi fixada em 0,50 para os presets e para os valores locais, representando 50% de contribuição da imagem original, sem redução cumulativa. As camadas adicionais superior e inferior estão transparentes nesses presets; a welcome mantém seus valores. A verificação visual de contraste e das áreas do sistema permanece pendente; testes não foram executados.

Contraste da logo: Home, Minha Arena, Eventos, Perfil e os cabeçalhos de autenticação ativam proteção superior opcional no próprio `AuthBackground`. A camada cobre toda a largura desde o topo do contêiner e suaviza ao longo de 180 dp; não intercepta toques e permanece atrás do conteúdo e das áreas seguras. A área atrás da barra de status depende da extensão nativa disponível à tela e deve ser conferida no dispositivo. A welcome e telas sem logo não ativam a proteção. Testes não executados; conferência visual e de fontes ampliadas pendente.

Refinamento posterior do contraste: o overlay existente passa a 216 dp, com intensidade máxima sustentada na primeira metade e dissipação suave na segunda. A intensidade é maior nas telas com logo e recebe reforço adicional na Minha Arena. O escurecimento global de 50% e as demais telas foram preservados. A cobertura da barra de status, a transição e o contraste continuam sujeitos à conferência física em Android e iOS; testes não executados.

Ajuste posterior do fundo compartilhado: a camada uniforme passou de 0,50 para 0,60 em relação à imagem original, inclusive quando a tela informa opacidade própria. Os parâmetros do overlay superior foram preservados. A conferência visual permanece pendente; testes não foram executados.

Seleção do método de entrada: o bloco introdutório duplicado foi removido e o espaçamento superior dos cards reduzido apenas no modo de seleção. Cabeçalho, cards e ações permanecem; o bloco informativo da digitação manual foi preservado. As expectativas da tela inicial e do retorno à seleção foram ajustadas, mantendo as verificações dos dois cards. Testes não executados; composição e acessibilidade aguardam conferência visual.

### Animação da splash

A entrada da logo usa escala de 0,65 até 1,10 e acomodação em 1,00, com opacidade gradual e transições suaves. A configuração padrão passou para 1.200 ms de entrada, 100 ms de permanência e 300 ms de saída (1.600 ms no cenário pronto), sem aumentar a espera anterior; prontidão, restauração, encerramento e limites de segurança permanecem nos mesmos mecanismos. A preferência de movimento reduzido é consultada antes da entrada, usando apenas fade curto e escala final; em caso de indisponibilidade da consulta, adota-se movimento reduzido. O gate é compartilhado na inicialização antes da identificação do perfil, portanto a animação também aparece em inicializações de Admin e Staff, sem alterar suas telas. Expectativas de duração e escala foram ajustadas para validação posterior; nenhum teste foi executado. Conferência em aparelho e validação de acessibilidade permanecem pendentes.

## Consolidação para auditoria técnica independente

O responsável informou que a aprovação visual da PARTICIPANTE-VISUAL-01 foi concluída. Esse aceite não comprova individualmente todos os cenários de fontes ampliadas, dimensões de tela, status bar, recuperação de conexão e acessibilidade mencionados no histórico; eles permanecem sujeitos à conferência específica. Não foram executados testes, lint, typecheck ou builds nesta consolidação.

O estado final compreende splash e animação, boas-vindas, autenticação e recuperação indisponível, fundo compartilhado e proteção superior, Home, seleção e confirmação de entrada, fila externa, Minha Arena, histórico, detalhes, avaliação e Perfil. As alterações da fila incluem consulta autenticada ao histórico para obter o nome real e guardas de sessão; a confirmação inclui recuperação contextual. Ambas merecem revisão funcional independente, pois vão além de mudanças puramente cosméticas. O indicador de e-mail utiliza o dado real do perfil e a ação apenas informa indisponibilidade; a implementação funcional permanece na PARTICIPANTE-04. A splash compartilhada afeta a inicialização antes da identificação de perfil, inclusive Admin e Staff. O término da espera mínima também desloca para mais cedo o início do prazo `maxWaitMs`, mantendo o limite absoluto de segurança; revisar cenários de autenticação lenta e movimento reduzido.

Pontos conhecidos antes de qualquer campanha:

- `app/tests/profile.test.cjs` e `app/tests/profileEditing.test.cjs` ainda exigem rótulos antigos; sua adaptação deve preservar verificações de edição, logout, persistência e isolamento.
- `app/tests/participante02aFilaVisual.test.cjs` ainda espera textos removidos, incluindo “Recebendo entradas” e aviso de sucesso redundante. O harness de testes e as expectativas de cores/logo da 02A precisam ser inspecionados e atualizados sem perder as verificações funcionais. A evidência histórica 02A permanece intacta.
- `qa/regression/helpers/react-app.cjs` ainda registra o asset de welcome anterior. O `require` novo está dentro de `try/catch` e pode cair no fundo compartilhado no harness; atualizar o registro e verificar explicitamente o fundo correto antes da campanha de QA independente.
- A cobertura preparada da splash confere constantes de duração e escala, mas o teste existente de movimento reduzido apenas instancia um elemento; falta exercitar o caminho de acessibilidade, animação sequencial e preparação/timeout com testes comportamentais. Os mocks locais adicionais de animação devem ser revisados. O comentário de duração em `SplashScreenGate.js` ainda menciona 2.500 ms.
- A busca paginada do nome da fila externa e suas guardas de conta, sessão, evento e participação, bem como transições de chamada e recuperação, requerem revisão e cobertura específica; a existência de suítes anteriores não comprova estes novos cenários.
- No cenário 9 de `autoQueueSync.test.cjs`, o stub nativo não fornece `ScrollView`, o serviço de histórico não fornece `fetchParticipationHistory` e a participação de espera não possui `id`; adequar o harness e usar fixtures válidas antes de considerar esse cenário representativo. O mock de `useEffect` não executa a busca assíncrona.
- A confirmação de e-mail apresenta fallback de indisponibilidade para campo ausente e precisa de cobertura dos dois estados e do isolamento da conta. Não há implementação de envio.
- O asset antigo `welcome-background.png` consta removido no working tree e não possui referências de produção; a referência remanescente no harness deve ser tratada. `shared-background.png` foi substituído e `welcome-art.png` é novo. O patch inclui a exclusão e ambos os binários.
- `ParticipationCard` é compartilhado entre o histórico real e o demonstrativo. Embora ícones e borda estejam condicionados a `participantVisual`, a nova estrutura de linhas também afeta o consumidor demonstrativo e deve ser revisada para regressões de layout e acessibilidade.

O baseline e HEAD são `6ac1abff218f6eee7439fbc62d53fa5bf91156b8`, na branch `feature/heliom-participante-ux`; o index estava vazio na consolidação. Relatórios e patches históricos não foram modificados. A tarefa está preparada para auditoria técnica independente, **não concluída nem validada automaticamente**.

## R01 — diagnóstico e estratégia antes da implementação

Autorizada a correção dos sete achados da auditoria, preservando a aprovação estética. Evidência de entrada: 28 caminhos, SHA-256 `071e4c2dec40799a20bdd928c5a5da9299e674cc9bf73a18cd66b962188c8f62`. Corrigir resolvers explícitos e expectativas visuais; limitar e invalidar a busca do nome na fila externa, sem modificar o polling; separar a espera de inicialização da animação e limitar a consulta de acessibilidade; mostrar somente avisos contextuais para encerramentos excepcionais; registrar o asset real no QA; ampliar a área de toque da confirmação de e-mail. Preparar testes comportamentais com efeitos e promessas controladas, sem executá-los. Manter o baseline original, as evidências históricas e as restrições de banco e Git.

### R01 — implementação e cobertura preparada

Os apontamentos da consolidação anterior permanecem como histórico pré-R01. As correções abaixo substituem suas pendências de implementação; sua aprovação depende da reauditoria e da campanha posterior.

| Achado | Causa e correção | Cobertura preparada |
| --- | --- | --- |
| 1 — compatibilidade dos testes | Resolvidos explicitamente o `LineIcon` real, a logo real e o helper do nome. Rótulos antigos de Perfil/02A/05A atualizados apenas para as remoções autorizadas. | Dados, ações e acessibilidade do card real e demonstrativo; expectativas de Perfil, chamada, contagem, posição, estados e detalhes. |
| 2 — nome assíncrono | Operação vinculada à conta, cliente, época da sessão, foco, evento, participação e status waiting; cleanup invalida respostas e cancela a espera lógica. | Cenário 9 usa efeitos React reais, fixtures válidas, ScrollView e histórico real sobre transporte controlado. Casos adicionais exercitam respostas tardias, troca de contexto, logout, desmontagem, foco, recuperação, chamada e status active. |
| 3 — paginação | Helper específico de espera com orçamento de dez páginas de 50 registros e oito segundos totais por tentativa. Cursor repetido rejeitado; o prazo restante chega ao cliente HTTP como opção de timeout. | Esgotamento por páginas/tempo, cursor repetido, ausência de novas páginas após invalidação, recuperação de foco e compartilhamento do transporte no mesmo contexto. |
| 4 — splash | Consulta de acessibilidade limitada a 150 ms com fallback reduzido e descarte de respostas tardias. Callback interrompido não conclui a entrada. Fade cancelado na desmontagem e encerramento protegido contra repetição. | Relógio controlado e efeitos reais para sessão pronta/lenta, limite absoluto, orçamento explícito, normal/reduzido, promessa pendente/rejeitada/tardia, interrupção e desmontagem. |
| 5 — encerramento excepcional | Mensagens contextuais somente para motivos conhecidos, usando o formatador real. Saída normal e desistência voluntária não restauram as linhas removidas. Estados active/waiting não recebem aviso de encerramento. | Motivos administrativos, prazos, retirada pelo Staff e ausência, além de normal, desconhecido, cancelado e em andamento. |
| 6 — QA independente | Registro explícito de `welcome-art.png`, removendo a referência antiga. `controlledRequire` preservado. | Renderização do AuthBackground real prova a imagem escolhida em welcome/login/register/forgotPassword. |
| 7 — e-mail | Somente a ação ganha mínimo próprio de 48 dp; o indicador confirmado mantém sua geometria. Usa `emailVerified` real e alerta de indisponibilidade. | Confirmado/não confirmado/ausente, e-mail extenso, ação informativa temporária, conta/sessão e resposta tardia. Fontes ampliadas ainda requerem dispositivo. |

O helper de espera foi mantido separado do helper de Minha Arena, evitando modificar a leitura de participações ativas. Exige explicitamente `expectedStatus: 'waiting'`. Os limites de 500 registros e oito segundos restringem o custo de uma consulta auxiliar de nome; o fallback e o retry permitem nova tentativa quando o evento não for encontrado nesse orçamento. A perda de foco/desmontagem impede publicação e novas páginas imediatamente. Um GET já enviado pode terminar até o timeout do transporte; não há alteração no cliente HTTP global. A retomada do mesmo contexto compartilha esse transporte em voo, enquanto contas/sessões diferentes não o compartilham.

Política temporal da splash: no baseline, 700 ms de entrada + 1.500 ms de permanência antecediam `maxWaitMs=3.500`, com segurança absoluta de 5.000 ms. A versão visual reduziu a entrada/permanência para 1.300 ms e antecipava esse prazo. Na R01, os 1.200 + 100 + 300 ms aprovados permanecem; quando pronto, não se adiciona espera de inicialização. Enquanto não pronto, o prazo é ancorado em 2.200 + maxWaitMs desde a preparação da composição, limitado pelo timeout absoluto de 5.000 ms. A saída visual de 300 ms ocorre após o início do encerramento; a referência absoluta não é reiniciada por renders ou mudança de preferência. Com movimento reduzido, a entrada usa fade de até 200 ms e escala final, sem antecipar o limite lento. Não foram alterados restauração, roteamento, AuthSessionCoordinator ou contratos de autenticação; essa política vale para todos os perfis antes da identificação.

Arquivos da R01:

- Produção: `HomeFlowScreen.js`, `utils/waitingEventName.js` (novo), `services/participationHistoryService.js` (timeout opcional), `AnimatedSplashScreen.js`, `SplashScreenGate.js` (comentário), `ParticipationRealDetailsScreen.js`, `ProfileScreen.js`.
- Testes existentes: `helpers/questionnaireHarness.cjs`, `profile.test.cjs`, `profileEditing.test.cjs`, `participante02aFilaVisual.test.cjs`, `participante05aDetalhesVisual.test.cjs`, `participation.test.cjs`, `participationEvaluations.test.cjs`, `autoQueueSync.test.cjs`, `homeFlow.test.cjs`, `homeReturnEvaluation.test.cjs`.
- Testes/helpers novos: `externalQueueVisualR01.test.cjs`, `profileEmailVerification.test.cjs`, `splashVisualR01.test.cjs`, `helpers/externalQueueR01Harness.cjs`, `helpers/visualR01Harness.cjs`.
- QA: `qa/regression/helpers/react-app.cjs` e `qa/regression/tests/participant-background.test.cjs` (novo).
- Documentação/evidência: este relatório e o patch cumulativo da VISUAL-01.

Nenhum teste, lint, typecheck ou build foi executado. As suítes novas exercitam lógica React e fontes reais com transporte/nativos controlados; não comprovam animação nativa, acessibilidade física ou contraste em Android/iOS. O limite de busca pode não alcançar uma participação além de 500 registros. A ampliação da área de toque e o novo aviso excepcional exigem conferência específica. O fundo de 60%, overlay superior e assets aprovados não foram alterados na R01. Evidências históricas 02A/05A preservadas. A tarefa permanece aberta para reauditoria independente antes da autorização de validações com Luna Medium.

### R01 — integridade estática

Branch e HEAD conferidos no baseline original; index vazio. O cumulativo passa de 28 para 47 caminhos, incluindo os novos helpers/testes, os binários aprovados e o asset antigo removido. Conferência de whitespace nos arquivos rastreados e novos e aplicação reversa do patch realizadas. Não há alterações em backend, dependências, banco ou instruções permanentes. Os SHA-256 de assets e das evidências históricas 02A/05A continuam iguais aos valores conferidos na auditoria. O hash do novo patch é apresentado na entrega, fora do próprio conteúdo para evitar autorreferência. Estas são inspeções estáticas, não resultados de testes.

## R02 — diagnóstico e estratégia antes da implementação

Entrada conferida: 47 caminhos, SHA-256 `21bd700b52e94b30c6395437710e6403a73e7b60d55b7bde72b6046378646cb2`, branch e HEAD no baseline original. A reauditoria considerou resolvidos estaticamente os achados 1, 5, 6 e 7; não serão reabertos. Permanecem: saída da splash sem conclusão quando o callback é interrompido/ausente; orçamento da consulta auxiliar que não abrange refresh/replay; cobertura que não exercita esses caminhos com transporte real.

Estratégia autorizada: conclusão idempotente da splash separada do início da saída, com watchdog independente e limpeza na desmontagem; deadline absoluto e sinal contextual opcionais no cliente HTTP, preservando consumidores sem essas opções e a renovação compartilhada; registros de leitura com validade e limpeza independente do transporte. Preparar testes de efeitos React, animação, fetch, 401, renovação e replay com relógio controlado, sem executá-los. Não alterar a composição visual, polling, contratos, backend ou regras de autenticação/ingresso. A R02 seguirá para conferência estática direcionada antes de autorização de validações.

### R02 — correções implementadas e situação dos achados

| Achado remanescente | Implementação R02 | Situação |
| --- | --- | --- |
| Conclusão da splash (achado 4) | Guardas separadas de saída iniciada e remoção concluída; callback normal ou interrompido, watchdog local e limite absoluto convergem para uma conclusão idempotente. | Correção implementada; aprovação estática independente e execução pendentes. |
| Deadline e contexto do nome (achados 2 e 3) | Deadline absoluto chega ao HTTP, limita leitura/corpo/espera de refresh/replay; AbortSignal encerra a consulta auxiliar sem cancelar refresh compartilhado. Leituras inválidas/expiradas são removidas do mapa. | Correção implementada; aprovação estática independente e execução pendentes. |
| Cobertura insuficiente | Efeitos React e relógio controlados preservados; novos testes carregam cliente HTTP, parser e gerenciador de sessão reais, com fetch e armazenamento fictícios. Saída interrompida/ausente da splash coberta. | Testes preparados, não executados; não há resultados de aprovação. |

Os achados 1, 5, 6 e 7 permanecem resolvidos estaticamente conforme a reauditoria anterior. Não houve alteração nas respectivas interfaces ou assertions.

### R02 — política temporal final da splash

Preservados: escala 0,65 → 1,10 → 1,00; entrada de 1.200 ms; permanência de 100 ms; fade de saída de 300 ms. A conclusão normal continua em aproximadamente 1.600 ms desde a preparação, com sessão pronta e preferência de movimento normal conhecida. A consulta de acessibilidade tem teto de 150 ms e fallback conservador de movimento reduzido; a resposta tardia não reinicia a animação. Movimento reduzido usa escala final e entrada por fade de até 200 ms.

A espera lenta continua ancorada na preparação + 2.200 ms + `maxWaitMs`, com início absoluto do encerramento até 5.000 ms da montagem nas opções padrão. Cada saída instala um watchdog em 300 + 50 ms. A remoção também possui limite absoluto independente de 5.000 + 300 + 50 = **5.350 ms desde a montagem**, mesmo com uma saída já iniciada e callback ausente. O acréscimo de 50 ms é uma margem de entrega do callback, sem prolongar o caminho normal; opções temporais explícitas continuam parametrizadas. Timers JavaScript dependem do agendamento do runtime e não garantem tempo real quando a thread está suspensa/bloqueada.

`finished: false` conclui a remoção imediatamente. Callback normal, callback tardio, watchdog e limite absoluto só podem marcar a conclusão e chamar `onDismiss` uma vez. A conclusão limpa timers de encerramento/espera/permanência e interrompe animações; a desmontagem invalida callbacks, cancela os timers e para animações sem chamar `onDismiss`. A barreira de autenticação, restauração e navegação não foram modificadas: remover a splash não concede acesso autenticado. A política se aplica a todos os perfis antes da identificação.

### R02 — deadline, transporte e renovação compartilhada

Cada tentativa de busca estabelece um deadline absoluto de oito segundos, compartilhado pelas até dez páginas de 50 registros (até 500 previstos pelo contrato). O serviço repassa opcionalmente `deadlineMs`, `signal` e `isRequestCurrent`. O HTTP reavalia prazo/contexto antes do envio, após a leitura e após a espera de renovação; cada replay passa novamente pela guarda e calcula timeout usando somente o prazo restante. O relógio não reinicia em 401, refresh ou paginação. Corpo HTTP pendente também está dentro do prazo.

O mesmo sinal que invalida a espera cancela o GET quando `AbortController`/fetch suportam cancelamento. A operação lógica e o registro pendente terminam mesmo se o fetch ignorar o sinal. A invalidação de resultados e as guardas de conta, sessão, objeto cliente, foco, montagem, evento, participação e status waiting impedem publicação obsoleta e novas páginas/replays. `HomeFlowScreen.js` foi auditado e sua guarda/cleanup existentes já fornecem essa invalidação; não foi necessário alterá-lo na R02. O polling de cinco segundos permanece intacto.

Enquanto espera por `onUnauthorized`, somente a espera desta consulta participa do deadline/cancelamento. O refresh single-flight do gerenciador de autenticação real conserva seu próprio ciclo e pode concluir para outros consumidores legítimos; não recebe o sinal nem o orçamento da consulta de nome. O cancelamento auxiliar não invalida a sessão nem transforma a renovação em falha incerta. Depois da expiração/invalidação, a consulta já encerrada não volta a executar replay quando a renovação termina.

`pendingReads` compartilha apenas leituras com consumidores ainda válidos, mesmo cliente e contexto. Cada registro tem deadline próprio, controlador e remoção por conclusão, expiração ou ausência de consumidores válidos, sem depender da conclusão do transporte original. Uma leitura compartilhada não prolonga o prazo original; um consumidor pode receber expiração antes de seus próprios oito segundos se aderir a uma leitura mais antiga. Perda e retorno imediato de foco agora iniciam nova consulta, pois reutilizar a leitura invalidada contrariava a garantia requerida na R02. Consumidores simultâneos ainda válidos podem compartilhar um GET; invalidar apenas um não cancela o GET necessário ao outro. Retentativa após expiração pode criar nova leitura, preservando fallback amigável e detecção de cursores repetidos.

A mudança HTTP é opcional e retrocompatível: quem não passa deadline/sinal mantém timeout por requisição, refresh e replay anteriores. O consumidor de `isRequestCurrent` em `eventAdmissionService.js` conserva sua política anterior de guarda antes do envio/replay e preservação de evidências já recebidas. Não foram alterados esse serviço, o gerenciador de autenticação, endpoints, contratos ou regras de ingresso/idempotência.

### R02 — testes preparados, sem execução

- `splashVisualR01.test.cjs`: preserva R01 e acrescenta saída normal, `finished: false`, callback ausente, callback tardio, corrida callback/watchdog, desmontagem durante saída, limite de 5.350 ms e segurança durante saída já iniciada, com movimento normal/reduzido, conclusão única e limpeza de timers.
- `helpers/visualR01Harness.cjs`: controles explícitos para interromper, silenciar e entregar callback nativo tardiamente; efeitos React e relógio continuam reais/controlados, respectivamente.
- `waitingNameTransportR02.test.cjs` e `helpers/waitingNameTransportR02Harness.cjs` (novos): carregam `httpClient.js`, `authService.js`, parser de histórico e helper reais; rede restrita ao fetch de fixture e tokens fictícios em memória. Cobrem leitura válida, 401/refresh/replay válidos, prazo restante no replay e na paginação/corpo, expiração durante refresh, refresh tardio sem replay, compartilhamento de leitura/refresh, limpeza e retry, fetch sem cancelamento efetivo, rejeição antes do envio e comportamento legado sem deadline.
- A nova suíte também monta `HomeFlowScreen` com efeitos reais para perda de foco, conta, sessão, logout, evento, participação, status active, finalização, substituição do cliente, desmontagem e recuperação contextual. Há cenário adicional de mudança de época no gerenciador de sessão real durante renovação.
- `helpers/externalQueueR01Harness.cjs`: admite cliente HTTP/relógio reais e troca do objeto cliente. `externalQueueVisualR01.test.cjs`: adapta somente a expectativa de retomada imediata do foco para exigir nova leitura após invalidação. As demais garantias R01, PARTICIPANTE-01, 02A e 05A permanecem.

Após a conferência estática independente e autorização específica, preparar execução com Luna Medium das suítes `splashVisualR01.test.cjs`, `externalQueueVisualR01.test.cjs`, `waitingNameTransportR02.test.cjs`, `httpClientTimeout.test.cjs`, `auth.test.cjs`, regressões de ingresso/sessão/filas e da campanha visual acumulada. Esta lista é planejamento; nenhuma suíte foi executada nesta implementação.

### R02 — arquivos, integridade e limitações

Arquivos alterados nesta revisão: `app/screens/splash/AnimatedSplashScreen.js`, `app/services/httpClient.js`, `app/services/participationHistoryService.js`, `app/utils/waitingEventName.js`, `app/tests/splashVisualR01.test.cjs`, `app/tests/externalQueueVisualR01.test.cjs`, `app/tests/helpers/visualR01Harness.cjs`, `app/tests/helpers/externalQueueR01Harness.cjs`, os dois arquivos novos de transporte R02, este relatório e o patch cumulativo.

O cumulativo preserva os 47 caminhos de entrada e acrescenta três: o cliente HTTP anteriormente idêntico ao baseline, o novo teste de transporte e seu helper, totalizando **50 caminhos**. Inclui os binários aprovados e arquivos não rastreados; o patch não inclui a si próprio. Base original preservada. Hash final divulgado na entrega para evitar autorreferência. A conferência de blobs contra o patch de entrada identificou somente os oito caminhos preexistentes previstos para a R02; os demais 39 permanecem idênticos. `git diff --check` e whitespace dos 11 arquivos de texto novos conferidos sem erros; o código 1 de `git diff --no-index --check` sem diagnóstico de whitespace representa diferença do arquivo novo, não uma falha. Correspondência integral de caminhos/conteúdo e `git apply --reverse --check` conferidos na regeneração final. Assets e evidências históricas 02A/05A mantêm seus hashes anteriores. Branch e HEAD preservados, index vazio.

Não houve testes, lint, typecheck, builds, banco, mudanças em backend/dependências ou operações de publicação Git. Background de 60%, overlay, logos, welcome, composição da splash e demais interfaces aprovadas preservados. O orçamento finito pode não alcançar uma participação além das dez páginas; o fallback continua apropriado. Animação nativa, agendamento sob suspensão, acessibilidade e renderização física Android/iOS continuam exigindo validação própria. Código e testes novos ainda podem revelar falhas na campanha; esta inspeção não comprova execução aprovada. **Tarefa aberta, aguardando conferência estática direcionada da R02, antes de autorização dos testes.**

## Campanha A — primeira tentativa e R03 de infraestrutura

Primeira tentativa A1: 224 resultados, 215 aprovados, nove falhos, zero ignorados ou cancelados, duração 11.639,5068 ms, exit 1. A2 e A3 não executadas. O comando usou `node --test --test-reporter=tap` com as 12 suítes focadas previstas. A saída retornada foi truncada e não foi salva integralmente: o log disponível identifica explicitamente falhas de carregamento de `splashVisualR01.test.cjs` e `waitingNameTransportR02.test.cjs` por `MODULE_NOT_FOUND: react-test-renderer`. Não há evidência suficiente para atribuir individualmente as outras sete falhas ou concluir que tenham a mesma causa. A declaração anterior de que todas as nove falhas provinham de duas suítes não está comprovada.

O helper visual também é consumido diretamente por `externalQueueVisualR01.test.cjs` e indiretamente pelo cenário 9 de `autoQueueSync.test.cjs`, via `externalQueueR01Harness.cjs`; `waitingNameTransportR02Harness.cjs` utiliza o mesmo helper. Estas dependências foram identificadas estaticamente, sem atribuir resultados individuais ausentes do log. O helper carregava React do app e tentava resolver `react-test-renderer` a partir do app, onde não está declarado nem instalado. QA declara e possui instalados React e renderer 19.3.0; o renderer declara peer React `^19.3.0`.

R03 altera exclusivamente `app/tests/helpers/visualR01Harness.cjs`: `createRequire` relativo ao `package.json` de `qa/regression` resolve React e renderer no mesmo ambiente, sem caminho absoluto ou `NODE_PATH`. Ambos os imports usam a mesma instância de React resolvida pelo Node no ambiente QA; os componentes carregados pelo harness recebem essa instância. Efeitos React, HTTP e gerenciador de sessão reais permanecem, sem mocks novos ou mudanças em assertions, manifests, lockfiles e produção. Não foram executados testes nesta correção. A compatibilidade efetiva e a identificação das demais falhas dependem da próxima A1 autorizada.

Cópia pré-validação preservada em `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-preA-20261201-184301`; relatório e patch de entrada conferidos pelos respectivos hashes da R02. Os artefatos históricos também foram copiados. A tarefa permanece aberta para inspeção e autorização de nova execução com Luna Medium.

## Campanha A — segunda tentativa após R03

O preflight confirmou branch `feature/heliom-participante-ux`, HEAD `6ac1abff218f6eee7439fbc62d53fa5bf91156b8`, index sem alterações staged, 50 caminhos no patch cumulativo e hashes iguais aos aprovados para a R02: patch `7fd7926a7a9372c3a7e22d9367a004df4169fca2a58793b8e8233d31f25fc144`; relatório `c1c33ef1207803ab8d9b481dfb10eb1daf32d337a5fb3766f18db948f0b5f1b0`. `git apply --reverse --check` e `git diff --check` passaram. No ambiente `qa/regression`, `react` e `react-test-renderer` resolveram para `node_modules` locais, ambos em 19.3.0, com peer React `^19.3.0`.

Antes da execução foi criada e verificada por SHA-256 uma nova cópia externa pós-R03 em `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-postR03-preA-20261201-190602-403f5c` (relatório, patch cumulativo, patches históricos 02A/05A e os três artefatos QA existentes). A cópia da primeira tentativa em `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-preA-20261201-184301` foi preservada. Logs integrais da nova execução estão fora da working tree em `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-CampaignA-20261201-190642-logs` (`A1.stdout.log`, `A1.stderr.log`, `A1.full.log` e `A1.meta.txt`). As suítes não referenciaram `.env` ou variáveis de banco na inspeção estática; A1 rodou com `NODE_ENV=test` e variáveis de conexão removidas do processo.

### A1 — resultado e interrupção

Comando em `app`: `node --test --test-reporter=tap` e as 12 suítes focadas autorizadas (`splashVisualR01`, `externalQueueVisualR01`, `waitingNameTransportR02`, `profileEmailVerification`, `httpClientTimeout`, `auth`, `splashScreen`, `authVisualIntegration`, `autoQueueSync`, `eventEntry`, `participante02aFilaVisual` e `participante05aDetalhesVisual`). Resultado do processo Node: 273 testes; 266 aprovados, 7 falhos, 0 ignorados, 0 cancelados; duração TAP 10.461,8616 ms (tempo externo do processo 11,107 s); exit code 1. A2 e A3 não foram executadas. O reporter TAP agrega a contagem entre os arquivos e não emitiu subtotais por arquivo; os registros de falha apontam quatro arquivos afetados e não apontaram falhas nos outros oito.

Falhas identificadas individualmente no log completo:

| Teste / arquivo | Evidência e classificação inicial |
| --- | --- |
| `RealArenaScreen: exibe nota de atualização automática...` — `app/tests/autoQueueSync.test.cjs:442` (assertion em 529) | Espera a mensagem antiga com “a cada 5 segundos”; a interface foi alterada para “Sua posição e chamada são atualizadas automaticamente.”. Expectativa visual desatualizada. |
| `HomeFlowScreen (Scenario 9)...` — `app/tests/autoQueueSync.test.cjs:1205` (assertion em 1209) | Regex procura `7º` no JSON serializado do renderer; o valor é composto por filhos de texto separados. A falha ocorreu na primeira assertion, então retry e atualização contextual seguintes não foram executados neste cenário. Expectativa/serialização visual desatualizada, com cobertura funcional subsequente não exercitada nesta execução. |
| `ENTRY-QR-01...` — `app/tests/eventEntry.test.cjs:756` | `SyntaxError: Invalid or unexpected token`; o stack passa por `questionnaireHarness.cjs:51` ao avaliar o `require('../../assets/images/logo-arenago.png')` de `HomeScreen.Brand`. O harness só trata a logo explicitamente para `RealArenaScreen.js`; Node tentou interpretar o PNG como JavaScript. Falha de infraestrutura do harness; o restante das assertions deste teste não foi executado. |
| `P01-14/22...` — `app/tests/eventEntry.test.cjs:790` (assertion em 799) | Espera “Horário de Brasília (America/Sao_Paulo)”, removido da apresentação visual conforme decisão aprovada; as assertions anteriores de evento, status, data e horários passaram. Expectativa visual desatualizada. |
| `R01 queue: real name, focus recovery, valid call and backend active transition` — `app/tests/externalQueueVisualR01.test.cjs:6` (assertion em 9) | Regex espera `7º` como texto contíguo no JSON, mas o renderer expõe número e ordinal em filhos de texto distintos. A primeira assertion interrompeu o cenário antes da verificação de foco, chamada e transição `active`; estas garantias não foram exercitadas nessa execução. Falha de expectativa de apresentação/serialização, com cobertura funcional posterior não exercitada. |
| `02A-R01 visual: posição usa Texts irmãos...` — `app/tests/participante02aFilaVisual.test.cjs:279` (assertion em 290) | Espera `lineHeight` indefinido, mas o estilo observado contém `36`. Incompatibilidade de assertion visual com o estilo atual; precisa de conferência visual/técnica para determinar se a expectativa ou o estilo deve prevalecer. |
| `02A-R01 visual: superfícies violeta...` — `app/tests/participante02aFilaVisual.test.cjs:295` (assertion em 298) | Espera o token antigo `#503078`; valor atual observado é `#241632`, conforme a paleta atual. Expectativa visual desatualizada. |

As falhas de apresentação não demonstram, por si, regressão funcional. Contudo, há verificações funcionais que não foram alcançadas nos três cenários indicados acima; portanto não se pode afirmar que toda a cobertura planejada de fila, retorno de foco, chamada, transição para `active`, ou Home tenha passado. A falha do harness impediu também o restante do teste ENTRY-QR-01. Não houve alteração de código, testes ou assertions durante a campanha.

### Situação das etapas seguintes

A2 (regressão completa do aplicativo) e A3 (QA independente e existing guard) foram interrompidas e permanecem pendentes. Nenhum teste de backend, acesso a banco, exportação, instalação, ou operação de publicação Git ocorreu. A contagem 266/273 pertence somente à tentativa A1 e não deve ser somada à primeira tentativa nem a uma futura regressão completa. Para retomar a campanha é necessário tratar a incompatibilidade do loader de asset no harness e revisar as assertions visuais identificadas, sem enfraquecer garantias funcionais, e obter nova autorização para execução. A campanha não está pronta para avançar à Campanha B.

## R04 — diagnóstico e estratégia antes da implementação

As sete falhas individuais e os trechos que não chegaram a executar estão registrados acima a partir do TAP integral. A estratégia é atualizar as expectativas específicas de texto, fuso, cor e métricas para o estado aprovado; verificar o ordinal por nós de texto e acessibilidade; resolver explicitamente a logo real no harness da Home; manter as demais assertions funcionais e inspecionar as suítes restantes. Nenhuma alteração de produção ou execução de testes está autorizada nesta revisão.

### R04 — alterações preparadas

O harness passou a resolver explicitamente a logo real da Home, verificando a existência do mesmo asset já tratado para Minha Arena. A mensagem de atualização esperada passou a ser “Sua posição e chamada são atualizadas automaticamente.”. Os dois cenários da fila verificam o valor `7º` e seu rótulo acessível no nó de posição; no estado chamado verificam a ausência desse nó. A assertion de fuso passou a verificar a ausência do rótulo removido, preservando as verificações de data e horários oficiais. Na Minha Arena, o `lineHeight` esperado passou de indefinido para `36`, valor existente na composição aprovada, e a superfície selecionada de `#503078` para `#241632`. As demais assertions dos cenários, inclusive foco, retry, chamada e transição `active`, foram mantidas.

A busca estática por referências à logo, texto de fuso, cores e asset anterior encontrou usos legítimos em testes de formatação, Admin e verificações de ausência. A inspeção não substitui a execução de A1, A2 e A3. Não houve alterações de produção ou execução de testes nesta R04; a prontidão permanece condicionada à conferência independente e à campanha autorizada posteriormente.

## Campanha A — terceira tentativa após R04

### R05 — diagnóstico e estratégia antes da implementação

O TAP e o relatório registram quatro falhas em A2: seletor de logout com capitalização antiga, logo de Eventos não registrada no harness e duas expectativas de listagem textual de jogos substituída por chips. A estratégia é usar o rótulo acessível real, registrar explicitamente o asset existente e verificar cada nome de jogo, mantendo as assertions de sessão, persistência e navegação. A1 permanece historicamente aprovada; não executar testes nesta revisão.

O preflight confirmou branch `feature/heliom-participante-ux`, HEAD `6ac1abff218f6eee7439fbc62d53fa5bf91156b8`, index vazio, 50 caminhos e hashes R04 do relatório e patch. A verificação reversa e `git diff --check` passaram; React e React Test Renderer foram resolvidos pelo ambiente QA, ambos em 19.3.0. A cópia externa pós-R04, com relatório, patch, patches 02A/05A e artefatos QA, está em `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-postR04-preA-20261201-211153`; manifesto SHA-256 incluído. As cópias e logs das tentativas anteriores foram preservados.

### R05 — correções preparadas

O seletor de logout passou do texto `SAIR DA CONTA` ao rótulo acessível `Sair da conta`, preservando chamadas, bloqueio de repetição e navegação. O harness registra a logo real especificamente para `ParticipationsRealScreen` e lê o arquivo para verificar sua existência. Nos dois cenários de edição e recuperação, as listas `Valorant, Roblox` e `Roblox, Valorant` foram substituídas por verificações individuais dos nomes exibidos nos chips. A assertion de isolamento após logout também verifica a ausência de cada nome individualmente. Assertions de payload, persistência, atualização, conta, sessão e navegação permanecem. A inspeção direcionada em QA encontrou logo, welcome e tokens registrados no harness; não foram identificadas outras incompatibilidades concretas nessa busca. Nenhum teste foi executado na R05; a retomada exige validação autorizada.

### Quarta tentativa — resultados

O preflight repetido confirmou branch `feature/heliom-participante-ux`, HEAD `6ac1abff218f6eee7439fbc62d53fa5bf91156b8`, index vazio, 51 caminhos e hashes de entrada do relatório e patch. `git diff --check` e `git apply --reverse --check` passaram. React e renderer continuaram resolvendo na versão compatível 19.3.0 no ambiente de QA. A cópia pós-R05 e o manifesto de hashes foram gravados em `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-postR05-resume-20261201-213001`.

| Etapa e comando | Resultado | Duração | Exit |
| --- | --- | --- | --- |
| A2-R05 — `node --test --test-reporter=tap tests/authNavigation.test.cjs tests/participationActionScreens.test.cjs tests/profileEditing.test.cjs` (`app`) | 40 aprovados, 0 falhos, 0 ignorados, 0 cancelados | 6.146 ms TAP / 7,131 s externa | 0 |
| A2 — `npm test` (`app`) | 1.351 aprovados, 0 falhos, 0 ignorados, 0 cancelados | 150.641 ms TAP / 152,038 s externa | 0 |
| A3 — `npm test` (`qa/regression`) | 52 aprovados, 0 falhos, 0 ignorados, 0 cancelados | 8.266 ms TAP / 9,137 s externa | 0 |
| A3 — `npm run test:existing-guard` (`qa/regression`) | 15 aprovados, 0 falhos, 0 ignorados, 0 cancelados | 469 ms TAP / 2,053 s externa | 0 |

A2-R05 confirmou que as verificações posteriores dos cenários afetados foram alcançadas. A regressão completa de 1.351 já inclui os testes focados; os 40 focados não são somados novamente. Logs completos (stdout, stderr, combinado e metadados), fora da working tree: `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-CampaignA4-20261201-213001-logs`. A3 executou apenas QA unitário independente e guard; não houve acesso a banco, backend real, instalação, build ou exportação mobile.

A campanha foi aprovada em todas as etapas previstas. A aprovação automatizada não constitui homologação física integral; essa tarefa permanece aberta até auditoria/decisão de encerramento do responsável. Os resultados das três tentativas anteriores e as revisões R01–R05 permanecem como histórico.

## Campanha B — exportação local Android/iOS

Preflight: branch `feature/heliom-participante-ux`, HEAD `6ac1abff218f6eee7439fbc62d53fa5bf91156b8`, index vazio, patch de 51 caminhos; hashes de entrada conferidos. `git diff --check` e aplicação reversa passaram. Snapshot pré-B em `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-postR05-resume-20261201-213001` (criado no preflight da retomada anterior) e diretório desta execução em `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-CampanhaB-20261201-214918`.

B1 Android foi tentada com o Expo local, `NODE_ENV=production`, `CI=1`, `EXPO_NO_DOTENV=1`, `EXPO_OFFLINE=1`, sem variáveis de banco, destino externo, código de saída 1 e duração 1,04 s. O processo falhou antes de exportar por erro de montagem de argumento no Windows: recebeu o output dir como `C:\DoJob\ProgramacaoMobile\app\ C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-CampanhaB-20261201-214918 \android`, resultando em `ENOENT` ao criar diretório. Nenhum bundle foi produzido; esta é falha de invocação/ambiente, sem evidência de erro de módulo ou asset. A tentativa e a causa estão em `logs/B1.stdout.log`, `B1.stderr.log`, `B1.full.log` e `B1.meta.txt` no diretório acima. B2 iOS não executada, conforme interrupção na primeira falha. Não repetir nem alterar código durante esta campanha.

### Retomada autorizada — exportações aprovadas

A sincronização documental corrigiu o patch cumulativo para refletir a atualização acima. A cópia externa pré-exportação foi conferida em `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PV01-preB-recovery-20261201-215546`. A CLI local foi invocada diretamente como `node <app/node_modules/expo/bin/cli> export`, evitando a camada `cmd.exe` que havia unido indevidamente o caminho ao argumento. Os destinos externos exclusivos foram resolvidos e conferidos antes da execução.

| Plataforma | Comando (a partir de `app`) | Exit | Duração externa | Bundle |
| --- | --- | --- | --- | --- |
| Android | `node C:\DoJob\ProgramacaoMobile\app\node_modules\expo\bin\cli export --platform android --output-dir C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PV01-CampB-resume-20261201-221609\android` | 0 | 20,262 s | `_expo/static/js/android/index-4ac11e373b5c7ba1c6de24a69b5dbf6b.hbc`, 3,2 MB |
| iOS | `node C:\DoJob\ProgramacaoMobile\app\node_modules\expo\bin\cli export --platform ios --output-dir C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PV01-CampB-resume-20261201-221609\ios` | 0 | 18,235 s | `_expo/static/js/ios/index-964fd0b52258a8ffa6ead3f1accc8002.hbc`, 3,2 MB |

Cada exportação produziu `metadata.json` e um bundle Hermes `.hbc`. Os manifestos de ambas listam `assets/images/logo-arenago.png`, `assets/images/auth/welcome-art.png` e `assets/images/auth/shared-background.png`. Os logs completos stdout/stderr/combinados e metadados estão em `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PV01-CampB-resume-20261201-221609\logs`. Os comandos usaram `NODE_ENV=production`, `CI=1`, `EXPO_NO_DOTENV=1`, `EXPO_OFFLINE=1`, uma URL pública fictícia local e ambiente sem variáveis de banco. Não houve erros de resolução de módulo ou asset. Os bundles demonstram exportação JavaScript/Hermes para os dois alvos; não constituem APK/AAB/IPA, build nativo ou homologação física.

### A1 — testes focados

Executado em `app`, com `NODE_ENV=test` e variáveis de banco removidas: `node --test --test-reporter=tap` com as 12 suítes focadas listadas no plano. Resultado: **273/273 aprovados**, 0 falhos, 0 ignorados, 0 cancelados; exit code 0; tempo TAP 19.639,6444 ms (tempo externo 20,280 s). Logs completos: `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-CampaignA3-20261201-211153-logs\A1.stdout.log`, `A1.stderr.log`, `A1.full.log` e `A1.meta.txt`.

### A2 — regressão completa do aplicativo

Executado em `app`: `npm test`, com ambiente isolado sem variáveis de banco. O processo terminou com exit code 1 após 148,823 s. O reporter `spec` registrou **1.347 aprovados e 4 falhos**, sem skips reportados; os testes passaram sem erros de carregamento por banco. A saída não fornece linha de total agregado, portanto a contagem é obtida pelos marcadores do reporter (1.351 resultados). Falhas:

| Teste | Diagnóstico inicial |
| --- | --- |
| `ProfileScreen logout calls auth.logout once...` — `app/tests/authNavigation.test.cjs:350`, assertion em 370 | Procura `SAIR DA CONTA`; a tela agora apresenta `Sair da conta`. Expectativa textual visual anterior. A assertion impede alcançar a chamada de logout neste teste; fluxo funcional precisa ser revalidado após adequar o seletor. |
| `histórico real oferece Avaliar evento somente para avaliação pendente` — `app/tests/participationActionScreens.test.cjs:20` | Harness não trata a logo `logo-arenago.png` de `ParticipationsRealScreen`; Node tenta interpretar o PNG e lança `SyntaxError`. Falha de resolução de asset no harness. |
| `editing loads every field...` — `app/tests/profileEditing.test.cjs:44`, assertion em 130 | Espera `Valorant, Roblox` como listagem textual; a interface aprovada mantém os jogos como chips. A falha ocorre depois das verificações de envio do payload e atualização do Perfil, mas impede concluir as assertions posteriores do cenário. |
| `Profile retries partial loading errors...` — `app/tests/profileEditing.test.cjs:242`, assertion em 261 | Espera `Roblox, Valorant` como lista textual, removida da apresentação. A falha encerra o cenário antes das verificações posteriores de recuperação. |

Não há evidência dessas falhas apontando regressão em produção; as duas assertions do Perfil são expectativas visuais obsoletas, e a falha do histórico é do harness. As verificações funcionais posteriores nos testes de logout e recuperação não foram exercitadas até o fim. Nenhuma correção foi realizada durante a validação.

### A3 — QA independente e guard

Não executados: a falha de A2 interrompeu a progressão conforme o critério da campanha. Não houve teste de backend, acesso a banco, instalação ou exportação Android/iOS.

Logs externos de A2: `C:\Users\JaviDansen\AppData\Local\Temp\ArenaGo-PARTICIPANTE-VISUAL-01-CampaignA3-20261201-211153-logs\A2.stdout.log`, `A2.stderr.log`, `A2.full.log` e `A2.meta.txt`. A tarefa permanece aberta e **não está pronta para a Campanha B** até tratar as duas expectations do Perfil e a resolução explícita do asset no harness, preservar as verificações funcionais que não foram alcançadas e obter nova validação autorizada.


## Consolidacao final das campanhas A e B

A implementacao visual foi aprovada pelo responsavel.
As auditorias independentes e as revisoes R01 a R05
foram concluidas.

### Campanha A - aprovada

- A1: 273/273 testes aprovados.
- A2-R05: 40/40 testes aprovados.
- Regressao completa do aplicativo: 1351/1351.
- QA independente: 52/52.
- Guard: 15/15.
- Total consolidado: 1418/1418, sem recontabilizar
  os testes focados.
- Nenhuma falha, cancelamento ou teste ignorado nas
  execucoes finais aprovadas.

### Campanha B - aprovada

As exportacoes foram executadas manualmente pelo responsavel,
no terminal PowerShell do VSCode, utilizando a CLI local
do Expo diretamente pelo Node.js, sem cmd.exe.

A primeira tentativa de B1 falhou por invocacao incorreta
do diretorio de saida. Tentativas posteriores pelo executor
do Codex nao produziram resultados verificaveis. Esses
resultados nao foram contabilizados como exportacoes aprovadas.

As exportacoes manuais corrigidas produziram:

| Indicador | Android | iOS |
| --- | --- | --- |
| Codigo de saida | 0 | 0 |
| Duracao total | 13,116 s | 10,187 s |
| Tempo Metro | 10,644 s | 8,112 s |
| Modulos | 1035 | 1032 |
| Bundle em bytes | 3204646 | 3196428 |
| Assets | 23 | 22 |
| Total de arquivos | 25 | 24 |
| Hermes | Confirmado | Confirmado |
| Erros e warnings reportados | Nenhum | Nenhum |

Bundles:

- Android: index-293e1af7a2ea29f410e62d713b90da8f.hbc
- iOS: index-3861def5461c0c8a835699babcb540d9.hbc

Os assets logo-arenago.png, auth/welcome-art.png e
auth/shared-background.png foram confirmados por SHA-256
nas duas exportacoes. Os logs tambem registram as logos
de Admin e Staff.

Os arquivos stderr.log estavam vazios. Nenhum erro ou
warning foi identificado nas saidas apresentadas.

Os comandos, metadados, logs, bundles, assets e manifesto
SHA-256 foram preservados em:

C:\Users\JaviDansen\AppData\Local\ArenaGo\QA-Evidence\PARTICIPANTE-VISUAL-01-final-4bzd9P

### Escopo e limitacoes

Nao houve necessidade de novos testes de backend ou
integracoes PostgreSQL, pois o escopo nao alterou
o backend ou o banco de dados.

As exportacoes comprovam o empacotamento local dos
bundles e assets para Android e iOS. Nao equivalem
a compilacoes nativas completas ou homologacao fisica
integral.

Permanecem registradas as limitacoes de validacao
fisica, incluindo animacao nativa, fontes ampliadas,
acessibilidade, teclado e barras do sistema.

As ressalvas nao bloqueantes das auditorias anteriores
permanecem documentadas.

### Parecer final

Implementacao visual aprovada e campanhas de validacao
A e B aprovadas. Tarefa apta para revisao final e
publicacao pelo responsavel, condicionada as verificacoes
finais de integridade.

Nenhuma operacao de staging, commit ou push foi realizada
por este procedimento.

