import "reflect-metadata";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, afterEach, before, test } from "node:test";
import * as argon2 from "argon2";
import { Pool, type QueryResult } from "pg";
import { assertFirstAdminBootstrapTestDatabaseUrls } from "./first-admin-bootstrap-db-guard";
import { withFixtureLockTransaction } from "./fixture-lock-transaction";
import { PasswordResetService, resetTokenHash } from "../../src/auth/password-reset.service";
import { AuthService } from "../../src/auth/auth.service";
import { LoginRateLimiterService } from "../../src/auth/login-rate-limiter.service";
import { RegistrationRateLimiterService } from "../../src/auth/registration-rate-limiter.service";
import { FirstAdminBootstrapService } from "../../src/auth/first-admin-bootstrap.service";
import { TotpActivationService } from "../../src/auth/totp-activation.service";
import { totpCode } from "../../src/auth/totp-activation.crypto";
import { ProblemException } from "../../src/common/errors/problem.exception";

if (process.env.P03_POSTGRES_CAMPAIGN !== "authorized-local" || process.env.P03_PREFLIGHT_CONFIRMED !== "auth") {
  throw new Error("P03_AUTH_REQUIRES_AUTHORIZED_PREFLIGHT");
}
const connectionString = assertFirstAdminBootstrapTestDatabaseUrls(process.env);
const pool = new Pool({ connectionString, max: 8, application_name: `p03-${randomUUID()}`,
  connectionTimeoutMillis: 3000, statement_timeout: 15000, lock_timeout: 10000 });
