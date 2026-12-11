# ADMIN-08 — Catálogo de Experiências

## Etapa B — Schema, migration e API administrativa

Base exclusiva `86d58afa7343de9c43187f8bc1f2f2588f6a323f`, árvore `e2f0c8c76ab5536847269bb2477050d69f5d3a90`, branch `feature/admin-analytics`, inicialmente limpa. A validação informada para essa base é histórica: app aprovado, backend 1.422/1.422, typechecks 2/2 e integração direcionada 18/18. A etapa B prepara a persistência e os endpoints. A etapa C fica com a interface do catálogo e a D com a criação operacional a partir de um modelo.

| Decisão | Aplicação |
|---|---|
| D01 | Nome único também entre arquivados, ignorando caixa e espaços nas extremidades, preservando acentos e espaços internos. |
| D02 | Edição bloqueada para arquivados. Detalhe e reativação disponíveis. |
| D03–D04 | A criação personalizada existente continua disponível. A migration deixa todos os vínculos anteriores nulos, sem inferência ou preenchimento retroativo. |
| D05–D07 | Operações de catálogo preservam as experiências já criadas. Descrição opcional até 200 caracteres. Um modelo pode ser referenciado em vários eventos. |
| D08–D09 | Nome obrigatório até 160 caracteres. Chaves válidas: `music`, `gamepad`, `fighting`, `computer`, `vr`, `racing`, `competition`, `target`, `sports`, `strategy`, `arcade`, `other`. |
| D10–D12 | Índice único parcial por modelo/evento. Nome de experiência operacional continua editável conforme as regras existentes. Na etapa D, somente o nome será copiado. |
| D13–D14 | Contagem dos eventos distintos, inclusive encerrados. Vínculo imutável após a inserção, inclusive quando o valor inicial é nulo. |
| D15–D17 | Autoria em `audit_logs`. Estado derivado de `archived_at`, nascimento ativo e transições dedicadas. Totais ativos e arquivados independentes do filtro de estado, cursor e limite, dentro da pesquisa. |

### Persistência

`experience_templates` tem UUID gerado pela aplicação, nome varchar(160), descrição nullable varchar(200), chave de ícone com CHECK, `created_at`, `updated_at` e `archived_at` em timestamptz. O índice único `uq_experience_templates_name_ci` compara a saída de `lower(... COLLATE pg_catalog."und-x-icu")` com collation binária `pg_catalog."C"`. A pesquisa usa a mesma chave, com `strpos` e parâmetro SQL. O índice `ix_experience_templates_created` atende à ordenação por instante de criação e UUID.

O TypeScript aplica trim nas bordas antes de gravar e conta pontos de código, não unidades UTF-16 ou grafemas. O CHECK usa a lista de caracteres do trim ECMAScript, incluindo espaços Unicode. Ambos rejeitam controles ASCII no nome salvo e o backend rejeita surrogate isolado. PostgreSQL UTF-8 com varchar mede caracteres e rejeita NUL. A descrição preserva o texto e aceita string vazia. Não há normalização NFC/NFKC, dobragem completa de caixa que equipare grafias como ß/ss, remoção de acento ou compressão de espaços internos. A migration requer PostgreSQL UTF-8 com a collation determinística `pg_catalog."und-x-icu"` disponível. Confirmar suporte e versão da collation em cada destino antes do DDL e avaliar reindexação se o ICU mudar. A etapa B não prova a disponibilidade do ICU no destino.

`experiences.experience_template_id` é UUID anulável e referencia o modelo com `ON DELETE RESTRICT`. O índice parcial único `uq_experiences_template_event` protege reutilização única no evento e cobre contagem por modelo. O trigger de imutabilidade roda apenas para `UPDATE OF experience_template_id` com diferença efetiva. O trigger de inserção só roda para vínculo não nulo e segura `FOR SHARE` do modelo para rejeitar arquivado ou inexistente. Assim a FK não fica sujeita a uma leitura de estado sem lock. Esses triggers não adquirem locks em estações, filas ou atendimentos. A API não oferece exclusão permanente, e a FK protege todos os modelos vinculados. Remoção direta por proprietário do banco fora da API não constitui uma operação de produto.

A migration `0009_experience_templates` acrescenta a tabela, coluna, FK, índices e os dois triggers. O snapshot v7 `0008_snapshot.json` foi preparado offline a partir do `0007_snapshot.json`, com novo ID e `prevId` igual ao ID anterior. Os SQLs antigos e snapshots anteriores são preservados. Somente a nova entrada é anexada ao journal. Funções e triggers são DDL explícito porque o snapshot Drizzle não os representa. A adição de coluna e FK envolve locks de DDL, e o índice parcial, mesmo inicialmente sem vínculos, deve percorrer a tabela. Planejar janela de implantação conforme o tamanho e a carga de experiences.

### HTTP

Prefixo `/api/v1/admin/experience-templates`. O modelo retorna `id, name, description, iconKey, archivedAt, createdAt, updatedAt, linkedEventCount`. Timestamps são strings UTC com seis casas. GETs usam `Cache-Control: no-store`.

| Método e rota | Entrada | Sucesso |
|---|---|---|
| GET raiz | `status=active\|archived` (padrão active), `search`, `limit` (20, máximo 50), `cursor` | 200 `{items,nextCursor,counts:{active,archived}}` |
| GET /:id | UUID | 200 `{template}` ativo ou arquivado |
| POST raiz | `{name,description?,iconKey}` | 201 `{template}`, sempre ativo |
| PATCH /:id | Subconjunto não vazio de `name,description,iconKey`; descrição nula remove o valor | 200 `{template}` |
| POST /:id/archive, /:id/reactivate | Corpo ausente, vazio ou `{reason}` | 200 `{template}`, inclusive se já estiver no estado pedido |

O cursor usa `createdAt DESC, id DESC`. A transação de leitura é `REPEATABLE READ READ ONLY`. Lista e totais observam o mesmo snapshot. Os totais consideram apenas a pesquisa, e a página seleciona estado e cursor antes de agregar vínculos em lote. A contagem de vínculos usa `COUNT(DISTINCT event_id)` e inclui todos os estados do evento e do modelo.

