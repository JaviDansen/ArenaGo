import { devNull } from "node:os";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { Pool } from "pg";
import { eventClosureConfiguration } from "../../src/events/event-closure.policy";

const databaseName = "arenago_events_test";
const address = "127.0.0.1";
const port = 55432;
const urls = ["DATABASE_URL", "DATABASE_DIRECT_URL", "EVENTS_TEST_DATABASE_URL"] as const;
const fixtureTables = [
  "users", "sessions", "user_roles", "profiles", "user_games", "events", "experiences", "stations",
  "participations", "participation_profile_snapshots", "queue_entries", "service_sessions",
  "external_entry_calls", "evaluations", "audit_logs", "idempotency_operations",
];
const requiredTables = [...fixtureTables, "questionnaire_versions", "games", "staff_idempotency_epochs", "experience_templates"];
const expectedTags = [
  "0001_identity_profile", "0002_events_base", "0003_credentials_roles",
  "0004_event_operations", "0005_idempotency", "0006_admin_2fa_login",
  "0007_staff_idempotency_preparation", "0008_external_entry_calls", "0009_experience_templates",
];

interface PreflightClient {
  query(statement: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
  release(): void;
}

interface PreflightPool {
  connect(): Promise<PreflightClient>;
  end(): Promise<void>;
}

type InspectBaseline = (client: Pick<PreflightClient, "query">) => Promise<void>;

function blocked(reason: string) {
  return new Error(`[SEGURANÇA BLOQUEADA] ${reason}`);
}

function declaredTarget(env: NodeJS.ProcessEnv) {
  if (env.NODE_ENV !== "test") throw blocked("A integração D06/D09 exige NODE_ENV=test.");
  let schedulerEnabled: boolean;
  try {
    schedulerEnabled = eventClosureConfiguration(env).enabled;
  } catch {
    throw blocked("Configuração inválida do scheduler de encerramento.");
  }
  if (schedulerEnabled) throw blocked("O scheduler de encerramento deve estar desativado.");

  const connectionString = env.DATABASE_URL;
  if (!connectionString || connectionString.trim() !== connectionString ||
      urls.some(name => env[name] !== connectionString)) {
    throw blocked("As três URLs de banco devem estar presentes e ser textualmente idênticas.");
  }
  let target: URL;
  let role: string;
  try {
    target = new URL(connectionString);
    role = decodeURIComponent(target.username);
  } catch {
    throw blocked("URI ou role PostgreSQL inválida.");
  }
  if (!["postgres:", "postgresql:"].includes(target.protocol) || target.hostname !== address ||
      target.port !== String(port) || target.pathname !== `/${databaseName}` || !role ||
      !target.password || /[?#\s]/u.test(connectionString)) {
    throw blocked("Use 127.0.0.1:55432/arenago_events_test, com credenciais explícitas e sem parâmetros.");
  }
  return { connectionString, role };
}

async function query(client: PreflightClient, statement: string, phase: string) {
  try {
    return (await client.query(statement)).rows;
  } catch {
    throw blocked(`Falha na consulta de ${phase} do PostgreSQL dedicado.`);
  }
}

export function checkoutMigrations(migrationsFolder = resolve(__dirname, "../../drizzle")) {
  try {
    const journal = JSON.parse(readFileSync(resolve(migrationsFolder, "meta/_journal.json"), "utf8"));
    const checkoutTags = [...expectedTags, "0010_admin_totp_enrollment", "0011_push_installations", "0012_queue_recent_results_index"];
    if (journal.version !== "7" || journal.dialect !== "postgresql" || !Array.isArray(journal.entries) || journal.entries.length !== checkoutTags.length ||
        journal.entries.some((entry: { tag: string; idx: number; when: number }, idx: number) =>
          entry.tag !== checkoutTags[idx] || entry.idx !== idx || !Number.isSafeInteger(entry.when) ||
          (idx > 0 && entry.when <= journal.entries[idx - 1].when))) {
      throw new Error();
    }
    const migrations = readMigrationFiles({ migrationsFolder });
    // Only checkout suffix approval is independent of Git's Windows line endings.
    // Database history below still compares the original, byte-exact migration hashes.
    const suffixHash = (index: number) => createHash("sha256").update(
      readFileSync(resolve(migrationsFolder, `${checkoutTags[index]}.sql`), "utf8").replace(/\r\n/g, "\n"),
    ).digest("hex");
    if (migrations.length !== checkoutTags.length || migrations[9].folderMillis !== 1796385600000 || suffixHash(9) !== "3f542cdd876994d500b8f8d99fdbf1f915286d855ff9311c66e47c12f1b1242f") throw new Error();
    // A campanha mantém o histórico físico exato 0001–0009; não aplica a 0010.
    if (migrations[10].folderMillis !== 1796385600001 || suffixHash(10) !== "a20bb7716ffd27d96cd12078350adc219a0b1b0c5273763490c7da1046397790") throw new Error();
    if (migrations[11].folderMillis !== 1796385600002 || suffixHash(11) !== "ba756acc766973c514e5aea61294f1a22cdd0db8c7c7aaea9ded8ab0a796fd60") throw new Error();
    return migrations.slice(0, expectedTags.length);
  } catch {
    throw blocked("Journal do checkout incompatível com o prefixo 0001–0009 e os sufixos aprovados 0010–0012.");
  }
}

async function verify(client: PreflightClient, role: string, expected: ReturnType<typeof checkoutMigrations>) {
  const [identity] = await query(client, `SELECT current_database() AS database_name,
    current_user AS current_role, session_user AS session_role,
    pg_catalog.host(pg_catalog.inet_server_addr()) AS server_address,
    pg_catalog.inet_server_port() AS server_port,
    r.rolsuper, r.rolcreatedb, r.rolcreaterole, r.rolreplication, r.rolbypassrls,
    EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m WHERE m.member = r.oid) AS role_membership
    FROM pg_catalog.pg_roles r WHERE r.rolname = session_user`, "identidade");
  if (identity?.database_name !== databaseName || identity.server_address !== address || identity.server_port !== port) {
    throw blocked("Banco, endereço ou porta efetiva diverge do destino dedicado.");
  }
  if (identity.current_role !== role || identity.session_role !== role) {
    throw blocked("current_user e session_user devem corresponder à role declarada na URI.");
  }
  if ([identity.rolsuper, identity.rolcreatedb, identity.rolcreaterole, identity.rolreplication,
    identity.rolbypassrls, identity.role_membership].some(value => value !== false)) {
    throw blocked("A role dedicada deve estar sem privilégios administrativos ou vínculo com outras roles.");
  }

  const [schema] = await query(client, `SELECT count(*) = ${requiredTables.length} AS ready
    FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
      AND c.relname IN (${requiredTables.map(table => `'${table}'`).join(", ")})`, "tabelas");
  if (schema?.ready !== true) throw blocked("Tabelas necessárias à integração ausentes.");

  const migrations = await query(client, `SELECT created_at::text AS migration, hash
    FROM drizzle.__drizzle_migrations ORDER BY created_at`, "histórico de migrations");
  if (migrations.length !== expected.length || migrations.some((row, index) =>
    row.migration !== String(expected[index].folderMillis) || row.hash !== expected[index].hash)) {
    throw blocked("Histórico ou hashes de migrations diferentes do checkout.");
  }

  const [initial] = await query(client, `SELECT (${fixtureTables.map(table =>
    `EXISTS (SELECT 1 FROM public.${table})`).join(" OR ")}) AS occupied`, "estado inicial");
  if (initial?.occupied !== false) throw blocked("Há dados operacionais preexistentes nas tabelas de fixtures.");
}

async function preflight(pool: PreflightPool, role: string, expected: ReturnType<typeof checkoutMigrations>, inspect?: InspectBaseline) {
  const errors: unknown[] = [];
  try {
    let client: PreflightClient;
    try {
      client = await pool.connect();
    } catch {
      throw blocked("N?o foi poss?vel conectar para pr?-verificar o PostgreSQL dedicado.");
    }
    try {
      await query(client, "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY", "abertura da transa??o somente leitura");
      try {
        await verify(client, role, expected);
        await inspect?.(client);
      } catch (error) {
        errors.push(error);
      } finally {
        try {
          await query(client, "ROLLBACK", "encerramento da transa??o somente leitura");
        } catch (error) {
          errors.push(error);
        }
      }
    } catch (error) {
      errors.push(error);
    } finally {
      try {
        client.release();
      } catch {
        errors.push(blocked("Falha ao liberar a conex?o de pr?-verifica??o."));
      }
    }
  } catch (error) {
    errors.push(error);
  } finally {
    try {
      await pool.end();
    } catch {
      errors.push(blocked("Falha ao encerrar o pool de pr?-verifica??o."));
    }
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, "[SEGURAN?A BLOQUEADA] Falhas na pr?-verifica??o e na libera??o de recursos.");
}

export function adminEventOperationsTestHooks(
  initialize: (connectionString: string) => Promise<void>,
  cleanup: () => Promise<void>,
  createPreflightPool: (connectionString: string) => PreflightPool = connectionString => new Pool({
    connectionString, ssl: false, max: 1, connectionTimeoutMillis: 2000, statement_timeout: 5000,
  }),
  env: NodeJS.ProcessEnv = process.env,
  inspect?: InspectBaseline,
) {
  let authorized = false;
  return {
    async start() {
      const { connectionString, role } = declaredTarget(env);
      const migrations = checkoutMigrations();
      let pool: PreflightPool;
      try {
        pool = createPreflightPool(connectionString);
      } catch {
        throw blocked("Não foi possível preparar o pool de pré-verificação.");
      }
      await preflight(pool, role, migrations, inspect);
      if (declaredTarget(env).connectionString !== connectionString) {
        throw blocked("O destino declarado mudou durante a pré-verificação.");
      }
      env.DOTENV_CONFIG_PATH = devNull;
      authorized = true;
      await initialize(connectionString);
    },
    async finish() {
      if (authorized) await cleanup();
    },
  };
}
