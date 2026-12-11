# ArenaGO — aplicativo Expo

Referência: 10/12/2026, commit `18bb819`. Aplicativo real para Participante, Staff e Admin, com API NestJS em `/api/v1`. Este README cobre organização e execução; [Panorama](../docs/geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md) cobre jornadas completas e estado, e [índice](../docs/README.md) relaciona relatórios históricos.

## Stack e diretórios

Expo `~58.0.23`, React Native `0.88.1`, React/DOM `19.3.0`, Navigation native `^7.4.1`, native-stack/bottom-tabs `^7.19.2`. DateTimePicker `9.2.1`; SecureStore `~58.0.2`, Camera `~58.0.14`, Crypto `~58.0.7`, Notifications `~58.1.8`, FileSystem `~58.0.13` e Sharing `~58.0.22`. São versões do manifest, não um novo install ou build. Use Node 24.15.0 ou superior para alinhar as campanhas; app não declara engines próprio.

| Diretório/arquivo | Responsabilidade |
| --- | --- |
| `App.js`, `index.js` | Provedores, gate de sessão/splash e árvore de navegação |
| `navigation/MainTabs.js` | Início, Eventos e Perfil do participante |
| `context/` | AuthContext, ParticipationContext e critérios de acesso Admin |
| `screens/auth`, `profile`, `home`, `participation`, `arena`, `event-entry` | Jornadas do participante e autenticação |
| `screens/staff/` | Navigator por evento, painel, entrada e estações |
| `screens/admin/` | Home, eventos/wizard/estrutura/operação, catálogo, permissões, Histórico/BI |
| `services/` | Cliente HTTP, parsing, leitura/mutação, storage de intenções, push e exportação |
| `components/ui`, `theme/` | Componentes reutilizáveis, ícones, tokens, ratings e estados |
| `tests/` | Testes Node/Babel com transportes simulados e harnesses de React |

Os diretórios/telas demo antigos não comprovam a ausência de integração. O roteamento autenticado resolve o destino real; não substituir dados de servidor por mocks como fallback.

## Identidade, sessão e navegação

Cadastro/login/recuperação de senha/validação de e-mail são serviços reais. AuthContext confirma `/auth/me` após login/refresh/restauração; falha bloqueia a área e oferece recuperação. Senha/TOTP e convites usam os contratos Auth. Tokens não são persistidos em localStorage/AsyncStorage: access em memória; refresh no SecureStore nativo; no web ambos em memória. Refresh tem uma execução por vez e resposta incerta impede repetição automática insegura.

A precedência é `admin > staff > participante`: AdminArea, StaffPending/StaffEventsNavigator ou questionário/MainTabs. Mudança de usuário/sessão altera a chave da navegação e invalida callbacks. IDs de rota não conferem autorização; backend verifica cada comando. Logout limpa estado e tenta revogar sessão remota, comunicando falha sem confirmar revogação desconhecida.

## Fluxos por perfil

Participante: questionário real, perfil/estatísticas, ingresso manual/QR, fila externa e participação atual, Arena/filas internas/chamadas, saída e avaliações, histórico e detalhes. Histórico preserva acesso a avaliações antigas/múltiplas; Home mantém tag/estrelas e mensagem recuperável em falha de consulta. Nota ausente não ganha estrelas; aguardar fora não conta como entrada/tempo de Arena. Recuperação de senha foi implementada pela PARTICIPANTE-03, superando o aviso de indisponibilidade descrito nos READMEs antigos.

Staff: descoberta de eventos autorizados, seleção, painel, Controle de Entrada, chamadas por callId, filas/estações e atendimento. Stores de serviços isolam identidade/evento e preservam intenções críticas. Polling de 5s operacional e 60s de eventos/fase, foco/foreground, deduplicação e proteção de resposta tardia. RefreshControl permanece estruturalmente presente no contêiner desde R4, com guardas que bloqueiam gestos sem contexto ou durante POST; não substituir isso por montagem condicional que remonta o painel.

Admin: Home real e navegação inferior; criação com ícone/localização opcionais e catálogo obrigatório; modelos com estações padrão, arquivamento e atualização; estrutura individual independente do catálogo; horários/fila/closure/Staff; Histórico/BI/perfil agregado/exportação; gestão de administradores e TOTP. A regra R2.13 de remover estação depende da primeira entrada persistida, e não do início agendado nem simples inscrição. O frontend sempre respeita `canRemove`, confirmação e servidor.

Informações gerais reúnem nome/ícone/localização em um formulário e um PATCH. Somente campos alterados são enviados; chave/corpo de intenção são mantidos em resultado incerto e a leitura precede repetição. `update_event` inteiro bloqueia após participação registrada; consulta BI falha fechada, prazos bloqueiam e orientações explicam. Não existe `expectedUpdatedAt` nesse PATCH. O backend continua a confirmar elegibilidade quando a contagem pontual ficou desatualizada.

BI usa `arenaEntries` e `uniqueParticipants` como séries distintas com x comum, escala comum e valores reais; zero não é ausente. Rótulos ficam fora da área dos pontos. BI individual atualiza via pull-to-refresh e polling/foco, sem botão Atualizar indicadores. Fontes e particularidades estão nos [relatórios R2](../docs/refinamentos/REFINAMENTO_03_R2_IMPLEMENTACAO.md) e [REF03](../docs/refinamentos/REFINAMENTO_03_IMPLEMENTACAO.md).

