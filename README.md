# ArenaGO

O ArenaGO é uma plataforma integrada para eventos presenciais de entretenimento e jogos. Participantes acessam eventos, filas e avaliações; equipes Staff operam entradas, estações e atendimentos; administradores gerenciam eventos, acessos e indicadores.

## Plataforma e infraestrutura

O aplicativo React Native/Expo consome a API NestJS hospedada no Render. A API utiliza PostgreSQL hospedado no Neon. O ambiente remoto **ArenaGO-Develop** atende desenvolvimento e homologação. O código-fonte é versionado no GitHub, com `develop` como branch de integração e `main` sincronizada após revisão e aprovação do responsável.

```mermaid
flowchart LR
  App[Aplicativo React Native / Expo] -->|HTTPS · /api/v1| API[API NestJS · Render<br/>ArenaGO-Develop]
  API -->|SQL| DB[(PostgreSQL · Neon<br/>ArenaGO-Develop)]
  GH[Repositório GitHub<br/>develop → main após revisão] -. código versionado .-> App
  GH -. código versionado .-> API
```

ArenaGO-Develop é o ambiente remoto de desenvolvimento/homologação. Sua existência não significa que o ambiente de produção esteja implantado, homologado ou pronto para uso público. Distribuição do aplicativo em lojas também não está declarada como concluída.

## Executar o aplicativo conectado à API remota

O backend e o PostgreSQL locais **não são pré-requisitos** para usar o aplicativo com a API remota. Com Node/npm compatíveis e Git instalados, no PowerShell:

```powershell
Set-Location app
npm.cmd ci
$env:EXPO_PUBLIC_API_BASE_URL = 'https://arenago-develop.onrender.com'
npm.cmd start
```

Abra o projeto no Expo Go ou em um development build compatível. O cliente adiciona `/api/v1` à base configurada. `EXPO_PUBLIC_API_BASE_URL` é pública e não deve conter senhas, tokens ou outros segredos. A configuração pode ser definida no ambiente antes de iniciar o Expo ou em um arquivo `.env` local não versionado. Para acessar a API de desenvolvimento, use apenas dados e contas apropriados a esse ambiente.

Consulte [app/README.md](app/README.md) para detalhes de configuração e execução do cliente.

## Funcionalidades por perfil

| Perfil | Principais recursos |
| --- | --- |
| Participante | Cadastro e autenticação, questionário, acesso por código/QR, filas e participação na Arena, histórico, avaliações e estatísticas. |
| Staff | Eventos autorizados, controle de entrada, chamadas, estações, filas e atendimento operacional. |
| Admin | Criação e gerenciamento de eventos e catálogo, permissões, Histórico e BI individual e consolidado. |

## Stack e estrutura

| Área | Tecnologia |
| --- | --- |
| Aplicativo | React Native e Expo |
| API | NestJS e TypeScript |
| Banco de dados | PostgreSQL e Drizzle ORM |
| Repositório | Git e GitHub |
| Hospedagem remota de desenvolvimento | Render (API) e Neon (PostgreSQL) |

```text
app/             Aplicativo Expo, telas, navegação, serviços e testes frontend
backend/src/     Módulos NestJS e schemas Drizzle
backend/drizzle/ Migrations SQL e metadados Drizzle
backend/test/    Testes unitários, HTTP e integrações PostgreSQL
docs/            Documentação do produto, arquitetura, API, QA e refinamentos
qa-evidence/     Patches e evidências históricas por tarefa
```

## Desenvolvimento local opcional

Para trabalhar sem depender da API remota, é possível executar uma API e um PostgreSQL locais isolados. Essa configuração é uma alternativa para desenvolvimento e testes; não é necessária para executar o app conectado ao ArenaGO-Develop. Siga as instruções de [backend/README.md](backend/README.md), incluindo a configuração de banco dedicado e as guardas de migrations. Não aponte ferramentas de desenvolvimento para produção nem execute migrations sem autorização.

O fluxo local básico do Expo continua sendo `npm.cmd ci` e `npm.cmd start` dentro de `app/`. Para direcioná-lo a uma API local, defina `EXPO_PUBLIC_API_BASE_URL` para o endereço alcançável pelo dispositivo: por exemplo, `http://10.0.2.2:3000` no emulador Android padrão ou o IP LAN do computador em aparelho físico. O cliente acrescenta `/api/v1`.

## Documentação

- [Índice de documentação](docs/README.md)
- [Panorama do produto](docs/geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md)
- [Arquitetura da plataforma](docs/arquitetura/ARQUITETURA_ARENAGO.md)
- [Contratos da API](docs/arquitetura/API_ARENAGO.md)
- [Dicionário PostgreSQL](docs/arquitetura/DICIONARIO_POSTGRESQL_ARENAGO.md)
- [Evolução e decisões pendentes](docs/geral/PLANEJAMENTO_ARENAGO.md)
- [QA e evidências](docs/qa/QA_ARENAGO.md)
- [README do aplicativo](app/README.md)
- [README do backend](backend/README.md)

Os relatórios especializados preservam campanhas, falhas, hashes e limitações por versão. Consulte-os para detalhes de evidência; números de campanhas sobrepostas não devem ser somados como se fossem uma única execução.
