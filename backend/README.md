# ArenaGO — backend NestJS

API NestJS do ArenaGO, sob `/api/v1`, com Node `>=24.15.0`, TypeScript `6.0.3`, PostgreSQL/pg e Drizzle ORM. O código é versionado no GitHub; `develop` integra o trabalho e `main` é sincronizada após revisão e aprovação do responsável.

## Infraestrutura remota

O ambiente **ArenaGO-Develop**, usado para desenvolvimento e homologação, tem a API hospedada no Render e o PostgreSQL no Neon. A URL base pública da API é `https://arenago-develop.onrender.com`; o prefixo HTTP é `/api/v1`. O estado de publicação e migrations remotas é específico desse ambiente. Isso não declara a infraestrutura de produção implantada ou homologada.

O aplicativo Expo pode consumir essa API sem executar um backend ou PostgreSQL no computador do usuário. A configuração do cliente está em [`app/README.md`](../app/README.md). O ambiente local descrito abaixo é uma alternativa para desenvolvimento e testes isolados, não um pré-requisito para usar o app conectado ao ArenaGO-Develop.

Consulte [Arquitetura](../docs/arquitetura/ARQUITETURA_ARENAGO.md), [rotas e DTOs](../docs/arquitetura/API_ARENAGO.md) e [tabelas e migrations](../docs/arquitetura/DICIONARIO_POSTGRESQL_ARENAGO.md). Os contratos atuais substituem propostas antigas.

## Organização

`src/auth` cuida de identidade/sessões/TOTP/papéis/recuperação; `profile` e `games`, questionário e catálogo; `participations`, admissão/entrada/ciclo de vida; `events`, configuração Admin, operação Staff, filas, encerramento e BI; `evaluations`, leitura/escrita; `push-notifications` e `staff-notifications`, instalações e transporte; `database/schema`, modelo Drizzle. AppModule registra os módulos e Problem Details global. `drizzle/` mantém SQL/journal/snapshots; `test/unit` inclui HTTP simulado e `test/integration` contém campanhas PostgreSQL com destinos distintos.

## Desenvolvimento local opcional

Use Node/npm, um PostgreSQL dedicado e configuração própria apenas quando o trabalho exigir execução local ou testes isolados. Isso não é necessário para o app usar a API remota ArenaGO-Develop. `npm.cmd ci` em `backend/` instala a partir do lockfile; não aplica migrations. `.env.example` é uma lista inicial parcial. Não reutilize URLs autenticadas de outro ambiente nem publique configuração privada.

