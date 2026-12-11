# ArenaGO — aplicativo Expo

Aplicativo React Native/Expo para Participante, Staff e Admin, conectado à API NestJS. O ambiente remoto **ArenaGO-Develop** usa Render para a API e Neon para o PostgreSQL e atende desenvolvimento e homologação.

## Início rápido com a API remota

No PowerShell, a partir da raiz do repositório, com Node/npm compatíveis instalados, configure a origem pública antes de iniciar o Expo.

```powershell
Set-Location app
npm.cmd ci
$env:EXPO_PUBLIC_API_BASE_URL = 'https://arenago-develop.onrender.com'
npm.cmd start
```

Abra o projeto no Expo Go ou em um development build compatível. O cliente acrescenta `/api/v1` à origem. O backend e o banco locais são opcionais para esse modo de uso.

Sem variável de configuração nem override explícito, o cliente utiliza **`http://127.0.0.1:3000` como fallback**, conforme [apiConfig.js](config/apiConfig.js). O endereço remoto precisa ser configurado. A variável `EXPO_PUBLIC_API_BASE_URL` contém somente a URL pública e pode ser incorporada ao app. Nunca inclua tokens, senhas ou URLs autenticadas. Ela também pode ser definida em um `.env` local não versionado.

Use Node 24.15.0 ou superior para alinhar o ambiente às campanhas documentadas. O app não declara `engines` próprio. Versões da stack estão em [Arquitetura](../docs/arquitetura/ARQUITETURA_ARENAGO.md#arquitetura-geral).

## Comandos de execução

| Comando em `app/` | Finalidade |
| --- | --- |
| `npm.cmd start` | Iniciar o Expo. |
| `npm.cmd run android` | Iniciar o Expo com opção Android. |
| `npm.cmd run ios` | Iniciar o Expo com opção iOS em ambiente compatível. |
| `npm.cmd run web` | Iniciar o Expo web. |
| `npm.cmd test` | Executar a suíte Node definida no manifest, conforme autorização de validação. |

Windows não oferece simulador iOS nativo. O manifest não define comandos de lint, typecheck ou distribuição do app.

## Configuração e alternativa local

| Variável pública | Uso |
| --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | Origem preferencial, como `https://arenago-develop.onrender.com`. |
| `EXPO_PUBLIC_API_URL` | Compatibilidade com configuração antiga. Prefira `BASE_URL`. |
| `EXPO_PUBLIC_PUSH_ENABLED` | Habilitação do cliente de push quando build, projeto e credenciais estiverem preparados. |
| `EXPO_PUBLIC_EXPO_PROJECT_ID` | Identificador público do projeto Expo usado pelo push quando aplicável. |

A referência `.env.example` é parcial. Configuração privada do backend, incluindo banco, JWT, TOTP e transporte de e-mail, permanece fora do cliente.

Para desenvolvimento ou testes isolados com API local, siga o [README do backend](../backend/README.md), com banco dedicado e autorizações próprias. No emulador Android padrão, use uma origem alcançável como `http://10.0.2.2:3000`. Em aparelho físico, use o IP LAN autorizado do computador. Configure a variável antes de iniciar o Expo. A API de produção exige HTTPS e configuração própria.

## Organização e referências

`App.js` e `navigation/` organizam os provedores e as rotas. `screens/` contém os fluxos dos três perfis. `services/` reúne HTTP, parsing, intenções e integrações. `context/`, `components/` e `theme/` mantêm estado compartilhado, componentes e tokens.

O [Panorama](../docs/geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md) apresenta as capacidades dos perfis. A [Arquitetura frontend](../docs/arquitetura/ARQUITETURA_ARENAGO.md#frontend) detalha sessão, precedência de perfis, stores, hooks, recuperação, notificações e design system. Os nomes históricos de componentes demo não determinam o fluxo autenticado atual. O [índice](../docs/README.md) localiza contratos e relatórios.

## Validação dirigida e distribuição

As validações seguem autorização e seleção de modelo do `AGENTS.md`. Um exemplo dirigido, dentro de `app/`, usa ambiente sintético.

```powershell
$env:NODE_ENV = 'test'
$env:TZ = 'UTC'
node.exe --test --test-concurrency=1 --test-reporter=spec tests/adminEventSettings.test.cjs
```

O [QA](../docs/qa/QA_ARENAGO.md) explica captura de TAP/spec, escopos, resultados por versão e limites dos harnesses. O [QA independente](../qa/regression/README.md) descreve as dependências de renderer. Arquivos `.integration.test.cjs` do app podem simular transporte e não significam, por seu nome, PostgreSQL físico.

`app.json` configura câmera, SecureStore, splash e notificações. Não há `eas.json` versionado. Development builds, assinatura, lojas, instalação do candidato e push em aparelhos dependem de configuração e evidência próprias. Consulte o [Planejamento](../docs/geral/PLANEJAMENTO_ARENAGO.md#distribuição-e-disponibilização).