Erros seguem `application/problem+json`: 400 `VALIDATION_ERROR`; 401 conforme sessão/conta/TOTP; 403 `ADMIN_REQUIRED`; 404 `RESOURCE_NOT_FOUND`; 409 `EXPERIENCE_TEMPLATE_NAME_ALREADY_USED`, `EXPERIENCE_TEMPLATE_ARCHIVED`, `IDEMPOTENCY_KEY_REUSED` e `IDEMPOTENCY_IN_PROGRESS`. As escritas exigem uma chave `Idempotency-Key`. Os DTOs de experiências/estações dos eventos e as rotas Staff e Participante mantêm o contrato existente.

### Transações e auditoria

As leituras conferem conta ativa, papel Admin global vigente e sessão vinculada com 2FA. Escritas seguem conta → concessão global → sessão → intenção → modelo. As operações do catálogo não adquirem locks em recursos do evento. A reserva é por ator, operação e chave. O hash inclui ação, alvo e corpo validado. A transação READ COMMITTED revalida a sessão após esperas e antes de concluir, com as linhas de autorização retidas até o commit. A sessão é verificada também para replay.

O índice único serializa conflitos de nome, e só o SQLSTATE 23505 referente a esse índice é mapeado para o erro de nome ocupado. Locks por modelo serializam edição e transições de estado. Duplicatas de estado e edições idênticas não geram alteração de timestamp ou auditoria. A conclusão idempotente preserva a resposta original, inclusive o contador observado naquela execução. Efeito, auditoria e resposta persistida são atômicos. `audit_logs` usa ator da sessão, ação específica, `event_id=NULL`, UUID do modelo, antes/depois, horário SQL da alteração e motivo quando fornecido. A política de TTL é a existente.

### Validação preparada

- `test/unit/admin-experience-templates.test.ts`: DTO, caracteres e limites, cursor e pesquisa literal, escopos das queries, mapeamento de constraint e HTTP simulado (sem provedor físico de banco).
- `test/integration/admin-experience-templates.integration.test.ts`: API real, paginação e contadores, unicidade, constraints, imutabilidade, bloqueio de modelo arquivado, histórico, autorização, concorrência observada por `pg_blocking_pids`, replay e rollback. Usa a guarda dedicada antes da inicialização da fixture. A limpeza é restrita a UUIDs sintéticos e auditorias dos atores da própria campanha. Uma interrupção abrupta pode exigir inspeção dos resíduos antes de reexecutar.
- A guarda de operações administrativas exige exatamente as nove entradas esperadas, a tabela nova e os hashes/timestamps correspondentes, mantendo destino, identidade, proteção `0008`, scheduler e estado inicial. Os preparadores Staff nominalmente fixados no journal e seus testes foram atualizados para a nona entrada. Guardas que já leem o histórico do checkout dinamicamente passam a exigir a nova entrada conforme sua política original. Suítes que verificam especificamente as proteções da `0008` continuam exigindo tais proteções.
- Regressões futuras: `admin-configuration`, prontidão, `participations-creation`, `staff05-concurrency`, Staff Queries, operações de fila/estações, `admin-bi`, `admin-event-history` e `admin-audience`.

Para a revalidação simulada, em `backend` com Luna Medium e ambiente isolado: `npm.cmd run typecheck:test`, typecheck de produção e `node --import tsx --test test/unit/admin-experience-templates.test.ts test/unit/admin-event-operations-db-guard.test.ts test/unit/staff-homolog-fixture.test.ts test/unit/staff-a4-homolog-fixture.test.ts`. Inspecionar scripts antes de executar. Para a integração dedicada autorizada, usar `node --import tsx --test --test-concurrency=1 test/integration/admin-experience-templates.integration.test.ts`. A guarda exige `NODE_ENV=test`, scheduler desativado e as três URLs iguais com destino `127.0.0.1:55432/arenago_events_test`. Exige as nove migrations aplicadas com hashes e timestamps do checkout, conforme a identidade e permissões da role já exigidas. Inspecionar ICU e aplicar a migration somente em preparação separadamente autorizada. A suíte não executa migrations.

O ensaio incremental deve usar um banco descartável autorizado na revisão 0008, inserir fixtures operacionais sintéticas, registrar IDs, nomes, filas e estações, aplicar somente 0009 por procedimento autorizado e conferir continuidade dos dados, FK/vínculos nulos e journal. Essa inspeção não foi executada. Testes, lint, typechecks e builds também não foram executados nesta etapa.

Conferências estáticas realizadas: parser dos arquivos TS/CJS alterados, UTF-8, preservação das oito entradas anteriores do journal e dos SQLs e snapshots históricos, delta físico restrito ao modelo e ao vínculo, `git diff --check`, inventário do patch e `git apply --reverse --check`. Essas conferências não avaliam tipos nem executam SQL.

### Inventário da etapa

- Schema: `experience-templates.schema.ts`, `arena-structure.schema.ts` e `schema/index.ts`.
- Migration e metadados: `0009_experience_templates.sql`, `meta/0008_snapshot.json` e `meta/_journal.json`.
- API: controller, DTO e service `admin-experience-templates.*.ts`, registro em `admin-events.module.ts` e códigos em `admin-configuration.problem.ts`.
- Testes e guardas: dois arquivos focados em `test/unit` e `test/integration`, guarda `admin-event-operations-db-guard.ts` e seu unitário, preparadores `prepare-staff-homologation.cjs` e `prepare-staff-a4-homologation.cjs` e seus dois unitários.
- Relatório atual e evidência acumulada `qa-evidence/ADMIN_08-changes.diff`, excluída do próprio patch.

## ADMIN-08.B-R1 — Correções da revisão independente

O parecer do Astra registrou três achados P2 e dois P3. As correções abaixo preservam D01–D17, a migration 0009 e seus metadados. A etapa foi implementada com inspeção estática. Typechecks, testes e verificações físicas permanecem pendentes.