| Nome | Finalidade e requisitos |
| --- | --- |
| `NODE_ENV` | development/test/production; padrão development |
| `PORT`, `API_BIND_HOST` | Porta padrão 3000; bind padrão 127.0.0.1. LAN deve ser autorizada explicitamente, por exemplo 0.0.0.0 em desenvolvimento restrito |
| `DATABASE_URL` | Conexão do runtime. Exemplo apenas sintético: `postgresql://synthetic:synthetic@127.0.0.1:1/unused` |
| `DATABASE_DIRECT_URL` | Conexão direta preferida pelo CLI de migrations; confirmar mesmo destino lógico, sem imprimir URL autenticada |
| `DATABASE_CA_CERT` | CA quando necessária para TLS remoto validado; não desabilitar verificação de certificado |
| `JWT_SECRET`, `JWT_TEMP_SECRET` | Segredos próprios distintos, mínimo 32 caracteres; valores default de desenvolvimento são recusados em produção |
| `TOTP_ENCRYPTION_KEY`, `TOTP_RECOVERY_HMAC_KEY` | Chaves próprias da proteção TOTP/recuperação. Formato/independência validados em auth/*crypto.ts; não substituir chaves de credenciais já gravadas arbitrariamente |
| `ADMIN_IDEMPOTENCY_TTL_SECONDS` | Inteiro positivo obrigatório para operações Admin |
| `STAFF_IDEMPOTENCY_TTL_SECONDS` | Inteiro positivo obrigatório Staff |
| `PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS` | Inteiro positivo obrigatório ingresso/fila Participante |
| `EVALUATION_IDEMPOTENCY_TTL_SECONDS` | Inteiro positivo obrigatório avaliação |
| `ARENAGO_CIVIL_TIMEZONE` | Fuso civil do questionário; padrão America/Sao_Paulo |
| `ARENAGO_TRUSTED_PROXY_CIDRS` | Allowlist explícita de IPs/CIDRs; vazia/desconhecida significa proxy não confiável. Não usar range universal |
| `EVENT_CLOSURE_INTERVAL_MS` | 1000–3600000; padrão 30000 |
| `EVENT_CLOSURE_JOB_TEST_ENABLED` | Em test, scheduler só com true. Fora de test, false não desliga o job |
| `RESEND_API_KEY`, `RESEND_FROM` | Transporte de e-mail; manter somente no backend |
| `EMAIL_VERIFICATION_CONFIRMATION_URL` | Base pública de confirmação, HTTPS salvo localhost; sem autenticação/query/fragmento |
| `RESEND_TEST_RECIPIENT` | Exigido quando usar remetente de teste do provedor |
| `EMAIL_VERIFICATION_TTL_SECONDS` | Default 86400; inteiro positivo |
| `EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS` | Default 120 |
| `EMAIL_VERIFICATION_MAX_PER_HOUR` | Default 5 |
| `PUSH_PROVIDER` | none padrão; expo exige configuração e é recusado em NODE_ENV=test |
| `EXPO_ACCESS_TOKEN`, `EXPO_PUSH_PROJECT_ID` | Transporte Expo opcional; segredo e projeto válidos quando habilitado |
| `DRIZZLE_SCHEMA` | Override de schema do CLI; padrão ./src/database/schema/index.ts. Não apontar inadvertidamente a outro modelo |
| `DOTENV_CONFIG_PATH` | Controle do carregador dotenv em campanhas; usar arquivo inexistente em teste sintético, conforme runner aprovado |
| `TSX_TSCONFIG_PATH` | tsconfig.test.json nos runners backend que importam tsx |

TTLs definem validade de registros, não expurgo automático ou autorização de reenvio. Transporte e-mail indisponível é informado; redefinição de senha reutiliza o mailer e usa código manual, não exige nova URL de deep link. Variáveis de guardas PostgreSQL são específicas de cada suíte: confirme nomes em fixtures/helpers antes de preparar a campanha. Não existe uma URL genérica que autorize todas as integrações.

## Banco e migrations

O journal contém 0001–0014: identidade/perfil, eventos, credenciais/papéis, operação, idempotência, 2FA, preparação Staff, chamadas externas, catálogo, enrollment, push, índice recente, apresentação e estações padrão. O [dicionário](../docs/arquitetura/DICIONARIO_POSTGRESQL_ARENAGO.md) inclui cada arquivo, timestamp e hash dos bytes locais.

`db:check` verifica a estrutura de migrations, não o estado de um banco. `db:generate` gera arquivos; `db:migrate` aplica migrations e escreve em drizzle.__drizzle_migrations; `db:seed` escreve catálogo/questionário; `db:studio` acessa o banco. Não são operações de leitura nem etapas implícitas de npm ci. O CLI carrega dotenv e prefere DATABASE_DIRECT_URL; inspecione destino antes de executar.

Procedimento de aplicação somente mediante autorização específica: identificar host/porta/banco/role; autenticar identidade e privilégios; comparar SQL/journal/snapshots e histórico físico por timestamp/hash; identificar exatamente as pendentes; verificar compatibilidade de dados/objetos; executar o migrador oficial somente sobre o conjunto autorizado; conferir histórico/schema e preservação depois. Não alterar hashes de journal, reaplicar migrations, normalizar bytes históricos silenciosamente ou limpar tabelas para satisfazer guardas.

Em banco novo e dedicado explicitamente autorizado, os comandos existentes são `npm.cmd run db:check` e `npm.cmd run db:migrate`; `npm.cmd run db:seed` é operação separada que também exige inspeção e autorização. A R2.13 não criou migration: usa arena_entered_at existente. O desenvolvimento remoto foi informado com 14 migrations aplicadas; não consultar ou reaplicar automaticamente.

## Executar o serviço local

Após configurar um banco local dedicado e preparar seu schema pelo procedimento autorizado, em `backend/`:

```powershell
npm.cmd run start:dev
```

Start usa Nest; start:dev adiciona watch. `start:prod` executa `node dist/main.js` de build existente. O prefixo HTTP é `/api/v1`; não há rota de healthcheck específica presumida. Não usar login ou root público como evidência equivalente de teste autenticado completo.

A inicialização faz inserções idempotentes de catálogo/versão em módulos e regulariza encerramentos; não iniciar para mera inspeção. App de celular usa IP LAN/HTTPS autorizado; ajustar bind/firewall conforme a rede, preservando autenticação e TLS. Encerramentos regulares não dependem de manter aplicativo aberto.

## Comandos de validação existentes

Executar somente com escopo, modelo e ambiente autorizados pelo AGENTS.md. Nenhum foi executado nesta consolidação.

| Comando em backend/ | Execução efetiva | Observação |
| --- | --- | --- |
| `npm.cmd run build` | nest build | Build oficial; deleteOutDir=true, rootDir=src no tsconfig.build.json. Regenera dist |
| `npm.cmd run lint` | eslint src/**/*.ts test/**/*.ts | Não usa --fix; o glob não inclui necessariamente .cjs |
| `npm.cmd run typecheck:test` | tsc --project tsconfig.test.json | noEmit=true, incremental=false; inclui src/test |
| `.\node_modules\.bin\tsc.cmd --project tsconfig.build.json --noEmit --incremental false` | Typecheck produção sem emissão | Invocação direta do binário local; não há script typecheck:production |
| `npm.cmd test` | tsx --test test/unit/*.test.ts | Não inclui automaticamente o arquivo histórico .test.cjs nem impõe concurrency=1 |
| `npm.cmd run test:integration` | tsx --tsconfig tsconfig.test.json --test --test-concurrency=1 test/integration/*.test.ts | PostgreSQL real: não executar indiscriminadamente; guardas/destinos divergem |
| `npm.cmd run db:check` | drizzle-kit check | Não aplicar ou gerar migration como parte da verificação |

Para campanha unitária/HTTP dirigida, o padrão anterior aprovado usa Node v24.15.0, `--import tsx`, `TSX_TSCONFIG_PATH=tsconfig.test.json`, `--test-concurrency=1`, arquivos explícitos, ambiente NODE_ENV=test, dotenv inexistente, URLs sintéticas em 127.0.0.1:1, quatro TTLs e JWTs somente sintéticos. Não expor credenciais reais nem carregar .env privado. Capturar TAP/spec, stdout/stderr, exit code real, sinal, duração e inventário de casos. Se ENOMEM do loader ocorrer antes da descoberta, classificar bloqueio ambiental e entregar execução manual, sem sucessivas tentativas.

Integrações físicas exigem autorização por campanha, banco exato, identidade `current_database()`, role e privilégios, journal físico, tabelas necessárias, fixtures isoladas, rollback e preservação. Arenago_events_test usa role arenago e arenago_roles_test usa role arenago_roles_test nos executores documentados; não confundir com autorização para superusuário ou outro destino. Prefixos históricos em algumas suítes são intencionais. As integrações R2.13 aprovadas não autorizam repetir todos os arquivos existentes.

## Contratos e operação

A API tem sessões/tokens/TOTP, perfil/questionário, participação/código/QR/filas, comandos Staff, configuração e catálogo Admin, Histórico/BI e avaliações. Consulte [API](../docs/arquitetura/API_ARENAGO.md) para todos os métodos e fontes de DTO. Erros seguem Problem Details, com códigos por domínio; falha de rede não confirma rollback. Idempotência e autorização são verificadas transacionalmente.

No PATCH de evento, nome/ícone/localização são atômicos, mas sem expectedUpdatedAt; qualquer participação bloqueia update_event. Remoção de estação tem regra própria até a primeira entrada efetiva, com guardas de closure/prazo/histórico e lock de evento compartilhado com ingresso. Não alterar catálogo a partir da estação do evento. BI distingue registros, entradas e usuários únicos, com durações A/B independentes.

## Publicação e limites

Backend informado no Render ArenaGO-Develop: commit e6fea4662b5f9edc43b300ee83b16fb090c45e61; código final frontend 18bb819 não requer novo build/deploy do serviço. Endpoint público, deploy e proveniência estão no [QA](../docs/qa/QA_ARENAGO.md#estado-remoto-e-produção). Não há nova validação autenticada remota independente nesta revisão nem comprovação de auto-deploy por configuração versionada. Neon/Render só podem ser acessados sob autorização própria; não copiar URLs de conexão para documentos.

Prontidão de produção, política LGPD integral, topologia de proxy, recuperação TOTP geral, carga/monitoramento e retenção de intenções Staff têm limitações. Consulte [QA](../docs/qa/QA_ARENAGO.md) para não confundir campanhas específicas com certificação completa.
