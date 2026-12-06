/* Preparação apenas: nenhuma conexão antes da autorização e das guardas locais. */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const { spawnSync, spawn } = require('node:child_process');
const backend = path.resolve(__dirname, '..');
const root = path.dirname(backend);
const approvedPatch = 'DEDD263C238DAADC5714A6D0067458545AD21E0F093D7B2393C9A838F8A47F29';
const digest = value => createHash('sha256').update(value).digest('hex');
const quote = name => '"' + name.replaceAll('"', '""') + '"';
const option = name => process.argv.find(a => a.startsWith(name + '='))?.slice(name.length + 1);

async function main() {
  const lane = option('--lane'), phase = option('--phase');
  if (process.cwd() !== backend || !['auth', 'history'].includes(lane)
    || !['preflight', 'execute', 'postflight'].includes(phase) || process.env.NODE_ENV !== 'test'
    || process.env.P03_POSTGRES_CAMPAIGN !== 'authorized-local') throw new Error('P03_AUTHORIZATION_REQUIRED');
  const expectedDb = lane === 'auth' ? 'arenago_bootstrap_test' : 'arenago_events_test';
  const names = ['DATABASE_URL', 'DATABASE_DIRECT_URL', 'EVENTS_TEST_DATABASE_URL'];
  const raw = names.map(k => process.env[k]);
  if (!raw[0] || raw.some(v => v !== raw[0])) throw new Error('P03_DATABASE_URLS_DIFFER');
  const url = new URL(raw[0]);
  if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.port !== '55432'
    || url.pathname !== '/' + expectedDb || !url.username || !url.password || url.search || url.hash) throw new Error('P03_DESTINATION_REFUSED');
  if (process.env.NODE_OPTIONS || Object.keys(process.env).some(k => /^PG/i.test(k))) throw new Error('P03_REDIRECTORS_REFUSED');
  const evidence = path.resolve(process.env.P03_EVIDENCE_DIR || '');
  const relative = path.relative(root, evidence);
  if (!process.env.P03_EVIDENCE_DIR || (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))) throw new Error('P03_EVIDENCE_MUST_BE_OUTSIDE_REPOSITORY');
  if (!process.env.P03_EXPECTED_BRANCH || !process.env.P03_EXPECTED_HEAD
    || !process.env.P03_EXPECTED_SERVER_ADDRESS || !process.env.P03_EXPECTED_SERVER_PORT
    || !process.env.P03_EXPECTED_ROLE) throw new Error('P03_IDENTITY_CONFIRMATIONS_REQUIRED');
  function git(args) {
    const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } });
    if (r.status !== 0) throw new Error('P03_GIT_READ_FAILED'); return r.stdout;
  }
  if (git(['branch', '--show-current']).trim() !== process.env.P03_EXPECTED_BRANCH
    || git(['rev-parse', 'HEAD']).trim() !== process.env.P03_EXPECTED_HEAD) throw new Error('P03_WORKSPACE_IDENTITY_REFUSED');
  const patch = path.join(root, 'qa-evidence/PARTICIPANTE_03-changes.diff');
  if (digest(fs.readFileSync(patch)).toUpperCase() !== approvedPatch) throw new Error('P03_APPROVED_PATCH_CHANGED');
  const sourceState = () => digest(JSON.stringify(git(['ls-files', '-c', '-o', '--exclude-standard', '-z']).split('\0').filter(Boolean)
    .sort().map(file => [file, digest(fs.readFileSync(path.join(root, file)))])) + git(['status', '--porcelain=v1', '-uall']));
  const sourceBefore = sourceState();
  fs.mkdirSync(evidence, { recursive: true });
  const { Client } = require('pg'); // nenhuma tentativa de conexão acima
  const client = new Client({ connectionString: raw[0], connectionTimeoutMillis: 5000,
    application_name: 'p03-' + lane + '-readonly-preflight',
    options: '-c default_transaction_read_only=on -c statement_timeout=10000 -c lock_timeout=5000' });
  await client.connect();
  let exitCode = 1;
  try {
    const identity = (await client.query(`SELECT current_database() AS db,host(inet_server_addr()) AS host,
      inet_server_port() AS port,current_user AS role,session_user AS session_role,pg_is_in_recovery() AS recovery,
      r.rolsuper,r.rolcreatedb,r.rolcreaterole,r.rolreplication,r.rolbypassrls,
      EXISTS(SELECT 1 FROM pg_auth_members m WHERE m.member=r.oid) AS membership
      FROM pg_roles r WHERE r.rolname=current_user`)).rows[0];
    if (identity.db !== expectedDb || identity.host !== process.env.P03_EXPECTED_SERVER_ADDRESS
      || String(identity.port) !== process.env.P03_EXPECTED_SERVER_PORT
      || identity.role !== process.env.P03_EXPECTED_ROLE || identity.role !== decodeURIComponent(url.username)
      || identity.session_role !== identity.role || identity.recovery || identity.rolsuper || identity.rolcreatedb
      || identity.rolcreaterole || identity.rolreplication || identity.rolbypassrls || identity.membership) throw new Error('P03_SERVER_IDENTITY_REFUSED');
    if (!(await client.query("SELECT pg_try_advisory_lock(703,3) AS locked")).rows[0].locked) throw new Error('P03_CAMPAIGN_ALREADY_RUNNING');
    const journal = JSON.parse(fs.readFileSync(path.join(backend, 'drizzle/meta/_journal.json'), 'utf8'));
    const expected = journal.entries.map((e, i) => {
      if (e.idx !== i || !Number.isSafeInteger(e.when) || !/^\d{4}_[a-z0-9_]+$/.test(e.tag)) throw new Error('P03_JOURNAL_INVALID');
      return { hash: digest(fs.readFileSync(path.join(backend, 'drizzle', e.tag + '.sql'))), at: String(e.when) };
    });
    if (expected.length !== 11 || journal.entries[10].tag !== '0011_push_installations') throw new Error('P03_SCHEMA_REQUIRES_REVIEW');
    const applied = (await client.query('SELECT hash,created_at::text AS at FROM drizzle.__drizzle_migrations ORDER BY created_at,id')).rows;
    if (JSON.stringify(applied) !== JSON.stringify(expected)) throw new Error('P03_MIGRATIONS_MISSING_OR_DIVERGENT');
    if (lane === 'auth' && (await client.query("SELECT count(*)::int AS n FROM user_roles WHERE role='admin' AND event_id IS NULL")).rows[0].n !== 0) throw new Error('P03_BOOTSTRAP_DATABASE_HAS_HISTORICAL_ADMIN_DO_NOT_DELETE');
    // Não apaga nem imprime linhas históricas. Snapshot consistente de TODAS as tabelas públicas.
    async function snapshot() {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      try {
        const tables = (await client.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows;
        const result = {};
        for (const { tablename } of tables) result[tablename] = (await client.query(`SELECT count(*)::text AS count,
          md5(COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text)::text,'[]')) AS digest FROM public.${quote(tablename)} t`)).rows[0];
        await client.query('COMMIT'); return result;
      } catch (e) { await client.query('ROLLBACK'); throw e; }
    }
    const baselinePath = path.join(evidence, lane + '-baseline.json');
    const before = await snapshot();
    if (phase === 'postflight') {
      const saved = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
      if (JSON.stringify(saved.identity) !== JSON.stringify(identity) || saved.source !== sourceBefore
        || JSON.stringify(saved.tables) !== JSON.stringify(before)) throw new Error('P03_POSTFLIGHT_STATE_CHANGED');
      console.log('P03_POSTFLIGHT_PASS'); exitCode = 0;
    } else {
      if (fs.existsSync(baselinePath)) throw new Error('P03_EVIDENCE_ALREADY_EXISTS_USE_FRESH_DIRECTORY');
      fs.writeFileSync(baselinePath, JSON.stringify({ identity, source: sourceBefore, tables: before }, null, 2), { flag: 'wx' });
      console.log('P03_PREFLIGHT_PASS');
      exitCode = 0;
      if (phase === 'execute') {
        const env = {};
        for (const key of ['SystemRoot', 'WINDIR', 'COMSPEC', 'PATH', 'PATHEXT', 'TEMP', 'TMP', 'USERPROFILE', 'LOCALAPPDATA']) if (process.env[key]) env[key] = process.env[key];
        Object.assign(env, { NODE_ENV: 'test', DOTENV_CONFIG_PATH: os.devNull, DOTENV_CONFIG_OVERRIDE: 'false',
          DATABASE_URL: raw[0], DATABASE_DIRECT_URL: raw[0], EVENTS_TEST_DATABASE_URL: raw[0],
          JWT_SECRET: 'p03-synthetic-access-secret-0000000001', JWT_TEMP_SECRET: 'p03-synthetic-temp-secret-000000000002',
          TOTP_ENCRYPTION_KEY: Buffer.alloc(32, 11).toString('base64'), TOTP_RECOVERY_HMAC_KEY: Buffer.alloc(32, 22).toString('base64'),
          ADMIN_IDEMPOTENCY_TTL_SECONDS: '60', STAFF_IDEMPOTENCY_TTL_SECONDS: '60',
          PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS: '60', EVALUATION_IDEMPOTENCY_TTL_SECONDS: '60',
          EVENT_CLOSURE_JOB_TEST_ENABLED: 'false', PUSH_PROVIDER: 'none',
          P03_POSTGRES_CAMPAIGN: 'authorized-local', P03_PREFLIGHT_CONFIRMED: lane });
        const files = lane === 'auth' ? ['test/integration/participante03-reset.integration.test.ts', 'test/integration/totp-activation.integration.test.ts']
          : ['test/integration/participante03-history.integration.test.ts'];
        const args = ['--import=tsx', '--test', '--test-reporter=spec', '--test-concurrency=1',
          '--test-name-pattern=^(P03-PG |B2 PostgreSQL desafio que expira aguardando conta não confirma$)', ...files];
        env.TSX_TSCONFIG_PATH = 'tsconfig.test.json';
        fs.writeFileSync(path.join(evidence, lane + '-command.json'), JSON.stringify({ cwd: backend, executable: process.execPath, args }, null, 2));
        const stdout = fs.openSync(path.join(evidence, lane + '.stdout.log'), 'wx');
        const stderr = fs.openSync(path.join(evidence, lane + '.stderr.log'), 'wx');
        let result;
        try {
          result = await new Promise((resolve, reject) => {
            const child = spawn(process.execPath, args, { cwd: backend, env, stdio: ['ignore', stdout, stderr], windowsHide: true });
            child.on('error', reject); child.on('close', (code, signal) => resolve({ code, signal }));
          });
        } finally { fs.closeSync(stdout); fs.closeSync(stderr); }
        fs.writeFileSync(path.join(evidence, lane + '-exit.json'), JSON.stringify(result));
        exitCode = result.code ?? 1;
        // Exigido mesmo quando testes falham; nunca oculta exit code original.
        const after = await snapshot();
        const preserved = JSON.stringify(before) === JSON.stringify(after) && sourceState() === sourceBefore;
        fs.writeFileSync(path.join(evidence, lane + '-postflight.json'), JSON.stringify({ preserved, tables: after, testExit: result }, null, 2));
        if (!preserved) throw new Error('P03_POSTFLIGHT_STATE_CHANGED');
        console.log('P03_POSTFLIGHT_PASS; TEST_EXIT=' + exitCode);
      }
    }
  } finally { await client.end(); }
  process.exitCode = exitCode;
}
main().catch(error => { console.error(/^P03_[A-Z_]+$/.test(error.message) ? error.message : 'P03_ABORTED_SEE_SAFE_DIAGNOSTIC_REQUIRED'); process.exitCode = 1; });