| Achado | Correção e cobertura preparada |
|---|---|
| B-R01 · P2 · Bootstrap do baseline | A guarda compartilhada aceita uma inspeção opcional dentro da transação de preflight somente leitura, depois de validar destino, migrations e estado inicial. Somente o catálogo usa a extensão. A consulta usa `lower(btrim(name))` do índice de jogos e a versão `1.0.0` do questionário. Confere as chaves únicas utilizadas pelos dois hooks e recusa triggers/regras de INSERT que possam produzir efeitos mesmo com `ON CONFLICT DO NOTHING`. O bootstrap também executa `SELECT 1` e mantém o scheduler desativado. O preflight registra somente UUIDs e retém os registros canônicos para comparar as linhas completas após a limpeza. Foram preparados cinco casos simulados, incluindo baseline presente, jogo ou versão ausente, índice inválido e efeito extra de INSERT. |
| B-R02 · P2 · Vínculo concorrente com arquivamento | Dois casos PostgreSQL usam clientes independentes e confirmam o PID bloqueador e o PID do cliente à espera com `pg_blocking_pids`. Se a inserção vence, confirma-se o arquivamento posterior com o vínculo intacto. Se o arquivamento vence, verifica-se `23514 / experience_template_must_be_active` e ausência da experiência. A escrita SQL nas fixtures exercita os controles físicos antes da etapa D. |
| B-R03 · P2 · Conflito após expiração | Apenas a violação do índice de nome do catálogo é reavaliada. Depois de encerrada a transação abortada, uma nova leitura em snapshot verifica conta, papel Admin global, sessão vinculada, revogação, expiração e 2FA. O erro de autorização prevalece se o ator perdeu o acesso. Uma sessão válida recebe o 409 previsto. A leitura não gera reserva ou auditoria. Quatro casos PostgreSQL cruzam cadastro e edição com sessão válida ou expirada. O SQL de catálogo fica bloqueado no índice, a expiração é medida pelo relógio PostgreSQL com a espera ainda ativa e o teste confere o resultado, os modelos, a auditoria e a ausência de reserva parcial. |
| B-R04 · P3 · Surrogates na justificativa | O DTO do catálogo rejeita surrogate isolado alto ou baixo, mantém as demais regras de `reason` e aceita caracteres suplementares válidos. Um teste cobre os dois rejeitados, texto comum, caractere suplementar e justificativa ausente. |
| B-R05 · P3 · Falha de rollback da fixture compartilhada | `lockWait` libera a transação bloqueadora antes de aguardar o HTTP. Descarta o cliente se BEGIN ou ROLLBACK falhar, agrega falhas de limpeza à falha inicial e limita a requisição a 25 s. Um teste simulado injeta falha de operação e de rollback. Revalidar os consumidores efetivos do helper: `admin-configuration`, `experience-queue-control`, `participation-lifecycle` e `admin-experience-templates`. |

Os hooks de jogos e questionário ignoram colisões e preservam registros já existentes, inclusive jogo desmarcado pela curadoria ou versão desativada. A guarda exige a presença desses registros conforme as chaves físicas e não exige a reativação ou recategorização deles. O preflight e o pós-teste são snapshots independentes. A janela exclusiva é necessária entre eles. Se houver interrupção abrupta, inspecionar resíduos pelos UUIDs da campanha antes de qualquer reutilização.

### Campanha simulada com Luna Medium

No diretório `backend`, selecionar Luna Medium e isolar o ambiente de teste conforme AGENTS.md. As suítes abaixo usam mocks e não precisam de PostgreSQL.

```powershell
npm.cmd run typecheck:test
node node_modules/typescript/bin/tsc --noEmit --incremental false -p tsconfig.json
node --import tsx --test test/unit/admin-experience-templates.test.ts test/unit/admin-event-operations-db-guard.test.ts test/unit/fixture-lock-transaction.test.ts test/unit/staff-homolog-fixture.test.ts test/unit/staff-a4-homolog-fixture.test.ts
```

### Preflight físico e pós-validação

Obter autorização expressa para a campanha no banco local dedicado e descartável `127.0.0.1:55432/arenago_events_test`. Confirmar instância local e exclusiva, role dedicada autorizada, `NODE_ENV=test`, scheduler desligado, dotenv bloqueado e `DATABASE_URL`, `DATABASE_DIRECT_URL`, `EVENTS_TEST_DATABASE_URL` iguais. Usar entrada protegida da credencial e manter o envio externo de e-mail desabilitado. A sessão de inspeção deve usar o mesmo destino e role da suíte. Se houver divergência, interromper antes do bootstrap.

Executar as consultas abaixo em sessão autorizada, com `ON_ERROR_STOP`. As mesmas consultas servem no pós-teste. Comparar as definições exportadas com o SQL das migrations, além de conferir o inventário de nomes.