const reset = new PasswordResetService(pool);
const ids: string[] = [];
const oldPassword = "R3-fixture-old-Violet-482!", newPassword = "R3-fixture-new-Cobalt-739!";
let passwordHash: string;
const auth = (p = pool) => new AuthService(p, new LoginRateLimiterService(), new RegistrationRateLimiterService());
const invalid = (error: unknown) => error instanceof ProblemException && error.problem.code === "PASSWORD_RESET_INVALID";
const fingerprint = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
before(async () => {
  assert.equal((await pool.query("SELECT current_database() AS name")).rows[0].name, "arenago_bootstrap_test");
  passwordHash = await argon2.hash(oldPassword);
});
afterEach(async () => {
  // UUIDs registrados antes do primeiro INSERT; nenhuma limpeza por prefixo ou global.
  await withFixtureLockTransaction(await pool.connect(), async c => {
    for (const table of ["password_reset_tokens", "user_backup_codes", "totp_activation_tokens", "user_totp_credentials", "admin_2fa_challenges"]) {
      await c.query(`DELETE FROM ${table} WHERE user_id=ANY($1::uuid[])`, [ids]);
    }
    await c.query("DELETE FROM audit_logs WHERE target_user_id=ANY($1::uuid[]) OR actor_user_id=ANY($1::uuid[])", [ids]);
    await c.query("DELETE FROM refresh_tokens WHERE session_id IN (SELECT id FROM sessions WHERE user_id=ANY($1::uuid[]))", [ids]);
    for (const table of ["sessions", "user_roles"]) await c.query(`DELETE FROM ${table} WHERE user_id=ANY($1::uuid[])`, [ids]);
    await c.query("DELETE FROM users WHERE id=ANY($1::uuid[])", [ids]);
  });
  ids.length = 0;
});
after(() => pool.end());
async function account() {
  const id = randomUUID(), email = `${id}@example.test`; ids.push(id);
  await pool.query(`INSERT INTO users(id,name,email,password_hash,email_verified_at,is_active,created_at,updated_at)
    VALUES($1,'R3 fixture',$2,$3,clock_timestamp(),true,clock_timestamp(),clock_timestamp())`, [id, email, passwordHash]);
  await pool.query("INSERT INTO user_roles(id,user_id,role,event_id,granted_at) VALUES($1,$2,'participante',NULL,clock_timestamp())", [randomUUID(), id]);
  return { id, email };
}
async function issued(a: { email: string }) {
  const result = await reset.issue(a.email, "127.0.0.1"); assert.ok(result); return result;
}
async function snapshot(id: string) {
  return (await pool.query(`SELECT jsonb_build_object(
    'user',(SELECT to_jsonb(u) FROM users u WHERE id=$1),
    'roles',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM user_roles t WHERE user_id=$1),
    'totp',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM user_totp_credentials t WHERE user_id=$1),
    'backup',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM user_backup_codes t WHERE user_id=$1),
    'sessions',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM sessions t WHERE user_id=$1),
    'refresh',(SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM refresh_tokens t JOIN sessions s ON s.id=t.session_id WHERE s.user_id=$1),
    'tokens',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM password_reset_tokens t WHERE user_id=$1),
    'challenges',(SELECT jsonb_agg(to_jsonb(t) ORDER BY jti) FROM admin_2fa_challenges t WHERE user_id=$1)
  ) AS value`, [id])).rows[0].value;
}
// Gate retém uma transação REAL após suas escritas. A segunda operação precisa
// aparecer em pg_blocking_pids antes de liberar a primeira (sem ordenar por sleep).
function held(p = pool) {
  let release!: () => void, ready!: (pid: number) => void;
  const gate = new Promise<void>(yes => { release = yes; });
  const reached = new Promise<number>(yes => { ready = yes; });
  const wrapped = { query: p.query.bind(p), connect: async () => {
    const c = await p.connect();
    return { release: () => c.release(), query: async (text: string, values?: unknown[]) => {
      if (text === "COMMIT") { ready((await c.query("SELECT pg_backend_pid() AS pid")).rows[0].pid); await gate; }
      return c.query(text, values);
    } };
  } } as unknown as Pool;
  return { wrapped, reached, release };
}
async function blocked(pid: number) {
  const until = Date.now() + 6000;
  while (Date.now() < until) {
    if ((await pool.query("SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))) AS waiting", [pid])).rows[0].waiting) return;
    await new Promise(done => setTimeout(done, 20));
  }
  throw new Error("P03_REAL_LOCK_WAIT_NOT_OBSERVED");
}
async function ordered<A, B>(first: (p: Pool) => Promise<A>, second: () => Promise<B>) {
  const gate = held(); const a = first(gate.wrapped); void a.catch(() => undefined);
  let b: Promise<B> | undefined;
  try {
    const pid = await Promise.race([gate.reached, a.then(() => { throw new Error("P03_GATE_NOT_REACHED"); })]);
    b = second(); void b.catch(() => undefined); await blocked(pid); gate.release();
    return await Promise.allSettled([a, b]);
  } finally { gate.release(); await Promise.allSettled([a, ...(b ? [b] : [])]); }
}
test("P03-PG emissão privada, TTL 30min, cooldown e substituição sem apagar histórico", async () => {
  const a = await account(); assert.equal(await reset.issue(`${randomUUID()}@example.test`, null), null);
  const one = await issued(a);
  const row = (await pool.query("SELECT token_hash,extract(epoch FROM(expires_at-created_at))::int AS ttl FROM password_reset_tokens WHERE user_id=$1", [a.id])).rows[0];
  assert.equal(row.token_hash, resetTokenHash(one.token)); assert.equal(row.ttl, 1800);
  assert.equal(await reset.issue(a.email, null), null);
  // 119s dentro, 121s fora: relógio SQL real, sem esperar dois minutos.
  await pool.query("UPDATE password_reset_tokens SET created_at=clock_timestamp()-interval '119 seconds' WHERE user_id=$1", [a.id]);
  assert.equal(await reset.issue(a.email, null), null);
  await pool.query("UPDATE password_reset_tokens SET created_at=clock_timestamp()-interval '121 seconds' WHERE user_id=$1", [a.id]);
  const two = await issued(a); assert.notEqual(two.token, one.token);
  await assert.rejects(reset.reset(one.token, newPassword), invalid);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM password_reset_tokens WHERE user_id=$1", [a.id])).rows[0].n, 2);
});
test("P03-PG cinco emissões em janela móvel; sexta recusada; registro fora de uma hora libera", async () => {
  const a = await account();
  for (let n = 0; n < 5; n++) {
    await issued(a);
    await pool.query("UPDATE password_reset_tokens SET created_at=created_at-interval '121 seconds' WHERE user_id=$1", [a.id]);
  }
  assert.equal(await reset.issue(a.email, null), null);
  await pool.query("UPDATE password_reset_tokens SET created_at=clock_timestamp()-interval '3601 seconds' WHERE id=(SELECT id FROM password_reset_tokens WHERE user_id=$1 ORDER BY created_at LIMIT 1)", [a.id]);
  await issued(a);
});
test("P03-PG fraca/inativa/expirada não consome; duas redefinições simultâneas têm um sucesso", async () => {
  const a = await account(), token = (await issued(a)).token, initial = await snapshot(a.id);
  await assert.rejects(reset.reset(token, "12345678"), e => e instanceof ProblemException && e.getStatus() === 422);
  assert.equal(fingerprint(await snapshot(a.id)), fingerprint(initial));
  await pool.query("UPDATE users SET is_active=false WHERE id=$1", [a.id]);
  await assert.rejects(reset.reset(token, newPassword), invalid);
  await pool.query("UPDATE users SET is_active=true WHERE id=$1", [a.id]);
  const outcomes = await ordered(p => new PasswordResetService(p).reset(token, newPassword), () => reset.reset(token, newPassword));
  assert.equal(outcomes[0].status, "fulfilled"); assert.equal(outcomes[1].status, "rejected");
  if (outcomes[1].status === "rejected") assert.ok(invalid(outcomes[1].reason));
  await assert.rejects(reset.reset(token, newPassword), invalid);
  await pool.query("UPDATE password_reset_tokens SET created_at=created_at-interval '121 seconds' WHERE user_id=$1", [a.id]);
  const expired = await issued(a);
  await pool.query("UPDATE password_reset_tokens SET expires_at=clock_timestamp()-interval '1 microsecond' WHERE user_id=$1 AND used_at IS NULL", [a.id]);
  await assert.rejects(reset.reset(expired.token, newPassword), invalid);
});
test("P03-PG token válido ao iniciar expira aguardando lock e não altera senha", async () => {
  const a = await account(), token = (await issued(a)).token;
  await pool.query("UPDATE password_reset_tokens SET expires_at=clock_timestamp()+interval '5 seconds' WHERE token_hash=$1", [resetTokenHash(token)]);
  let attempt: Promise<void> | undefined;
  try {
    await withFixtureLockTransaction(await pool.connect(), async c => {
      await c.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [a.id]);
      assert.equal((await c.query("SELECT expires_at>clock_timestamp() AS valid FROM password_reset_tokens WHERE token_hash=$1", [resetTokenHash(token)])).rows[0].valid, true);
      attempt = reset.reset(token, newPassword); void attempt.catch(() => undefined);
      await blocked((await c.query("SELECT pg_backend_pid() AS pid")).rows[0].pid);
      await c.query("SELECT pg_sleep(5.1)");
    });
    await assert.rejects(attempt!, invalid);
    assert.equal((await pool.query("SELECT password_hash FROM users WHERE id=$1", [a.id])).rows[0].password_hash, passwordHash);
  } finally { if (attempt) await Promise.allSettled([attempt]); }
});
for (const phase of ["UPDATE users", "UPDATE admin_2fa_challenges", "UPDATE sessions", "UPDATE refresh_tokens", "UPDATE password_reset_tokens SET expires_at"]) {
  test(`P03-PG rollback após SQL real ${phase} conserva estado integral e permite retry`, async () => {
    const a = await account(); await auth().login({ email: a.email, password: oldPassword });
    const token = (await issued(a)).token;
    await pool.query(`INSERT INTO admin_2fa_challenges(jti,user_id,issued_at,expires_at,consumed_at,invalidated_at,created_at)
      VALUES($1,$2,clock_timestamp(),clock_timestamp()+interval '5 minutes',NULL,NULL,clock_timestamp())`, [randomUUID(), a.id]);
    await pool.query(`INSERT INTO password_reset_tokens(id,user_id,token_hash,created_at,expires_at)
      VALUES($1,$2,$3,clock_timestamp(),clock_timestamp()+interval '30 minutes')`, [randomUUID(), a.id, resetTokenHash(randomUUID())]);
    const initial = await snapshot(a.id); let injected = false;
    const wrapped = { query: pool.query.bind(pool), connect: async () => {
      const c = await pool.connect(); const query = c.query.bind(c) as (t: string, v?: unknown[]) => Promise<QueryResult>;
      return { release: () => c.release(), query: async (text: string, values?: unknown[]) => {
        const result = await query(text, values);
        if (text.startsWith(phase)) { injected = true; throw new Error("P03_SYNTHETIC_FAILURE_AFTER_SQL"); }
        return result;
      } };
    } } as unknown as Pool;
    await assert.rejects(new PasswordResetService(wrapped).reset(token, newPassword), /P03_SYNTHETIC_FAILURE_AFTER_SQL/);
    assert.equal(injected, true); assert.equal(fingerprint(await snapshot(a.id)), fingerprint(initial));
    await reset.reset(token, newPassword);
  });
}
for (const operation of ["login", "refresh", "issue"] as const) for (const resetFirst of [true, false]) {
  test(`P03-PG reset versus ${operation}; reset primeiro=${resetFirst}`, async () => {
    const a = await account(), service = auth();
    const login = await service.login({ email: a.email, password: oldPassword }); assert.ok("refreshToken" in login);
    const token = (await issued(a)).token;
    if (operation === "issue") await pool.query("UPDATE password_reset_tokens SET created_at=created_at-interval '121 seconds' WHERE user_id=$1", [a.id]);
    const other = async (p: Pool) => operation === "issue" ? new PasswordResetService(p).issue(a.email, null)
      : operation === "login" ? auth(p).login({ email: a.email, password: oldPassword }) : auth(p).refresh({ refreshToken: login.refreshToken });
    const outcomes = resetFirst
      ? await ordered(p => new PasswordResetService(p).reset(token, newPassword), () => other(pool))
      : await ordered(p => other(p), () => reset.reset(token, newPassword));
    assert.equal(outcomes[0].status, "fulfilled");
    if (operation === "issue" && !resetFirst) {
      assert.equal(outcomes[1].status, "rejected");
      if (outcomes[1].status === "rejected") assert.ok(invalid(outcomes[1].reason));
    } else if (operation !== "issue" && resetFirst) {
      assert.equal(outcomes[1].status, "rejected");
      if (outcomes[1].status === "rejected") assert.ok(outcomes[1].reason instanceof ProblemException && outcomes[1].reason.getStatus() === 401);
    }
    else assert.equal(outcomes[1].status, "fulfilled");
    if (operation === "issue") assert.equal((await pool.query("SELECT count(*)::int AS n FROM password_reset_tokens WHERE user_id=$1 AND used_at IS NULL AND expires_at>clock_timestamp()", [a.id])).rows[0].n, 1);
    if (!(operation === "issue" && !resetFirst)) {
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM sessions WHERE user_id=$1 AND revoked_at IS NULL", [a.id])).rows[0].n, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM refresh_tokens r JOIN sessions s ON s.id=r.session_id WHERE s.user_id=$1 AND NOT r.is_revoked", [a.id])).rows[0].n, 0);
      await assert.rejects(service.authenticateBearerToken(login.accessToken));
      await assert.rejects(service.refresh({ refreshToken: login.refreshToken }));
      await assert.rejects(service.login({ email: a.email, password: oldPassword }));
      assert.ok("accessToken" in await service.login({ email: a.email, password: newPassword }));
    }
  });
}
for (const operation of ["setup", "confirm"] as const) for (const resetFirst of [true, false]) {
  test(`P03-PG reset versus bootstrap ${operation}; reset primeiro=${resetFirst}`, async () => {
    const a = await account(); assert.deepEqual(await new FirstAdminBootstrapService(pool).bootstrap(a.email), { kind: "created" });
    const login = await auth().login({ email: a.email, password: oldPassword }); assert.ok("tempToken" in login);
    const activation = new TotpActivationService(pool), authorization = await activation.issue(a.email);
    const input = { tempToken: login.tempToken, activationToken: authorization.activationToken };
    const setup = operation === "confirm" ? await activation.setup(input) : undefined;
    const token = (await issued(a)).token;
    const roles = (await snapshot(a.id)).roles;
    const other = async (p: Pool) => operation === "setup" ? new TotpActivationService(p).setup(input)
      : new TotpActivationService(p).confirm({ ...input, code: totpCode(setup!.secret, Date.now()) });
    const outcomes = resetFirst
      ? await ordered(p => new PasswordResetService(p).reset(token, newPassword), () => other(pool))
      : await ordered(p => other(p), () => reset.reset(token, newPassword));
    assert.equal(outcomes[0].status, "fulfilled");
    if (resetFirst) { assert.equal(outcomes[1].status, "rejected"); if (outcomes[1].status === "rejected") assert.ok(outcomes[1].reason instanceof ProblemException && outcomes[1].reason.problem.code === "TOTP_CHALLENGE_INVALID"); }
    else assert.equal(outcomes[1].status, "fulfilled");
    assert.deepEqual((await snapshot(a.id)).roles, roles);
    const next = await auth().login({ email: a.email, password: newPassword });
    assert.ok("tempToken" in next); assert.notEqual(next.tempToken, login.tempToken);
    assert.equal(next.twoFactorFlow, operation === "confirm" && !resetFirst ? "verify" : "bootstrap");
    if (operation === "confirm" && !resetFirst) {
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_backup_codes WHERE user_id=$1 AND used_at IS NULL", [a.id])).rows[0].n, 10);
    }
  });
}
test("P03-PG reset preserva papéis, identidade, credencial TOTP, backup codes e outra conta integralmente", async () => {
  const a = await account(), other = await account();
  await new FirstAdminBootstrapService(pool).bootstrap(a.email);
  const login = await auth().login({ email: a.email, password: oldPassword }); assert.ok("tempToken" in login);
  const activation = new TotpActivationService(pool), authorization = await activation.issue(a.email);
  const input = { tempToken: login.tempToken, activationToken: authorization.activationToken };
  const setup = await activation.setup(input);
  await activation.confirm({ ...input, code: totpCode(setup.secret, Date.now()) });
  const token = (await issued(a)).token, before = await snapshot(a.id), unrelated = fingerprint(await snapshot(other.id));
  await reset.reset(token, newPassword);
  const after = await snapshot(a.id);
  for (const field of ["roles", "totp", "backup"] as const) assert.equal(fingerprint(after[field]), fingerprint(before[field]));
  const { password_hash: previousHash, updated_at: previousAt, ...identityBefore } = before.user;
  const { password_hash: nextHash, updated_at: nextAt, ...identityAfter } = after.user;
  assert.equal(fingerprint(identityAfter), fingerprint(identityBefore));
  assert.notEqual(nextHash, previousHash); assert.ok(nextAt >= previousAt);
  assert.ok(await argon2.verify(nextHash, newPassword)); assert.equal(await argon2.verify(nextHash, oldPassword), false);
  assert.equal(fingerprint(await snapshot(other.id)), unrelated);
});
