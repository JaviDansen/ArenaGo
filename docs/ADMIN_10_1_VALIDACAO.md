# ADMIN-10.1 — Validacao automatizada

## 1. Identificacao

- Data: 02/12/2026.
- Branch: feature/admin-analytics.
- HEAD: 6ef39da18336f0b1669c62f3c5922a0ecd5ca01b.
- Implementacao: Sol.
- Revisao independente: Luna.
- Revalidacao final: ambiente local do responsavel.
- Documento original: ADMIN_10_1_IMPLEMENTACAO.md.

## 2. Revisao independente e frontend

A revisao independente inicial apresentou parecer B,
com 129 de 130 testes frontend direcionados aprovados
e 1.362 de 1.362 testes backend aprovados.

A falha frontend foi posteriormente corrigida.
O teste corrigido e a suite completa frontend foram aprovados.

A contagem exata da ultima suite frontend nao consta
nas evidencias recuperadas para este relatorio.

Os typechecks dos testes e da aplicacao backend
foram aprovados.

## 3. Investigacao das falhas locais

Campanhas intermediarias:

| Campanha | Aprovados | Falhas |
|---|---:|---:|
| Backend paralelo | 1242 | 12 |
| Backend serial | 1242 | 12 |
| Serial com TTL de avaliacao | 1259 | 4 |
| Serial com ambiente completo | 1363 | 0 |

A instrumentacao temporaria do NestJS identificou
encerramento explicito do processo durante a
inicializacao de providers.

A primeira excecao identificada envolvia a configuracao
obrigatoria EVALUATION_IDEMPOTENCY_TTL_SECONDS.

A configuracao completa do ambiente resolveu todas
as falhas sem alteracoes adicionais no codigo,
nos testes ou nas dependencias.

## 4. Ambiente unitario de referencia

- NODE_ENV=test
- DOTENV_CONFIG_PATH=NUL
- EVENT_CLOSURE_JOB_TEST_ENABLED=false
- ADMIN_IDEMPOTENCY_TTL_SECONDS=60
- STAFF_IDEMPOTENCY_TTL_SECONDS=60
- PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS=60
- EVALUATION_IDEMPOTENCY_TTL_SECONDS=60

DATABASE_URL e DATABASE_DIRECT_URL utilizaram destino
local ficticio na porta 59999, sem uso intencional
de banco real.

Os TTLs acima sao valores de teste, nao configuracoes
homologadas para producao.

Resultado final:

- Testes: 1363.
- Aprovados: 1363.
- Falhas: 0.
- Cancelados: 0.
- Ignorados: 0.
- TODO: 0.
- Duracao: 125223.8747 ms.
- Exit code: 0.

Permanece uma diferenca de um teste em relacao
a campanha anterior da Luna, sem origem identificada.

## 5. Integracao PostgreSQL

Destino dedicado:

- Host: 127.0.0.1.
- Porta: 55432.
- Banco: arenago_roles_test.
- Role: arenago_roles_test.
- NODE_ENV: test.
- Migrations esperadas: 0001 a 0008.

Preflight somente leitura e guarda original do
projeto aprovados.

### Admin Audience

Arquivo: admin-audience.integration.test.ts.

- Aprovados: 1/1.
- Falhas: 0.
- Ignorados: 0.
- Exit code: 0.
- Duracao: 761.6843 ms.

Ensaio SQL de selecao do primeiro snapshot,
multisselecao de jogos, supressao de amostras
e previa dos comentarios atuais.

Utiliza tabelas temporarias. Nao equivale a uma
homologacao integral das rotas administrativas
com persistencia de producao.

### Participations Creation

Arquivo: participations-creation.integration.test.ts.

- Aprovados: 9/9.
- Falhas: 0.
- Ignorados: 0.
- Exit code: 0.
- Duracao: 3178.7568 ms.

Validados os cenarios de criacao, snapshot,
idempotencia, concorrencia, FIFO, rollback,
reingresso, impedimentos de perfil, encerramento,
corte temporal e leitura protegida do perfil.

### Resultado consolidado

- Integracoes PostgreSQL: 10/10.
- Falhas: 0.
- Cancelados: 0.
- Ignorados: 0.
- Guarda SQL posterior: aprovada.
- Exit code posterior: 0.

Nao foram executadas migrations, seeds ou backfill.
Nao houve acesso ao Neon nesta campanha.

A guarda posterior nao constitui prova individual
da remocao de todas as fixtures.

## 6. Integridade Git

- git diff --check: aprovado.
- git diff --cached --exit-code: aprovado.
- Staging: vazio.
- Inventario anterior a este relatorio:
  16 arquivos modificados e 8 nao rastreados.
- Avisos LF/CRLF: nao impeditivos.

O inventario Git nao comprova isoladamente a
identidade integral dos conteudos dos arquivos.

Patch consolidado anteriormente verificado:

95E17A73998D9A3E48F4DE6C4DAC5460DFFC72445E30FBD8E823F94EBB5FC405

Este relatorio e complementar e posterior ao patch.
Nao integra a evidencia original verificada.

## 7. Relatorios TAP

Relatorios gerados no diretorio temporario local:

- ADMIN_10_1-backend-final.tap
- ADMIN_10_1-audience-integration.tap
- ADMIN_10_1-participations-integration.tap

## 8. Parecer final

Validacao automatizada da ADMIN-10.1: APROVADA.

Pendencias:

- Homologacao visual e funcional no aplicativo.
- Identificacao documental do teste adicional.
- Consolidacao da evidencia de homologacao.
- Fechamento formal.
- Commit mediante autorizacao.

Nenhuma homologacao em producao, teste de carga
ou garantia de anonimato e declarada neste relatorio.

A ADMIN-11 permanece fora do escopo.