```sql
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT current_database(), current_user, session_user, inet_server_addr(), inet_server_port(),
       pg_is_in_recovery(), current_setting('server_encoding'), current_setting('session_replication_role');
SELECT rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls,
       EXISTS (SELECT FROM pg_auth_members m WHERE m.member = r.oid) AS has_memberships
FROM pg_roles r WHERE rolname = session_user;
SELECT collprovider, collisdeterministic, collencoding, collversion,
       pg_collation_actual_version(oid) AS effective_version
FROM pg_collation WHERE collnamespace = 'pg_catalog'::regnamespace AND collname = 'und-x-icu';
SELECT created_at::text, hash FROM drizzle.__drizzle_migrations ORDER BY created_at;
SELECT conrelid::regclass, conname, convalidated, pg_get_constraintdef(oid)
FROM pg_constraint WHERE conname IN ('ck_experience_templates_name', 'ck_experience_templates_icon',
  'fk_experiences_template', 'ck_external_calls_resolution', 'ck_idempotency_staff_preparation_disabled')
ORDER BY conname;
SELECT c.relname, i.indisunique, i.indisvalid, i.indisready, pg_get_indexdef(i.indexrelid)
FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
WHERE i.indrelid IN ('public.experience_templates'::regclass, 'public.experiences'::regclass,
  'public.games'::regclass, 'public.questionnaire_versions'::regclass)
ORDER BY c.relname;
SELECT attname, attnotnull, atthasdef, format_type(atttypid, atttypmod)
FROM pg_attribute WHERE attrelid = 'public.experiences'::regclass AND attname = 'experience_template_id';
SELECT tgrelid::regclass, tgname, tgenabled, p.prosecdef, pg_get_triggerdef(t.oid), pg_get_functiondef(t.tgfoid)
FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
WHERE NOT tgisinternal AND tgname IN ('tr_experience_template_link_immutable', 'tr_experience_template_must_be_active',
  'protect_external_entry_call', 'resolve_external_call_on_participation', 'check_external_call_integrity',
  'check_external_call_participation', 'check_external_call_event', 'prevent_external_calls_truncate',
  'tr_staff_idempotency_preparation_guard')
ORDER BY tgrelid::regclass::text, tgname;
SELECT has_schema_privilege(current_user, 'public', 'USAGE') AS public_usage,
       has_schema_privilege(current_user, 'drizzle', 'USAGE') AS drizzle_usage,
       has_table_privilege(current_user, 'drizzle.__drizzle_migrations', 'SELECT') AS migration_read;
SELECT c.relname, p.privilege, has_table_privilege(current_user, c.oid, p.privilege) AS allowed
FROM pg_class c CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) p(privilege)
WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
ORDER BY c.relname, p.privilege;
SELECT id, name, is_curated FROM public.games ORDER BY id;
SELECT id, version, activated_at FROM public.questionnaire_versions ORDER BY id;
SELECT id, name, description, icon_key, archived_at, created_at, updated_at
FROM public.experience_templates ORDER BY id;
ROLLBACK;
```

Exigir servidor fora de recuperação, UTF-8, replicação da sessão em `origin`, collation ICU (`collprovider = 'i'`) determinística e versão registrada igual à efetiva, ambas presentes. A role da suíte precisa de leitura do histórico e dos recursos usados pelo bootstrap e de DML somente para as fixtures e operações exercitadas. A verificação de privilégios acima separa as operações por tabela. Conferir permissões de INSERT no baseline porque Nest tenta as inserções mesmo quando o conflito evita a gravação. A validação física deve confirmar a coluna nullable sem default, o índice parcial válido, a FK restritiva, os `CHECK`s validados e os dois triggers habilitados no modo normal (`O` ou `A`). Comparar também o conjunto da 0008 (e a proteção de idempotência Staff de 0007) para detectar perda de controles. Na raiz `backend`, obter os hashes e timestamps esperados sem conexão:

```powershell
node -e "const m=require('drizzle-orm/migrator').readMigrationFiles({migrationsFolder:'./drizzle'}); for(const x of m) console.log(x.folderMillis,x.hash)"
```

Registrar snapshots de jogos, questionário, catálogo e demais registros preexistentes permitidos. As tabelas de fixtures da guarda devem estar vazias, inclusive papéis Admin históricos. Confrontar jogos com `CURATED_GAMES` pela chave SQL do bootstrap e conferir a versão padrão. Após autorização e preflight aprovados, executar somente a suíte `node --import tsx --test --test-concurrency=1 test/integration/admin-experience-templates.integration.test.ts`. A suíte prepara 14 casos, incluindo seis novos desta rodada. O pós-teste repete a guarda e compara as linhas canônicas. No pós-voo independente, comparar também os snapshots externos, verificar ausência de sessões/transações de teste e inspecionar resíduos. Preservar os snapshots para diagnóstico se a execução ou a limpeza falhar.

### Ensaio incremental 0008 → 0009

Em banco descartável separado e expressamente autorizado, confirmar identidade, permissões do migrador, a collation efetiva e apenas as oito entradas precedentes no histórico. Registrar os hashes e as definições da 0008. Preparar fixtures sintéticas sob autorização separada com eventos, experiências, estações, filas e histórico operacional. Registrar IDs e dados completos, incluindo nomes e contadores. Em janela exclusiva, com a API parada, usar o procedimento de migration do projeto nesse destino para aplicar somente a pendente `0009_experience_templates`. O ALTER pode exigir lock exclusivo e o índice precisa varrer `experiences`.

Repetir a inspeção estrutural e de conteúdo após a aplicação. Exigir nove entradas, os oito hashes anteriores preservados, o novo hash esperado, controles 0008 intactos, catálogo inicialmente vazio e `experience_template_id IS NULL` em todos os registros anteriores. Comparar snapshots por UUID, desconsiderando apenas a coluna nova, e comprovar que filas, estações, histórico e baseline permaneceram iguais. Encerrar o ensaio conforme a autorização para o banco descartável. A campanha de integração com guarda de tabelas vazias deve ocorrer em destino separado ou somente após a preparação autorizada de um estado inicial compatível.

### Delta R1

- Alterados o DTO e o serviço do catálogo, a guarda compartilhada, a fixture de encerramento, a integração do catálogo, os unitários do catálogo e da guarda, este relatório e a evidência acumulada.
- Criados `admin-experience-templates-baseline.ts`, `fixture-lock-transaction.ts` e `fixture-lock-transaction.test.ts`.
- A evidência acumulada cobre 24 arquivos desde `86d58afa7343de9c43187f8bc1f2f2588f6a323f`, com o próprio diff excluído. A lista completa pode ser conferida com `git apply --numstat qa-evidence/ADMIN_08-changes.diff`.

## ADMIN-08.B-R2 — Correções da validação simulada

A primeira campanha após R1 registrou typecheck de produção aprovado (exit 0), typecheck dos testes reprovado (exit 2, dois TS2345) e 58 testes simulados, com 53 aprovados, cinco falhos e zero ignorados ou cancelados (exit 1). Esses resultados pertencem à versão R1. Os logs dos typechecks estão na pasta local de evidências `ADMIN_08_B_d76330add0d04f59ab712447d3dfae35`, sob o diretório temporário do responsável. A saída da V03 foi exibida no console. A contagem foi registrada no parecer da campanha. A campanha PostgreSQL permanece pendente.

