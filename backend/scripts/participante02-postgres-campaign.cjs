/* Preparado, não executado. Requer autorização por campanha; não carrega dotenv. */
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');

async function main() {
  if (process.cwd() !== path.resolve(__dirname, '..') || process.env.NODE_ENV !== 'test'
      || process.env.P02_POSTGRES_CAMPAIGN !== 'authorized-local'
      || !process.argv.includes('--execute-authorized-tests')) throw new Error('P02_CAMPAIGN_NOT_AUTHORIZED');
  const branch = spawnSync('git', ['branch', '--show-current'], { encoding: 'utf8' });
  if (branch.status !== 0 || branch.stdout.trim() !== 'feature/heliom-participante-ux') throw new Error('P02_WRONG_BRANCH');
  const names = ['DATABASE_URL', 'DATABASE_DIRECT_URL', 'EVENTS_TEST_DATABASE_URL'];
  const raw = names.map(name => process.env[name]);
  if (!raw[0] || raw.some(value => value !== raw[0])) throw new Error('P02_DATABASE_URLS_DIFFER');
  const url = new URL(raw[0]);
  if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.port !== '55432'
      || url.pathname !== '/arenago_events_test' || url.search || url.hash) throw new Error('P02_DATABASE_NOT_AUTHORIZED');
  if (process.env.NODE_OPTIONS || ['PGHOST','PGHOSTADDR','PGPORT','PGDATABASE','PGUSER','PGPASSWORD','PGSERVICE','PGSERVICEFILE','PGOPTIONS'].some(k=>process.env[k])) {
    throw new Error('P02_REDIRECTORS_FORBIDDEN');
  }
  // Nenhuma conexão é criada antes das verificações locais e da autorização acima.
  const { Client } = require('pg');
  const client = new Client({ connectionString: raw[0], connectionTimeoutMillis: 5000,
    application_name: 'participante02-readonly-preflight', options: '-c default_transaction_read_only=on -c statement_timeout=5000' });
  await client.connect();
  try {
    const identity = (await client.query(`SELECT current_database() AS db,inet_server_port() AS port,
      host(inet_server_addr()) AS host,current_user AS current_role,session_user AS session_role,
      pg_is_in_recovery() AS recovery,r.rolsuper,r.rolcreatedb,r.rolcreaterole,r.rolreplication,r.rolbypassrls,
      EXISTS(SELECT 1 FROM pg_auth_members m WHERE m.member=r.oid) AS membership
      FROM pg_roles r WHERE r.rolname=current_user`)).rows[0];
    // Porta interna pode diferir em Docker: o responsável precisa confirmar explicitamente esse valor.
    if (identity.db !== 'arenago_events_test' || identity.host !== process.env.P02_EXPECTED_SERVER_ADDRESS
        || String(identity.port) !== process.env.P02_EXPECTED_SERVER_PORT
        || identity.current_role !== decodeURIComponent(url.username) || identity.session_role !== identity.current_role
        || identity.recovery || identity.rolsuper || identity.rolcreatedb || identity.rolcreaterole
        || identity.rolreplication || identity.rolbypassrls || identity.membership) throw new Error('P02_DATABASE_IDENTITY_REFUSED');
    const journal = JSON.parse(fs.readFileSync(path.join(__dirname, '../drizzle/meta/_journal.json'), 'utf8'));
    const expectedTags = ['0001_identity_profile','0002_events_base','0003_credentials_roles','0004_event_operations',
      '0005_idempotency','0006_admin_2fa_login','0007_staff_idempotency_preparation','0008_external_entry_calls',
      '0009_experience_templates','0010_admin_totp_enrollment','0011_push_installations'];
    if (journal.entries.length !== expectedTags.length || journal.entries.some((e,i)=>e.idx!==i || e.tag!==expectedTags[i]
        || !Number.isSafeInteger(e.when) || (i>0 && e.when<=journal.entries[i-1].when))) throw new Error('P02_JOURNAL_INVALID');
    const hashes = journal.entries.map(e => createHash('sha256').update(fs.readFileSync(path.join(__dirname, '../drizzle', e.tag+'.sql'))).digest('hex'));
    const applied = (await client.query('SELECT hash,created_at::text AS at FROM drizzle.__drizzle_migrations ORDER BY created_at,id')).rows;
    if (journal.entries.length !== 11 || journal.entries[10].tag !== '0011_push_installations'
        || applied.length !== hashes.length || applied.some((row, i) => row.hash !== hashes[i]
          || row.at !== String(journal.entries[i].when))) throw new Error('P02_MIGRATIONS_MISSING_OR_DIVERGENT');
    const tables = ['users','sessions','user_roles','profiles','user_totp_credentials','user_backup_codes','events',
      'participations','queue_entries','service_sessions','idempotency_operations','audit_logs','push_installations'];
    async function snapshot() {
      const result = {};
      for (const table of tables) result[table] = (await client.query(`SELECT count(*)::text AS count,
        md5(COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text)::text,'[]')) AS digest FROM "${table}" t`)).rows[0];
      return result;
    }
    // Confirma capacidade de retenção dos Admins históricos, inclusive credenciais, sem imprimir linhas.
    const before = await snapshot();
    console.log(JSON.stringify({ phase: 'P02-SNAPSHOT-BEFORE', tables: before }));
    console.log('P02-PREFLIGHT-PASS; snapshots históricos em memória; nenhuma migration executada.');
    const result = spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs','--tsconfig','tsconfig.test.json',
      '--test','--test-reporter=tap','--test-concurrency=1','--test-name-pattern=^P02-',
      'test/integration/experiences.integration.test.ts','test/integration/push-installations.integration.test.ts'], { stdio: 'inherit', env: { ...process.env,
        NODE_ENV: 'test', DOTENV_CONFIG_PATH: require('node:os').devNull, DOTENV_CONFIG_OVERRIDE: 'false',
        PUSH_PROVIDER: 'none', P02_PREFLIGHT_CONFIRMED: 'P02-PREFLIGHT-PASS' } });
    const after = await snapshot();
    console.log(JSON.stringify({ phase: 'P02-SNAPSHOT-AFTER', tables: after }));
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('P02_POSTFLIGHT_HISTORICAL_SNAPSHOT_CHANGED');
    console.log('P02-POSTFLIGHT-PASS; registros históricos preservados.');
    process.exitCode = result.status ?? 1;
  } finally { await client.end(); }
}
main().catch(() => { console.error('P02_CAMPAIGN_ABORTED: conferir autorização, destino, migrations e snapshots; não repetir sem diagnóstico.'); process.exitCode = 1; });
