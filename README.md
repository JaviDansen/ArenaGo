# ArenaGO

Plataforma de eventos presenciais de entretenimento e jogos: ingresso na Arena, filas externas/internas, estações de atendimento, avaliações e BI administrativo. O repositório contém aplicativo React Native/Expo e API NestJS/PostgreSQL. Participante, Staff e Admin usam integração real; os componentes antigos de demonstração não representam o percurso autenticado atual.

Referência documental: **10/12/2026**, branch `develop`, commit `18bb819751aa473aa37bffea4542cdfc57a14410`. O código atual prevalece para comportamento; planejamento registra decisões; relatórios registram evidências por versão e escopo.

## Comece por aqui

- [Índice completo da documentação](docs/README.md): responsabilidades, atualidade e inventário dos 135 documentos da baseline.
- [Panorama do produto](docs/geral/PANORAMA_ARENAGO_IMPLEMENTACAO.md): jornadas, funcionalidades, infraestrutura e pendências atuais.
- [Arquitetura backend](docs/arquitetura/ARQUITETURA_BACKEND_ARENAGO.md), [API](docs/arquitetura/API_ARENAGO.md) e [dicionário PostgreSQL](docs/arquitetura/DICIONARIO_POSTGRESQL_ARENAGO.md): contratos, 97 rotas, 28 tabelas e 14 migrations.
- [Planejamento reconciliado](docs/geral/PLANEJAMENTO_ARENAGO.md): decisões aprovadas, substituições e lacunas, sem novo roadmap.
- [Aplicativo](app/README.md), [backend](backend/README.md) e [QA](docs/qa/QA_ARENAGO.md): execução e evidências.

## Produto implementado

| Perfil | Capacidades atuais |
| --- | --- |
| Participante | Cadastro/login, recuperação de senha, verificação de e-mail, questionário, código/QR, participação/fila/Arena, saída, histórico, avaliação/edição e estatísticas reais. |
| Staff | Eventos autorizados, Controle de Entrada e chamadas externas persistidas, experiências/estações, filas, atendimento, disponibilidade, polling e pull-to-refresh com guardas durante POST. |
| Admin | TOTP, eventos reais, criação exclusiva pelo catálogo, ícone/localização, estações padrão e individuais, permissões, operação/encerramento, Histórico, BI individual/consolidado e PDF/CSV. |

Uma inscrição não equivale à entrada efetiva. Participações únicas por evento, entradas e população de duração são medidas diferentes. A remoção de estação agora é permitida até a primeira entrada persistida do evento, preservando bloqueios de prazo/closure/histórico e concorrência. Edição geral do evento continua bloqueada após participação registrada. Consulte os detalhes no Panorama e na Arquitetura.

## Stack e estrutura

| Área | Versões declaradas |
| --- | --- |
| App | Expo `~58.0.23`, React Native `0.88.1`, React `19.3.0` |
| Backend | Node `>=24.15.0`, NestJS `12.1.3`, TypeScript `6.0.3` |
| Persistência | PostgreSQL, Drizzle ORM `^0.45.4`, Drizzle Kit `^0.31.11`, pg `^8.23.1` |

```text
app/             Telas, navegação, contextos, serviços e testes frontend
backend/src/     Módulos NestJS e schemas Drizzle
backend/drizzle/ SQL, journal e snapshots versionados
backend/test/    Unitários, HTTP e integrações físicas com guardas
qa/regression/   Suíte independente, rede/armazenamento simulados
qa-evidence/     Patches por tarefa e evidências históricas
docs/            Referências atuais, inventário e relatórios cronológicos
```

## Desenvolvimento local

Pré-requisitos: Node/npm compatíveis, Git, PostgreSQL dedicado preparado com autorização e Expo Go SDK 58 ou ambiente nativo compatível. No Windows use PowerShell e `npm.cmd`. O projeto possui manifests separados; não há package.json na raiz.

No backend, configure apenas o banco local autorizado e os segredos próprios, incluindo os quatro TTLs explícitos, conforme [backend/README.md](backend/README.md). O `.env.example` é parcial, não uma configuração completa de produção. Após preparar o schema com o procedimento autorizado:

```powershell
Set-Location backend
npm.cmd ci
npm.cmd run start:dev
```

Em outro terminal, configure `EXPO_PUBLIC_API_BASE_URL` no app e execute:

```powershell
Set-Location app
npm.cmd ci
npm.cmd start
```

O cliente acrescenta `/api/v1`; a variável deve ser a base da API. Em celular físico, localhost é o próprio aparelho: use a interface LAN acessível do computador ou o endpoint HTTPS autorizado. Nenhuma variável `EXPO_PUBLIC_*` deve conter segredo. Iniciar a API pode executar inserções idempotentes de catálogos e regularização temporal; não é operação somente leitura. Migrations e seeds não são etapas automáticas de instalação.

## Publicação e evidências atuais

A inspeção local confirma `18bb819` como commit frontend/testes/documentação posterior ao backend `e6fea4662b5f9edc43b300ee83b16fb090c45e61`. O responsável informa backend ArenaGO-Develop publicado em `https://arenago-develop.onrender.com`, deploy `dep-dcdgvufb9u1s73beaa4g` live às 17:48:52 de 10/12/2026 (Brasília), e migrations 0001–0014 no desenvolvimento. Não houve nova conferência remota nesta consolidação.

REFINAMENTO-03-R2 contém 21 ajustes e homologação visual final aprovada pelo responsável em 10/12/2026. Testes frontend recentes: 51/51 nos três arquivos afetados; campanha anterior 66/66 mantida separadamente. R2.13: unitário 4/4 e PostgreSQL 13/13, exit 0, com preservação informada. Lint, typechecks e build aplicáveis estão aprovados nos relatórios. R2 dispensa migration nova; o último commit não exige novo deploy backend. Esses resultados não são somados a campanhas completas antigas.

Não há nova comprovação independente de teste remoto autenticado após a publicação final. Há limites documentados de privacidade/retenção, origem de intenções Staff, campanhas físicas históricas, recuperação geral TOTP e distribuição nativa. Não se declara prontidão de produção, LGPD integral ou ausência de vulnerabilidades.

## Fluxo de trabalho

`develop` é integração; `main` não é modificado por esta consolidação. Revisão, versionamento e publicação cabem ao responsável. `AGENTS.md` define modelo e autorização para validações, guardas PostgreSQL e restrições Git. Comandos documentados não autorizam sua execução automática. Relatórios preservam falhas e tentativas anteriores; o [QA consolidado](docs/qa/QA_ARENAGO.md) explica como interpretar sobreposições.