| Achado | Causa confirmada por inspeção e correção |
|---|---|
| B-R06 · TS2345 da integração | Os helpers HTTP recebiam o tipo completo da fixture Admin, incluindo `roleId`. A chamada com `c.staff`, na linha apontada pela campanha, usa uma conta sem esse campo para testar a recusa de autorização. Todos os seis helpers agora recebem `Pick<Actor, "token">`, correspondente ao dado consumido na requisição. As fixtures continuam com seus tipos completos nos cenários que usam usuário, sessão e concessão. Os quatro cenários concorrentes de conflito foram preservados. |
| B-R07 · TS2345 no schema | A exportação genérica do arquivo novo acrescentava array, função e string ao conjunto de tabelas. O erro foi introduzido na etapa B. A classificação inicial da campanha como possivelmente preexistente foi esclarecida pela inspeção dos consumidores e da base. O índice do schema agora exporta somente `experienceTemplates` desse arquivo. DTO e serviço já importam constantes e helpers diretamente. O teste mantém `Object.values(schema)` sem filtros e exige exatamente 27 tabelas, 27 nomes distintos e o conjunto explícito anterior acrescido de `experience_templates`. A pesquisa no código não identificou outra expectativa automatizada de 26 tabelas diretamente afetada. |
| B-R08 · Cinco falhas de baseline | O mock exigia espaço literal em `/^SELECT /`. O helper emite `SELECT` seguido de quebra de linha, fazendo a assertion lançar antes da seleção da resposta simulada. O helper sanitizava essa exceção como falha de leitura, explicando também as quatro divergências de diagnóstico. O mock agora aceita whitespace SQL com `/^SELECT\\s+/`. Mantém o reconhecimento da consulta de baseline, comparação SQL por `lower(btrim(name))`, parâmetros `CURATED_GAMES` e `DEFAULT_QUESTIONNAIRE_VERSION`, os cinco cenários e a ordem transacional e de liberação. O SQL do baseline foi preservado. |

O delta R2 compreende `src/database/schema/index.ts`, `test/unit/schema.test.ts`, `test/unit/admin-event-operations-db-guard.test.ts`, `test/integration/admin-experience-templates.integration.test.ts`, este relatório e o patch acumulado. A migration 0009, os snapshots, o journal e todos os demais arquivos da evidência R1 permanecem idênticos em bytes.

As inspeções desta rodada usam o parser TypeScript dos quatro arquivos TS alterados, validação UTF-8, conferência dos blobs do patch contra a base e a working tree, aplicação e reversão em modo de conferência e `git diff --check`. Nenhum teste, typecheck, lint, build ou SQL foi executado na R2. O patch passa a conter 25 arquivos, com a inclusão do teste de schema. O próprio arquivo de evidência fica excluído de seu conteúdo.

Para Luna Medium, repetir os dois typechecks e as cinco suítes simuladas da campanha anterior, acrescentando `test/unit/schema.test.ts` à seleção. Usar o mesmo isolamento de ambiente previsto no AGENTS.md e registrar os resultados completos fora da working tree. Essas execuções confirmarão a compatibilidade de tipos e o comportamento dos mocks corrigidos. Os resultados anteriores não antecipam a aprovação da versão R2. As validações físicas da migration, concorrência e preservação do baseline continuam sujeitas à campanha PostgreSQL separadamente autorizada.


## ADMIN-08.B-R3 — Correções pontuais após PG04

Resultados físicos informados pelo responsável, anteriores à R3: PG04.A (preflight), PG04.B (migration 0009) e PG04.C (estrutura física) aprovadas; PG04.D com 12/14 testes aprovados; PG04.E com 7/7 verificações aprovadas, sem resíduos, no PostgreSQL 18.6. A PG04 não está aprovada integralmente.

- B-R09: somente a expectativa do DELETE de modelo vinculado passa de 23503 para 23001 (restrict_violation), mantendo a constraint fk_experiences_template. O vínculo com modelo inexistente continua exigindo 23503. FK, migration e implementação foram preservadas.
- B-R10: os nomes auxiliares de reserva e modelo intacto incluem action e o estado de expiração. O marker global e a limpeza ao fim da suíte causavam colisão entre casos consecutivos. A colisão intencional entre a transação bloqueadora e a requisição do mesmo caso permanece.

Os 14 casos e suas assertions foram preservados: locks PostgreSQL reais, expiração pelo relógio do banco, reautorização, HTTP 401/409, modelo original, ausência de auditoria indevida e de reserva idempotente residual e limpeza original.

Inspeções R3: parser TypeScript sem typecheck, UTF-8, whitespace, blobs, correspondência com a working tree, aplicação isolada e reversão do patch. Nenhum teste ou acesso a banco foi executado. A migration conserva SHA-256 DA259A3B79C6B939CE9F7C92FF637A2DB8B19B66A14485423CFDF5462682F4BE.

Somente a suíte de integração do catálogo, este relatório e o patch cumulativo foram alterados. O patch mantém 25 arquivos e exclui a si próprio. Os demais 23 arquivos pendentes e o histórico anterior deste relatório foram preservados. A execução física R3 permanece pendente; não repetir automaticamente a migration já aplicada na PG04.

## ADMIN-08.C — Catálogo de experiências no Admin

A aprovação informada das etapas A e B cobre 2/2 typechecks, 51/51 testes simulados, 390/390 casos PostgreSQL e 11/11 conferências finais. A migration 0009 foi aplicada no banco de integração e a campanha terminou sem resíduos. A contagem esperada inicialmente para participation-lifecycle era 91. O responsável conferiu o código e o TAP e aprovou manualmente os 89 casos efetivos. O total consolidado corresponde a 14 + 188 + 99 + 89. As evidências originais foram preservadas. Esses resultados antecedem a etapa C.