## Estado e recuperação

Serviços `adminEventsService`, `adminExperienceCatalogService`, `adminHistoryService`, `adminBiService`, `adminGeneralBiService` e `adminPermissionsService` validam contratos reais. Hooks `useAdminEventPanel`, `useAdminBi`, `useAdminHistory`, `useGeneralBiRead` coordenam leitura; flows/intents preservam operações administrativas. Serviços Staff e ParticipationContext tratam seus domínios próprios.

Estado de rascunho é local, não persistência de backend. Navegação entre etapas preserva dados confirmados/rascunho conforme flow. Intenções antigas de criação livre não viram template por nome. Falha HTTP, timeout, storage ou refresh não autorizam apagar intenção desconhecida ou duplicar POST. Respostas antigas são invalidadas por conta, sessão, foco e evento conforme cada fluxo. Relatórios identificam limites de prova de origem/retenção e diferenças entre storage web/nativo.

## Componentes e tokens visuais

Tokens gerais ficam em `theme/`; `CatalogIcon`/`catalogIcons` preservam emojis coloridos e fallback, com cor explícita nos ícones monocromáticos Admin. Para o Admin real, `AdminAccentTheme` e `AdminBrandUI` reutilizam `AdminLiveUI.liveColors`, compartilhado com a renderização Staff: accent `#b960f5`, border `#c476ed`, background `#090412`, surface `#151020`, muted `#c7b9d9`, iconFill `#38204f`; demais valores vêm de adminTheme. Não confundir os tokens demo antigos com o accent efetivo. Segunda série do gráfico: `#9CAAF5`, sem alterar a primeira.

AdminButton, AdminLiveScreen, seções/fields, cartões e logout compartilhado preservam raios/tipografia, estados e semântica. Botões de acesso usam wrappers equivalentes, ícones e rótulo acessível Visualizar QR Code, embora o rótulo visual seja QR Code. Atalhos de estação têm toque mínimo 44 pontos e lixeira desabilitada com explicação. Não alterar a identidade do Participante a partir dos tokens Admin.

Safe area, rolagem quando necessária, quebra responsiva e labels/roles de acessibilidade fazem parte dos componentes; testes de propriedades em 320 pontos/fonte 2 não são medição nativa de todas as fontes/aparelhos. A homologação visual final R2 foi aprovada pelo responsável em 10/12/2026; preserva-se a distinção dessa observação para regressões automatizadas. Apesar do nome histórico, `AdminDemoNavigator.js` registra as telas administrativas reais; o nome do arquivo não demonstra uso de dados fictícios.

## Configuração e execução local

A partir de `app/`, com dependências dos lockfiles:

```powershell
npm.cmd ci
npm.cmd start
```

Scripts existentes: `android`/`ios`/`web` executam `expo start` com a plataforma; `test` executa `node --test tests/*.test.cjs`. iOS requer ambiente compatível; Windows não possui simulador iOS nativo. Não há script de lint/typecheck/build/distribuição no package.json do app.

Variáveis públicas (veja `.env.example`, sem copiar segredos):

| Nome | Finalidade/exemplo seguro |
| --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | Base HTTP local `http://127.0.0.1:3000` ou HTTPS autorizado; cliente acrescenta `/api/v1` |
| `EXPO_PUBLIC_API_URL` | Compatibilidade de configuração antiga quando tratada pelo cliente; prefira BASE_URL |
| `EXPO_PUBLIC_PUSH_ENABLED` | `false` padrão de exemplo; só habilitar com build/projeto/credenciais configurados |
| `EXPO_PUBLIC_EXPO_PROJECT_ID` | Identificador público do projeto Expo para push quando aplicável |

Em emulador Android padrão, API local pode usar `http://10.0.2.2:3000`; celular físico usa IP LAN acessível ou HTTPS público. `API_BIND_HOST` do backend e firewall precisam permitir a interface autorizada. URL pública do app não deve conter usuário/senha. Em produção a configuração da API exige HTTPS. Não copiar DATABASE_URL, JWT, TOTP ou chave Resend para Expo. Arquivos .env reais não foram lidos nesta tarefa.

## Testes e distribuição

Exemplo de campanha dirigida, somente após autorização/modelo conforme AGENTS.md:

```powershell
$env:NODE_ENV = 'test'
$env:TZ = 'UTC'
node.exe --test --test-concurrency=1 --test-reporter=spec tests/adminEventSettings.test.cjs
```

Capturar TAP/spec no mesmo processo evita repetir campanha para obter outro reporter. Fixtures usam clientes sintéticos, não API remota. Ver [QA](../docs/qa/QA_ARENAGO.md) e [QA independente](../qa/regression/README.md) para dependências do renderer e limites. Testes .integration.test.cjs do app frequentemente simulam transporte; o nome não significa PostgreSQL físico.

app.json configura câmera, SecureStore, splash e notificações; não há eas.json versionado. Scripts `expo start` não geram APK/IPA nem provam distribuição. Development builds, assinatura, loja, instalação final e push remoto dependem de configuração e evidência próprias. Não houve build/distribuição nesta consolidação.