O atalho de catálogo na Home Admin e em Gerenciar Eventos aponta para a mesma tela da pilha administrativa. A interface lista os modelos ativos e arquivados com busca, atualização, paginação e contadores recebidos da API. Cada modelo abre um detalhe autenticado com nome, ícone, descrição, situação, vínculos e datas. O formulário de cadastro usa os 12 ícones aprovados e não oferece seletor de situação. O formulário de edição fica disponível para modelos ativos. Arquivamento e reativação passam por confirmações distintas. O diálogo de arquivamento informa a preservação dos vínculos históricos e das experiências existentes.

O serviço usa o cliente HTTP autenticado, as opções de mutação administrativa e os seis endpoints da etapa B. O nome segue o limite de 160 pontos de código e a descrição opcional tem limite de 200. A pesquisa preserva espaços internos e os totais usam a busca atual, independentemente da situação e do cursor. Ao remover a descrição em uma edição, o serviço envia null. Em caso de resultado incerto a mesma intenção conserva o corpo e a chave, sem reenvio automático. Uma saída explícita encerra a tentativa local e orienta a conferência do catálogo, pois a alteração pode ter sido concluída. A intenção é mantida em memória durante o uso da tela. A tela invalida respostas antigas por consulta, modelo, sessão e desmontagem e oculta os dados ao receber recusa de acesso.

A tela reutiliza AdminLiveScreen, AdminButton, AdminNotice, AdminConfirmDialog, AdminIcon e os tokens do Admin. Os ícones do catálogo usam glifos nativos com rótulos em português. A aparência dos glifos pode variar entre dispositivos. O mockup mencionado não acompanhava o anexo recebido. A composição segue os padrões do Admin e a conferência visual permanece pendente.

Arquivos novos: AdminExperienceCatalogScreen.js, adminExperienceCatalogService.js e adminExperienceCatalog.test.cjs. Foram alterados AdminDemoNavigator.js, AdminHomeScreen.js, AdminRealEventsScreen.js e AdminLiveUI.js para os atalhos e a rota, além de adminNavigation.test.cjs e adminRealEvents.test.cjs para a regressão da navegação. A evidência acumula as etapas B e C com a mesma base. Backend, contratos, migration 0009 e decisões D01–D17 permanecem preservados. A integração com experiências do evento permanece no escopo da ADMIN-08.D.

Os testes preparados cobrem serialização, validação, cursores, contadores, cadastro, edição, transições, reenvio idempotente, submissões duplicadas, respostas obsoletas, sessão, desmontagem e recuperação de erros. A validação fica com Luna Medium. Em app, a campanha direcionada é node --test --test-reporter=spec tests/adminExperienceCatalog.test.cjs tests/adminNavigation.test.cjs tests/adminRealEvents.test.cjs tests/roleRoutingIntegration.test.cjs. Em seguida, executar npm.cmd test. A conferência desta implementação é somente estática, por parser, UTF-8, whitespace e aplicação e reversão do patch. Nenhuma suíte ou typecheck foi executado.


## ADMIN-08.D — Modelos operacionais por evento

A validação automatizada da etapa C aprovou 1.394/1.394 casos frontend, incluindo 140/140 na seleção direcionada e 10 do catálogo, e os dois typechecks. A reexecução para gravar TAP repetiu os mesmos 1.394 casos. Esses resultados correspondem ao patch D94C279E64F131B8D96B4EB95C5A632885D027E2D1EB9F6D81CD3B7B93B589A5 e antecedem a D. A homologação visual da etapa C no Expo e a comparação com o mockup ainda estão pendentes.

### API e consistência

`POST /api/v1/admin/events/:eventId/experiences` aceita a união estrita `{name, reason?}` ou `{templateId, reason?}`. O UUID do modelo é canônico. O servidor retorna 201 com `{experience}` e acrescenta `templateId` quando vinculado. A consulta administrativa da estrutura e a resposta da edição do nome local usam a mesma projeção. A resposta personalizada conserva suas chaves históricas, com vínculo nulo no banco e campo ausente no JSON. O PATCH continua aceitando apenas o nome local e o motivo opcional. Os contratos Staff e Participante foram preservados.

| Situação | Resposta |
|---|---|
| Corpo misto, incompleto, UUID inválido ou campo extra | 400 `VALIDATION_ERROR` |
| Modelo inexistente | 404 `EXPERIENCE_TEMPLATE_NOT_FOUND` |
| Modelo arquivado | 409 `EXPERIENCE_TEMPLATE_ARCHIVED` |
| Modelo já usado no mesmo evento | 409 `EXPERIENCE_TEMPLATE_ALREADY_LINKED` |

A transação READ COMMITTED segue evento `FOR UPDATE`, conta/concessão/sessão, reserva idempotente e modelo `FOR SHARE`. A sessão é reavaliada após a reserva e após a espera pelo modelo. Sob esses locks, a decisão de escrita usa o relógio PostgreSQL e verifica o corte operacional e qualquer histórico de participação. O índice parcial da 0009 arbitra a duplicidade de modelo por evento. A FK e os triggers da 0009 continuam protegendo a existência, o estado ativo e a imutabilidade do vínculo. As operações do catálogo sobre o modelo não adquirem locks em eventos.

A experiência recebe UUID próprio, a cópia apenas do nome, defaults operacionais e a referência do modelo. A autoria, o nome copiado e o identificador do modelo são registrados na auditoria administrativa no evento. Escrita, auditoria e conclusão idempotente fazem parte da mesma transação. O fingerprint personalizado mantém operação, versão e campos originais. Na variante vinculada, o UUID do modelo participa do fingerprint. O replay valida a autorização atual e a identidade da resposta persistida antes de qualquer leitura ou lock do modelo. Renomear, arquivar ou reativar um modelo não altera as experiências já criadas.

### Interface

O seletor compartilhado consulta apenas ativos pelo serviço da etapa C. Mostra nome, ícone e descrição, aceita busca literal e paginação e desabilita modelos já usados no evento com base no UUID presente na estrutura oficial. O backend decide conflitos concorrentes; o fluxo mostra o motivo e atualiza estrutura e prontidão. O assistente oferece a seleção após obter e validar o UUID persistido. Voltar da seleção conserva os outros rascunhos da etapa. Gestão e assistente compartilham a intenção de criação da estrutura. Reenvios explícitos reutilizam corpo e chave. A conciliação usa o UUID da experiência retornada e o UUID do modelo, mesmo se o nome local mudar. C-R01 retira “Em breve” do atalho habilitado em Gerenciar eventos.

### Regressões preparadas

- Backend simulado: 10 casos adicionais em `admin-configuration.test.ts`, incluindo sete recusas parametrizadas.
- PostgreSQL: 12 casos adicionais em `admin-experience-templates.integration.test.ts`, sendo oito diretos e quatro ordens parametrizadas de edição/arquivamento. Com os 14 anteriores, a suíte registra 26 casos. As fixtures reaproveitam a guarda de identidade, migrations e baseline, e a limpeza cruza UUIDs dos eventos e dos modelos próprios.
- Frontend: sete casos adicionais, distribuídos entre seletor (2), fluxo de estrutura (2), fluxo do assistente (1), navegação real simulada (1) e atalho de catálogo (1). A criação personalizada segue coberta pelos testes anteriores.

Validação pendente com Luna Medium. Em `app`, executar a seleção a seguir e depois `npm.cmd test`:

```powershell
node --test tests/adminEventTemplatePicker.test.cjs tests/adminEventStructure.test.cjs tests/adminEventSetup.test.cjs tests/adminRealEvents.test.cjs tests/adminNavigation.test.cjs tests/adminExperienceCatalog.test.cjs tests/roleRoutingIntegration.test.cjs
```

Em `backend`, no ambiente simulado:

```powershell
npm.cmd run typecheck:test
node node_modules/typescript/bin/tsc --noEmit --incremental false -p tsconfig.json
node --import tsx --test test/unit/admin-configuration.test.ts test/unit/admin-configuration-http.test.ts test/unit/admin-experience-templates.test.ts
```

Após autorização específica para a instância local dedicada já migrada, aplicar o preflight e pós-voo descritos na etapa B e executar `node --import tsx --test --test-concurrency=1 test/integration/admin-experience-templates.integration.test.ts`. Conferir 26 resultados; a regressão de configuração PostgreSQL pode ser validada na mesma janela autorizada, separadamente. Nenhuma suíte, typecheck, conexão PostgreSQL ou migration foi executada nesta implementação.

A evidência acumulada usa a mesma base das etapas anteriores e não contém a si própria. A conferência estática cobre UTF-8, parser TypeScript/Babel dos arquivos da D, whitespace, blobs, aplicação isolada e reversão. A migration 0009 conserva SHA-256 DA259A3B79C6B939CE9F7C92FF637A2DB8B19B66A14485423CFDF5462682F4BE.

## ADMIN-08.D-R1 — Correções da revisão independente

A ADMIN-08.E emitiu parecer **APROVADO COM RESSALVAS**, com dois P2 e dois P3. A campanha da etapa F ficou pendente por falha de inicialização do terminal (`setup refresh had errors`). Os resultados anteriores no relatório correspondem às revisões indicadas em cada etapa.

- **D-R01.** `admin-configuration.service.ts` revalida a sessão imediatamente após a mutação vinculada, antes de interpretar as decisões do SQL. Um conflito de vínculo com sessão vigente permanece 409. Uma sessão expirada durante a espera produz 401 e reverte a reserva. A ordem dos locks e o caminho legado de criação personalizada e replay permanecem os mesmos. A integração prepara um DELETE não confirmado, observa o PID bloqueado na instrução INSERT com `pg_blocking_pids` e restaura o vínculo da fixture com `ROLLBACK TO SAVEPOINT`. Os dois casos comparam o estado do evento, a auditoria e as reservas das chaves original e concorrente. A regressão simulada exige que a consulta de sessão venha imediatamente depois do INSERT.
- **C-R02.** `AdminExperienceCatalogScreen.js` e `adminExperienceCatalogService.js` comparam a edição com o modelo aberto. O PATCH envia só os campos alterados, preserva `null` para remoção explícita e informa quando não há mudanças. A confirmação compara os campos enviados e apresenta o modelo oficial, inclusive alterações concorrentes em campos omitidos. Os testes em `adminExperienceCatalog.test.cjs` exercitam dois Admins, retry explícito com a mesma chave e corpo parcial, remoção de descrição, descrição ausente e formulário sem alterações.
- **D-R02.** `admin-configuration.dto.ts` e `admin-experience-templates.dto.ts` compartilham a validação Unicode da justificativa. A nova modalidade rejeita surrogates isolados. `admin-configuration.test.ts` verifica unidades altas e baixas isoladas, caracteres suplementares, justificativa ausente e preservação do DTO personalizado.
- **D-R03.** `admin-experience-templates.integration.test.ts` usa a fixture de evento com UUID fixo de `event-closure-fixture.ts`, resposta de criação fixa e SHA-256 `ca9298e8743e96b018d765a2574b8707451c9d5542ac9c6ae70022142d3c401e`. O vetor foi obtido offline com as funções de DTO, normalização e fingerprint do commit base `86d58afa7343de9c43187f8bc1f2f2588f6a323f`. O teste compara todas as intenções `admin_create_experience` do ator antes e depois, além do estado do evento, das experiências e das auditorias.

Contagem estática preparada: 12 casos em `adminExperienceCatalog.test.cjs` (dois novos), 117 em `admin-configuration.test.ts` (dois novos) e 28 em `admin-experience-templates.integration.test.ts` (dois novos e o replay legado fortalecido). A validação simulada com Luna Medium usa os comandos da etapa D. A integração PostgreSQL usa a mesma guarda e o mesmo comando documentados na D, em campanha dedicada autorizada, com expectativa atualizada para 28 casos. Testes, typechecks, integração PostgreSQL e homologacão visual desta revisão estão pendentes.

Conferências da entrega: UTF-8, parser TypeScript e Babel, whitespace, correspondência dos blobs, aplicação isolada e reversão do patch de 53 arquivos. A migration 0009 conserva SHA-256 `DA259A3B79C6B939CE9F7C92FF637A2DB8B19B66A14485423CFDF5462682F4BE`. Branch `feature/admin-analytics`, base `86d58afa7343de9c43187f8bc1f2f2588f6a323f` e índice vazio.

## ADMIN-08.D-R2 — Correções pontuais da campanha F

A campanha F, na D-R1, aprovou 1.448/1.448 casos simulados do backend e o typecheck de produção. O frontend aprovou 1.402/1.403 casos. O typecheck dos testes registrou um TS2345. A revisão confirmou as quatro correções D-R1 e a integridade Git.

- **D-R04.** `linkContext` deriva o tipo do primeiro argumento de `rig.context`. O UUID determinístico do replay histórico e a geração padrão quando o argumento é omitido permanecem intactos. A suíte continua com 28 casos PostgreSQL e as mesmas assertions.
- **D-R05.** O teste de navegação da estrutura usa `hasButton` para verificar a ausência de “Catálogo · Em breve”. A assertion seguinte continua exigindo “Selecionar do catálogo”. O restante do cenário foi preservado. A contagem esperada permanece em 1.403 casos de frontend, incluindo os 12 do catálogo, e 117 casos simulados de configuração administrativa.

Conferências estáticas da D-R2: UTF-8, sintaxe dos dois testes, comparação SHA-256 com o inventário da campanha F, whitespace, correspondência dos 53 blobs, aplicação isolada e reversão do patch. Os 50 arquivos fora do delta e a migration 0009 preservam os hashes da D-R1. O índice continua vazio.

A revalidação da D-R2 permanece pendente. Com Luna Medium, executar `npm.cmd run typecheck:test` em `backend` e `npm.cmd test` em `app`. A integração PostgreSQL depende de autorização específica.

## ADMIN-08.H — Encerramento após validação e homologação

O responsável aprovou formalmente a ADMIN-08 após as correções D-R1 e D-R2, a campanha automatizada final, a integração PostgreSQL e a homologação no Expo Go. As menções a pendências nas seções anteriores descrevem o estado de cada campanha na época; não são pendências da entrega final.

| Evidência final | Resultado | Procedência |
|---|---:|---|
| Frontend completo | 1.403/1.403 | Campanha automatizada final informada pelo responsável |
| Backend simulado completo | 1.448/1.448 | Campanha automatizada final informada pelo responsável |
| PostgreSQL: Experience Templates | 28/28 | Campanha física final informada pelo responsável |
| PostgreSQL: Admin Configuration | 188/188 | Mesma campanha física |
| PostgreSQL: Experience Queue Control | 99/99 | Mesma campanha física |
| PostgreSQL: Participation Lifecycle | 89/89 | Mesma campanha física |
| Typechecks | 2/2 | Campanha final informada pelo responsável |
| Inspeção física posterior | 11/11 | Campanha PostgreSQL final |

O total automatizado, sem contar novamente seleções direcionadas já incluídas nas suítes completas, é **3.255/3.255**: 1.403 frontend, 1.448 backend simulado e 404 PostgreSQL. As campanhas finais registraram zero falhas, skips, TODOs e cancelamentos. A campanha física final informou `passed=true`, `campaignStatus=COMPLETED` e zero resíduos no banco de integração. Sua evidência permanece fora do repositório em `%LOCALAPPDATA%\ArenaGO\qa-evidence\ADMIN_08_F_PG\20261203-121200-8d2c303c`. Estes resultados foram executados pelo responsável; esta consolidação documental não os reexecutou.

A D-R1 resolveu a revalidação de sessão após INSERT vinculado, o PATCH apenas dos campos alterados, a rejeição de surrogates isolados e a comparação do digest histórico independente. A D-R2 corrigiu o tipo de `linkContext` na fixture PostgreSQL e a assertion de ausência do botão antigo no frontend. A primeira execução física PG04 teve 12/14 no catálogo, por expectativa de SQLSTATE 23503 em um DELETE RESTRICT que retornou 23001 e por colisão de nomes entre fixtures. A B-R3 corrigiu somente essas expectativas/fixtures; a revalidação posterior e a campanha final aprovaram os 28 casos atuais. O primeiro runner físico também exigiu correção operacional antes da campanha; seu resultado inicial não foi contado como aprovação. Os registros anteriores preservam causas, deltas e limites.

### Homologação funcional e visual no Expo Go

O responsável aprovou **15/15 cenários manuais**, distintos dos 3.255 testes automatizados:

- G01, interface, 3/3: acesso pela Home Admin, acesso por Gerenciar Eventos, layout e ícones.
- G02, catálogo, 5/5: cadastro, pesquisa/contadores, edição, arquivamento e reativação.
- G03, integração com eventos, 4/4: seleção durante a criação, experiência personalizada, impedimento de duplicação no mesmo evento e reutilização em outro evento.
- G04, preservação histórica, 3/3: renomeação sem alterar a experiência vinculada, arquivamento sem comprometer eventos anteriores e contagem de eventos vinculados.

A aprovação manual limita-se a esses cenários. O ambiente local dedicado de homologação foi criado com PostgreSQL em `127.0.0.1:55432`, banco e role `arenago_admin_homolog`, nove migrations, baseline canônico e Admin sintético com TOTP real. O launcher privado R3 funcional permanece em `%LOCALAPPDATA%\ArenaGO\homolog-admin`, com os modos Setup, Status, Credentials, Totp, StartBackend e StartExpo. Ele é reutilizável para futuras homologações administrativas. Scripts privados, senhas, chaves e arquivos DPAPI não integram esta evidência nem o repositório.

**Estado final:** ADMIN-08 concluída e aprovada no escopo acima. A migration 0009 conserva SHA-256 `DA259A3B79C6B939CE9F7C92FF637A2DB8B19B66A14485423CFDF5462682F4BE`. A homologação local não demonstra implantação em produção nem amplia os cenários manuais aprovados. O responsável realizará o versionamento posteriormente.
