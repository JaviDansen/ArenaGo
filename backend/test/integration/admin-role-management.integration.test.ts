import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { devNull } from "node:os";
import { resolve } from "node:path";
import { after, afterEach, before, beforeEach, test, type TestContext } from "node:test";
import * as argon2 from "argon2";
import { NestFactory } from "@nestjs/core";
import type { CallHandler, ExecutionContext, INestApplication } from "@nestjs/common";
import { Pool, type PoolClient } from "pg";
import { sql, type SQL } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { PgDialect } from "drizzle-orm/pg-core";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import supertest from "supertest";
import { finalize } from "rxjs";
import type * as schema from "../../src/database/schema";
import { EMAIL_DELIVERY, type ResendEmailVerificationMailer } from "../../src/auth/email-verification-mailer";
import { hashActivationToken, totpCode } from "../../src/auth/totp-activation.crypto";
import { TotpEnrollmentService } from "../../src/auth/totp-enrollment.service";
import { DRIZZLE_DATABASE } from "../../src/database/database.module";
import {
  assertAdminRoleManagementTestDatabaseUrls,
  startAdminRoleManagementAfterPreflight,
} from "./admin-role-management-db-guard";

// A guarda é avaliada antes de importar o módulo da aplicação e de abrir escritas.
const connectionString = assertAdminRoleManagementTestDatabaseUrls(process.env);
const originalPgOptions = process.env.PGOPTIONS, originalPgAppName = process.env.PGAPPNAME;
const campaignName = `admin12-${randomUUID()}`;
const fixtureName = campaignName + "-fixtures";
const barrierWindowMs = 8_000;
const httpTimeout = { response: 35_000, deadline: 40_000 };
const activeHandlers = new Set<symbol>();
function observeHandlers(application: INestApplication) {
  application.useGlobalInterceptors({ intercept: (_context: ExecutionContext, next: CallHandler) => {
    const id = Symbol("HTTP");
    activeHandlers.add(id);
    return next.handle().pipe(finalize(() => activeHandlers.delete(id)));
  } });
}
// Limites de servidor exclusivos do processo de teste, inclusive nos pools do Nest.
process.env.PGOPTIONS = "-c lock_timeout=20000 -c statement_timeout=25000 -c idle_in_transaction_session_timeout=30000";
process.env.PGAPPNAME = campaignName;
process.env.DOTENV_CONFIG_PATH = devNull;
process.env.STAFF_IDEMPOTENCY_TTL_SECONDS = "60";
process.env.PARTICIPANT_QUEUE_IDEMPOTENCY_TTL_SECONDS = "60";
process.env.ADMIN_IDEMPOTENCY_TTL_SECONDS = "60";
process.env.EVALUATION_IDEMPOTENCY_TTL_SECONDS = "60";
process.env.EVENT_CLOSURE_JOB_TEST_ENABLED = "false";
process.env.TOTP_ENCRYPTION_KEY = Buffer.alloc(32, 31).toString("base64");
process.env.TOTP_RECOVERY_HMAC_KEY = Buffer.alloc(32, 47).toString("base64");

const pool = new Pool({ connectionString, application_name: fixtureName, max: 8,
  connectionTimeoutMillis: 5_000, ssl: false });
const controlPool = new Pool({ connectionString, application_name: campaignName + "-control", max: 1,
  connectionTimeoutMillis: 5_000, ssl: false,
  options: "-c lock_timeout=2000 -c statement_timeout=2000 -c idle_in_transaction_session_timeout=5000" });

function requests(application = app) {
  const agent = supertest(application.getHttpServer());
  return {
    get: (path: string) => agent.get(path).timeout(httpTimeout),
    post: (path: string) => agent.post(path).timeout(httpTimeout),
  };
}

let drainageFailure: Error | undefined;
let shutdownWatchdog: NodeJS.Timeout | undefined;
const ownedObjects = new Set<string>();
function reportRemnants() {
  // Somente identificadores sintéticos; nunca tokens, senhas ou dados dos titulares.
  console.error("[ADMIN-12] Limpeza bloqueada; preservar evidências:", JSON.stringify({ campaignName, fixtureName,
    users: [...ownedUsers], events: [...ownedEvents], experiences: [...ownedExperiences],
    versions: [...ownedVersions], games: [...ownedGames], objects: [...ownedObjects], handlers: activeHandlers.size }));
}
function armShutdownWatchdog() {
  // Encerra exclusivamente este processo dedicado; não envia comandos de término ao PostgreSQL.
  shutdownWatchdog ??= setTimeout(() => {
    reportRemnants();
    console.error("[ADMIN-12] Encerramento local excedeu 15 segundos. Processo de testes encerrado com falha; SQL não atestado como encerrado.");
    process.exit(1);
  }, 15_000);
}
function blockCleanup(cause: unknown): Error {
  drainageFailure ??= new Error("Drenagem inconclusiva. Campanha bloqueada; nenhuma limpeza autorizada.", { cause });
  process.exitCode = 1;
  reportRemnants();
  armShutdownWatchdog();
  return drainageFailure;
}
async function finishDatabaseOperations() {
  if (drainageFailure) throw drainageFailure;
  try { await drainDatabaseOperations(); }
  catch (error) { throw blockCleanup(error); }
}
async function drainDatabaseOperations() {
  const busy = () => controlPool.query<{ pid: number; state: string }>(`SELECT pid,state FROM pg_stat_activity
    WHERE usename=current_user AND application_name=ANY($1::text[])
      AND (state IS DISTINCT FROM 'idle' OR xact_start IS NOT NULL)`,
  [[campaignName, fixtureName]]);
  const deadline = Date.now() + 35_000;
  let remaining = await busy();
  while ((remaining.rows.length || activeHandlers.size) && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 25));
    remaining = await busy();
  }
  if (!remaining.rows.length && !activeHandlers.size) return;
  throw new Error(`Limite de drenagem excedido. PIDs observados: ${remaining.rows.map(row => row.pid).join(",")}; handlers: ${activeHandlers.size}. Nenhuma sessão PostgreSQL foi terminada.`);
}
let poolClosing: Promise<void> | undefined;
function closeFixturePool() {
  return poolClosing ??= pool.end();
}
const ownedUsers = new Set<string>(), ownedEvents = new Set<string>(), ownedExperiences = new Set<string>();
const ownedVersions = new Set<string>(), ownedGames = new Set<string>();
let app: INestApplication;
let signAccessToken: (claims: { userId: string; sessionId: string }) => string;
let participationWriter: import("../../src/participations/participations.service").ParticipationsService;

interface Account { id: string; email: string; sessionId: string; token: string; adminRoleId?: string; staffRoleIds: string[] }
interface AccountOptions { active?: boolean; verified?: boolean; admin?: boolean; admin2fa?: boolean; staffEventId?: string; totp?: boolean }

async function account(options: AccountOptions = {}): Promise<Account> {
  const id = randomUUID(), email = `${id}@example.test`, sessionId = randomUUID();
  await pool.query(`INSERT INTO users(id,name,email,password_hash,email_verified_at,is_active,created_at,updated_at)
    VALUES($1,'T6.1-D fixture',$2,'fixture-only',CASE WHEN $3::boolean THEN clock_timestamp() ELSE NULL END,$4::boolean,clock_timestamp(),clock_timestamp())`,
  [id, email, options.verified !== false, options.active !== false]);
  ownedUsers.add(id);
  await pool.query(`INSERT INTO user_roles(id,user_id,role,event_id,granted_by,granted_at)
    VALUES($1,$2,'participante',NULL,NULL,clock_timestamp())`, [randomUUID(), id]);
  let adminRoleId: string | undefined;
  if (options.admin) {
    adminRoleId = randomUUID();
    await pool.query(`INSERT INTO user_roles(id,user_id,role,event_id,granted_by,granted_at)
      VALUES($1,$2,'admin',NULL,NULL,clock_timestamp())`, [adminRoleId, id]);
    if (options.totp !== false) await pool.query(`INSERT INTO user_totp_credentials(id,user_id,secret_encrypted,is_verified,verified_at,created_at,updated_at)
      VALUES($1,$2,'integration-fixture-placeholder',true,clock_timestamp(),clock_timestamp(),clock_timestamp())`, [randomUUID(), id]);
  }
  const staffRoleIds: string[] = [];
  if (options.staffEventId) {
    const roleId = randomUUID(); staffRoleIds.push(roleId);
    await pool.query(`INSERT INTO user_roles(id,user_id,role,event_id,granted_by,granted_at)
      VALUES($1,$2,'staff',$3,NULL,clock_timestamp())`, [roleId, id, options.staffEventId]);
  }
  await pool.query(`INSERT INTO sessions(id,user_id,expires_at,last_activity_at,revoked_at,revocation_reason,admin_2fa_verified_at,created_at)
    VALUES($1,$2,CASE WHEN $3::boolean THEN clock_timestamp()-interval '1 minute' ELSE clock_timestamp()+interval '1 day' END,
      clock_timestamp(),NULL,NULL,CASE WHEN $4::boolean THEN clock_timestamp() ELSE NULL END,clock_timestamp())`,
  [sessionId, id, false, options.admin === true && options.admin2fa !== false]);
  return { id, email, sessionId, token: signAccessToken({ userId: id, sessionId }), adminRoleId, staffRoleIds };
}

async function event(status = "scheduled"): Promise<string> {
  const id = randomUUID(), code = `D-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
  await pool.query(`INSERT INTO events(id,name,access_code_normalized,timezone,starts_at,official_ends_at,operational_deadline_at,status,
    external_queue_enabled,external_last_order,created_at,updated_at)
    VALUES($1,'T6.1-D fixture',$2,'America/Sao_Paulo',clock_timestamp()-interval '1 hour',clock_timestamp()+interval '4 hours',
    clock_timestamp()+interval '4 hours 30 minutes',$3,true,0,clock_timestamp(),clock_timestamp())`, [id, code, status]);
  ownedEvents.add(id); return id;
}

async function waitingQueue(eventId: string, userId: string): Promise<{ experienceId: string; participationId: string; queueEntryId: string }> {
  const experienceId = randomUUID(), participationId = randomUUID(), queueEntryId = randomUUID();
  await pool.query(`INSERT INTO experiences(id,event_id,name,queue_accepting_entries,last_queue_order,created_at,updated_at)
    VALUES($1,$2,'T6.1-D fixture',true,1,clock_timestamp(),clock_timestamp())`, [experienceId, eventId]);
  ownedExperiences.add(experienceId);
  await pool.query(`INSERT INTO participations(id,user_id,event_id,status,joined_at,external_queue_order,arena_entered_at,finished_at,finish_reason,current_queue_entry_id)
    VALUES($1,$2,$3,'active',clock_timestamp(),1,clock_timestamp(),NULL,NULL,NULL)`, [participationId, userId, eventId]);
  await pool.query(`INSERT INTO queue_entries(id,participation_id,event_id,experience_id,queue_order,status,entered_at,closed_at,close_reason)
    VALUES($1,$2,$3,$4,1,'waiting',clock_timestamp(),NULL,NULL)`, [queueEntryId, participationId, eventId, experienceId]);
  await pool.query("UPDATE participations SET current_queue_entry_id=$2 WHERE id=$1", [participationId, queueEntryId]);
  return { experienceId, participationId, queueEntryId };
}

function send(actor: Account | undefined, path: string, body: object, key: string = randomUUID()) {
  const request = requests().post(`/api/v1${path}`).set("Idempotency-Key", key).send(body);
  if (actor) request.set("Authorization", `Bearer ${actor.token}`);
  return request;
}
function grant(actor: Account, body: object, key?: string) { return send(actor, "/admin/roles/grant", body, key); }
function revoke(actor: Account, grantId: string, key?: string) { return send(actor, "/admin/roles/revoke", { grantId }, key); }
function staffList(actor: Account, eventId: string, application = app) {
  return requests(application).get(`/api/v1/admin/events/${eventId}/staff`).set("Authorization", `Bearer ${actor.token}`);
}
function problem(response: { status: number; body: Record<string, unknown> }, status: number, code: string) {
  assert.equal(response.status, status, JSON.stringify(response.body)); assert.equal(response.body.code, code);
}

async function simultaneousRoleRequests<T>(start: () => [Promise<T>, Promise<T>], userId?: string): Promise<[T, T]> {
  const client = await pool.connect();
  let transactionOpen = false;
  let discard = false;
  let pending: [Promise<T>, Promise<T>] | undefined;
  try {
    await client.query("BEGIN"); transactionOpen = true;
    // Mesmo advisory transaction lock usado pelo serviço: ambas as requisições devem chegar até ele.
    if (userId) await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [userId]);
    else await client.query("SELECT pg_advisory_xact_lock($1::integer,$2::integer)", [0x41524e47, 0x524f4c45]);
    const blocker = (await client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
    pending = start();
    pending.forEach(request => { void request.catch(() => undefined); });
    const deadline = Date.now() + barrierWindowMs;
    let observed = false;
    while (Date.now() < deadline) {
      const blocked = await pool.query<{ count: number }>(`WITH RECURSIVE waiting(pid) AS (
        SELECT pid FROM pg_stat_activity WHERE state='active' AND wait_event_type='Lock'
          AND $1::int=ANY(pg_blocking_pids(pid))
        UNION
        SELECT a.pid FROM pg_stat_activity a JOIN waiting w ON w.pid=ANY(pg_blocking_pids(a.pid))
          WHERE a.state='active' AND a.wait_event_type='Lock'
        ) SELECT count(DISTINCT pid)::int AS count FROM waiting`, [blocker]);
      if (blocked.rows[0].count === 2) { observed = true; break; }
      if (blocked.rows[0].count > 2) throw new Error("Mais de duas requisições aguardaram o mutex da fixture.");
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.equal(observed, true, "As duas requisições não aguardaram simultaneamente o mutex de papéis.");
    await client.query("COMMIT"); transactionOpen = false;
    return await Promise.all(pending);
  } catch (error) {
    if (transactionOpen) await client.query("ROLLBACK").catch(rollbackError => {
      discard = true;
      blockCleanup(rollbackError);
      throw new AggregateError([error, rollbackError], "Rollback da sincronização idempotente falhou.");
    });
    throw error;
  } finally { client.release(discard); if (pending) await Promise.allSettled(pending); }
}

before(async () => {
  const expectedMigrations = readMigrationFiles({ migrationsFolder: resolve(__dirname, "../../drizzle") })
    .map(migration => String(migration.folderMillis));
  await startAdminRoleManagementAfterPreflight({ connect: () => pool.connect(), end: closeFixturePool },
    expectedMigrations, async () => {
      const { environment } = await import("../../src/config/environment");
      if (environment.NODE_ENV !== "test" || environment.DATABASE_URL !== connectionString
        || environment.DATABASE_DIRECT_URL !== connectionString) {
        throw new Error("[SEGURANÇA BLOQUEADA] A configuração do Nest diverge do destino verificado.");
      }
      const { AppModule } = await import("../../src/app.module");
      const token = await import("../../src/auth/token.util"); signAccessToken = token.signAccessToken;
      app = await NestFactory.create(AppModule, { logger: false });
      observeHandlers(app);
      app.setGlobalPrefix("api/v1"); await app.listen(0, "127.0.0.1");
      const { ParticipationsService } = await import("../../src/participations/participations.service");
      participationWriter = app.get(ParticipationsService);
    });
});

async function cleanupOwnedFixtures() {
  await finishDatabaseOperations();
  if (ownedObjects.size) throw blockCleanup(new Error("Objetos sintéticos ainda presentes; limpeza de registros bloqueada."));
  const users = [...ownedUsers], events = [...ownedEvents];
  if (!users.length && !events.length) return;
  let client: PoolClient | undefined;
  let transactionOpen = false;
  let discard = false;
  try {
    client = await pool.connect();
    await client.query("BEGIN"); transactionOpen = true;
    await client.query(`DELETE FROM audit_logs WHERE actor_user_id=ANY($1::uuid[]) OR target_user_id=ANY($1::uuid[]) OR event_id=ANY($2::uuid[])`, [users, events]);
    await client.query("DELETE FROM idempotency_operations WHERE actor_user_id=ANY($1::uuid[])", [users]);
    await client.query("UPDATE participations SET current_queue_entry_id=NULL WHERE event_id=ANY($1::uuid[])", [events]);
    await client.query("DELETE FROM service_sessions s USING queue_entries q WHERE s.queue_entry_id=q.id AND q.event_id=ANY($1::uuid[])", [events]);
    await client.query("DELETE FROM queue_entries WHERE event_id=ANY($1::uuid[])", [events]);
    await client.query("DELETE FROM evaluations v USING participations p WHERE v.participation_id=p.id AND p.event_id=ANY($1::uuid[])", [events]);
    await client.query("DELETE FROM participation_profile_snapshots s USING participations p WHERE s.participation_id=p.id AND p.event_id=ANY($1::uuid[])", [events]);
    await client.query("DELETE FROM participations WHERE event_id=ANY($1::uuid[])", [events]);
    await client.query("DELETE FROM stations s USING experiences x WHERE s.experience_id=x.id AND x.event_id=ANY($1::uuid[])", [events]);
    await client.query("DELETE FROM experiences WHERE event_id=ANY($1::uuid[])", [events]);
    await client.query("DELETE FROM refresh_tokens WHERE session_id IN (SELECT id FROM sessions WHERE user_id=ANY($1::uuid[]))", [users]);
    await client.query("DELETE FROM user_backup_codes WHERE user_id=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM user_totp_credentials WHERE user_id=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM totp_activation_tokens WHERE user_id=ANY($1::uuid[]) OR issued_by=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM user_roles WHERE user_id=ANY($1::uuid[]) OR granted_by=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM admin_2fa_challenges WHERE user_id=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM email_verification_tokens WHERE user_id=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM password_reset_tokens WHERE user_id=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM sessions WHERE user_id=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM user_games WHERE user_id=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM profiles WHERE user_id=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM events WHERE id=ANY($1::uuid[])", [events]);
    await client.query("DELETE FROM games WHERE id=ANY($1::uuid[])", [[...ownedGames]]);
    await client.query("DELETE FROM questionnaire_versions WHERE id=ANY($1::uuid[])", [[...ownedVersions]]);
    await client.query("DELETE FROM users WHERE id=ANY($1::uuid[])", [users]);
    await client.query("COMMIT"); transactionOpen = false;
    ownedUsers.clear(); ownedEvents.clear(); ownedExperiences.clear(); ownedVersions.clear(); ownedGames.clear();
  } catch (error) {
    blockCleanup(error);
    if (transactionOpen && client) await client.query("ROLLBACK").catch(cleanupError => {
      discard = true;
      throw new AggregateError([error, cleanupError], "Rollback da limpeza falhou.");
    });
    throw error;
  } finally { if (client) client.release(discard); }
}
beforeEach(() => { if (drainageFailure) throw drainageFailure; });
afterEach(async () => { await cleanupOwnedFixtures(); });

after(async () => {
  const errors: unknown[] = [];
  try { await finishDatabaseOperations(); } catch (error) { errors.push(error); }
  armShutdownWatchdog();
  if (errors.length && app) app.getHttpServer().closeAllConnections();
  try { await app?.close(); } catch (error) { errors.push(error); }
  try { await closeFixturePool(); } catch (error) { errors.push(new Error("Falha ao encerrar o pool da integração.", { cause: error })); }
  try { await controlPool.end(); } catch (error) { errors.push(error); }
  if (originalPgOptions === undefined) delete process.env.PGOPTIONS;
  else process.env.PGOPTIONS = originalPgOptions;
  if (originalPgAppName === undefined) delete process.env.PGAPPNAME;
  else process.env.PGAPPNAME = originalPgAppName;
  if (!errors.length && shutdownWatchdog) clearTimeout(shutdownWatchdog);
  if (errors.length) throw new AggregateError(errors, "Encerramento da integração T6.1-D falhou.");
});

test("ADMIN-12 PostgreSQL lê concessões globais, reflete revogação e restringe a busca à conta exata", async () => {
  const admin = await account({ admin: true });
  const staff = await account({ staffEventId: await event() });
  const target = await account();
  const noSecondFactor = await account({ admin: true, admin2fa: false });
  const path = "/admin/roles/admins";
  const list = (actor: Account) => requests().get("/api/v1" + path)
    .set("Authorization", `Bearer ${actor.token}`);
  const lookup = (actor: Account, email: string) => send(actor, path + "/lookup", { email });
  problem(await list(staff), 403, "ADMIN_REQUIRED");
  problem(await lookup(noSecondFactor, target.email), 401, "ADMIN_2FA_REQUIRED");
  const granted = await grant(admin, { role: "admin", email: target.email });
  assert.equal(granted.status, 201);

  const page = await list(admin);
  assert.equal(page.status, 200, JSON.stringify(page.body));
  assert.equal(page.headers["cache-control"], "no-store");
  assert.equal(page.body.total, 3);
  assert.equal(page.body.nextCursor, null);
  assert.deepEqual(page.body.items.map((row: { grantId: string }) => row.grantId),
    [admin.adminRoleId, noSecondFactor.adminRoleId, granted.body.grant.id].sort());
  const accountFields = { name: "T6.1-D fixture", email: target.email, active: true, emailVerified: true, totpActive: false };
  assert.deepEqual(page.body.items.find((row: { email: string }) => row.email === target.email),
    { ...accountFields, grantId: granted.body.grant.id, isSelf: false });
  assert.deepEqual((await lookup(admin, " " + target.email.toUpperCase() + " ")).body,
    { account: { ...accountFields, isAdmin: true } });
  assert.deepEqual((await lookup(admin, "missing-" + target.email)).body, { account: null });

  assert.equal((await revoke(admin, granted.body.grant.id)).status, 200);
  assert.equal((await list(admin)).body.total, 2);
  assert.deepEqual((await lookup(admin, target.email)).body, { account: { ...accountFields, isAdmin: false } });
  assert.ok((await pool.query("SELECT 1 FROM user_roles WHERE user_id=$1 AND role='participante' AND revoked_at IS NULL", [target.id])).rowCount);
});

const enrollmentPassword = "ADMIN-12.B-fixture-only-password";
async function enrollmentRig(t: TestContext) {
  const admin = await account({ admin: true });
  const holder = await account({ staffEventId: await event() });
  await pool.query("UPDATE users SET password_hash=$2 WHERE id=$1", [holder.id, await argon2.hash(enrollmentPassword)]);
  const http = requests();
  const deliveries: { email: string; token: string }[] = [];
  const mailer = app.get<ResendEmailVerificationMailer>(EMAIL_DELIVERY);
  let deliveryFails = false;
  t.mock.method(mailer, "isAvailable", () => true);
  t.mock.method(mailer, "sendTotpInvitation", async (email: string, token: string) => {
    if (deliveryFails) throw new Error("Falha simulada de entrega");
    deliveries.push({ email, token });
  });
  const promote = async () => {
    const result = await grant(admin, { role: "admin", email: holder.email });
    assert.equal(result.status, 201);
    return result.body.grant.id as string;
  };
  const invite = (grantId: string, reissue = false) => http.post("/api/v1/admin/roles/totp-invitation")
    .set("Authorization", `Bearer ${admin.token}`).send({ grantId, reissue });
  const login = () => http.post("/api/v1/auth/login").send({ email: holder.email, password: enrollmentPassword });
  const start = (tempToken: string, activationToken: string) => http.post("/api/v1/auth/2fa/enrollment/setup")
    .send({ tempToken, activationToken });
  const confirm = (tempToken: string, activationToken: string, code: string) => http.post("/api/v1/auth/2fa/enrollment/confirm")
    .send({ tempToken, activationToken, code });
  const code = async (secret: string, offset = 0) => {
    const { rows: [clock] } = await pool.query<{ now: Date }>("SELECT clock_timestamp() AS now");
    return totpCode(secret, clock.now.getTime() + offset);
  };
  const allowReissue = () => pool.query(`UPDATE audit_logs SET occurred_at=clock_timestamp()-interval '2 minutes'
    WHERE target_user_id=$1 AND action='admin_totp_invitation_issued'`, [holder.id]);
  return { admin, holder, promote, invite, http, deliveries, login, start, confirm, code, allowReissue,
    failDelivery(value: boolean) { deliveryFails = value; } };
}

async function enrollmentState(userId: string) {
  return (await pool.query(`SELECT
    coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM user_totp_credentials t WHERE user_id=$1),'[]') AS credentials,
    coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM totp_activation_tokens t WHERE user_id=$1),'[]') AS authorizations,
    coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY jti) FROM admin_2fa_challenges t WHERE user_id=$1),'[]') AS challenges,
    coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM user_backup_codes t WHERE user_id=$1),'[]') AS codes,
    coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM audit_logs t WHERE target_user_id=$1),'[]') AS audit`, [userId])).rows[0];
}

test("ADMIN-12 R2 PostgreSQL falha na auditoria final reverte fisicamente a confirmação inteira", async t => {
  const r = await enrollmentRig(t);
  const grantId = await r.promote();
  assert.equal((await r.invite(grantId)).status, 202);
  const token = r.deliveries[0].token, login = await r.login();
  const setup = await r.start(login.body.tempToken, token);
  assert.equal(setup.status, 200);
  const before = await enrollmentState(r.holder.id);
  const suffix = randomUUID().replaceAll("-", "");
  const name = "admin12_fail_" + suffix;
  ownedObjects.add(name);
  let proofFailure: unknown;
  // Identificadores e UUID vêm exclusivamente desta fixture.
  try {
    await pool.query(`CREATE FUNCTION public."${name}"() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.target_user_id='${r.holder.id}'::uuid AND NEW.action='admin_totp_enrollment_confirmed'
      THEN RAISE EXCEPTION 'controlled enrollment failure'; END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER "${name}" BEFORE INSERT ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public."${name}"()`);
    const failed = await r.confirm(login.body.tempToken, token, await r.code(setup.body.secret));
    problem(failed, 500, "INTERNAL_SERVER_ERROR");
    assert.deepEqual(await enrollmentState(r.holder.id), before);
  } catch (error) { proofFailure = error; }
  const cleanupFailures: unknown[] = [];
  try {
    await finishDatabaseOperations();
    await pool.query(`DROP TRIGGER IF EXISTS "${name}" ON public.audit_logs`);
    await pool.query(`DROP FUNCTION IF EXISTS public."${name}"()`);
    ownedObjects.delete(name);
  } catch (error) { cleanupFailures.push(blockCleanup(error)); }
  if (cleanupFailures.length) throw new AggregateError([...(proofFailure === undefined ? [] : [proofFailure]), ...cleanupFailures],
    "Prova de rollback inconclusiva; objetos e fixtures preservados para inspeção.");
  if (proofFailure !== undefined) throw proofFailure;
  assert.equal((await r.confirm(login.body.tempToken, token, await r.code(setup.body.secret))).status, 200);
});

test("ADMIN-12 R2 PostgreSQL limite de emissões persiste após reemissão e nova instância", async t => {
  const r = await enrollmentRig(t), grantId = await r.promote();
  assert.equal((await r.invite(grantId)).status, 202);
  problem(await r.invite(grantId, true), 429, "TOTP_INVITATION_RATE_LIMITED");
  await pool.query(`UPDATE audit_logs SET occurred_at=clock_timestamp()-interval '10 seconds'
    WHERE target_user_id=$1 AND action='admin_totp_invitation_issued'`, [r.holder.id]);
  const freshService = new TotpEnrollmentService(app.get(DRIZZLE_DATABASE), pool, app.get(EMAIL_DELIVERY));
  await assert.rejects(freshService.invite({ userId: r.admin.id, sessionId: r.admin.sessionId }, grantId, true),
    error => error instanceof Error && "getStatus" in error && typeof error.getStatus === "function" && error.getStatus() === 429);
  // Apenas o instante das auditorias próprias avança para fora do cooldown.
  for (let count = 2; count <= 5; count++) {
    if (count === 2) {
      await pool.query(`UPDATE audit_logs SET occurred_at=clock_timestamp()-interval '2 minutes'
        WHERE target_user_id=$1 AND action='admin_totp_invitation_issued'`, [r.holder.id]);
    } else await r.allowReissue();
    assert.equal((await r.invite(grantId, true)).status, 202);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE target_user_id=$1 AND action='admin_totp_invitation_issued'",
      [r.holder.id])).rows[0].n, count);
  }
  await r.allowReissue();
  const restarted = new TotpEnrollmentService(app.get(DRIZZLE_DATABASE), pool, app.get(EMAIL_DELIVERY));
  await assert.rejects(restarted.invite({ userId: r.admin.id, sessionId: r.admin.sessionId }, grantId, true),
    error => error instanceof Error && "getStatus" in error && typeof error.getStatus === "function" && error.getStatus() === 429);
  const { rows: [pending] } = await pool.query("SELECT count(*)::int AS n FROM totp_activation_tokens WHERE user_id=$1 AND revoked_at IS NULL AND used_at IS NULL", [r.holder.id]);
  assert.equal(pending.n, 1);
  await pool.query(`UPDATE audit_logs SET occurred_at=clock_timestamp()-interval '61 minutes'
    WHERE target_user_id=$1 AND action='admin_totp_invitation_issued'`, [r.holder.id]);
  assert.equal((await r.invite(grantId, true)).status, 202);
});

for (const kind of ["setup", "code"] as const) {
  test(`ADMIN-12 R2 PostgreSQL limite de ${kind} persiste entre convites e instâncias`, async t => {
    const r = await enrollmentRig(t), grantId = await r.promote();
    assert.equal((await r.invite(grantId)).status, 202);
    let token = r.deliveries[0].token, login = await r.login();
    const setup = await r.start(login.body.tempToken, token);
    assert.equal(setup.status, 200);
    const action = kind === "setup" ? "admin_totp_enrollment_setup" : "admin_totp_enrollment_code_rejected";
    const attempt = () => kind === "setup" ? r.start(login.body.tempToken, token)
      : r.confirm(login.body.tempToken, token, "invalid");
    for (let count = kind === "setup" ? 2 : 1; count <= 5; count++) {
      const reply = await attempt();
      assert.equal(reply.status, kind === "setup" ? 200 : 400);
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE target_user_id=$1 AND action=$2",
        [r.holder.id, action])).rows[0].n, count);
    }
    problem(await attempt(), 429, "TOTP_ENROLLMENT_RATE_LIMITED");
    await r.allowReissue();
    assert.equal((await r.invite(grantId, true)).status, 202);
    token = r.deliveries[1].token;
    login = await r.login();
    if (kind === "code") assert.equal((await r.start(login.body.tempToken, token)).status, 200);
    const restarted = new TotpEnrollmentService(app.get(DRIZZLE_DATABASE), pool, app.get(EMAIL_DELIVERY));
    await assert.rejects(restarted.enroll({ tempToken: login.body.tempToken, activationToken: token,
      ...(kind === "code" ? { code: "invalid" } : {}) }),
    error => error instanceof Error && "getStatus" in error && typeof error.getStatus === "function" && error.getStatus() === 429);
    await pool.query(`UPDATE audit_logs SET occurred_at=clock_timestamp()-interval '16 minutes'
      WHERE target_user_id=$1 AND action=$2`, [r.holder.id, action]);
    assert.equal((await attempt()).status, kind === "setup" ? 200 : 400);
  });
}

test("ADMIN-12.B PostgreSQL promoção, convite, setup, confirmação e novo login preservam os três papéis", async t => {
  const r = await enrollmentRig(t);
  const ordinary = await r.login();
  assert.equal(ordinary.status, 200);
  assert.deepEqual([...ordinary.body.user.roles].sort(), ["participante", "staff"]);
  const grantId = await r.promote();
  problem(await r.http.get("/api/v1/auth/me").set("Authorization", `Bearer ${ordinary.body.accessToken}`), 401, "ADMIN_2FA_REQUIRED");
  const issued = await r.invite(grantId);
  assert.equal(issued.status, 202);
  assert.deepEqual(Object.keys(issued.body).sort(), ["accepted", "expiresAt"]);
  assert.equal(issued.headers["cache-control"], "no-store");
  assert.equal(r.deliveries.length, 1);
  const [{ token, email }] = r.deliveries;
  assert.equal(email, r.holder.email);
  const challenge = await r.login();
  assert.equal(challenge.body.twoFactorFlow, "enrollment");
  assert.equal(challenge.body.accessToken, undefined);
  assert.equal(challenge.body.refreshToken, undefined);
  const tempToken = challenge.body.tempToken as string;
  const setup = await r.start(tempToken, token);
  assert.equal(setup.status, 200);
  assert.equal(setup.headers["cache-control"], "no-store");
  assert.ok(setup.body.qrRows.length >= 21);
  assert.deepEqual((await r.start(tempToken, token)).body, setup.body);
  const secret = setup.body.secret as string;
  const confirmationCode = await r.code(secret);
  const responses = await simultaneousRoleRequests(() => [
    r.confirm(tempToken, token, confirmationCode).then(value => value),
    r.confirm(tempToken, token, confirmationCode).then(value => value),
  ], r.holder.id);
  assert.deepEqual(responses.map(result => result.status).sort(), [200, 403]);
  const receipt = responses.find(result => result.status === 200)!;
  assert.deepEqual(Object.keys(receipt.body).sort(), ["activated", "recoveryCodes"]);
  assert.equal(new Set(receipt.body.recoveryCodes).size, 10);
  assert.equal(receipt.headers["cache-control"], "no-store");
  const { rows: [evidence] } = await pool.query(`SELECT t.token_hash, t.admin_grant_id, t.purpose, t.used_at=c.consumed_at AS consumed,
    tc.last_totp_counter::text AS counter, tc.secret_encrypted,
    (SELECT count(*)::int FROM user_backup_codes WHERE user_id=t.user_id AND used_at IS NULL) AS backups
    FROM totp_activation_tokens t JOIN admin_2fa_challenges c ON c.jti=t.challenge_jti
    JOIN user_totp_credentials tc ON tc.user_id=t.user_id WHERE t.user_id=$1`, [r.holder.id]);
  assert.equal(evidence.token_hash, hashActivationToken(token));
  assert.equal(evidence.admin_grant_id, grantId);
  assert.equal(evidence.purpose, "admin_enrollment");
  assert.equal(evidence.consumed, true);
  assert.match(evidence.counter, /^\d+$/);
  assert.notEqual(evidence.secret_encrypted, secret);
  assert.equal(evidence.backups, 10);
  const next = await r.login();
  assert.equal(next.body.twoFactorFlow, "verify");
  const verify = (temp: string, code: string) => r.http.post("/api/v1/auth/2fa/verify").send({ tempToken: temp, code });
  problem(await verify(next.body.tempToken, confirmationCode), 401, "ADMIN_2FA_INVALID");
  const complete = await verify(next.body.tempToken, receipt.body.recoveryCodes[0]);
  assert.equal(complete.status, 200);
  const bearer = `Bearer ${complete.body.accessToken}`;
  const me = await r.http.get("/api/v1/auth/me").set("Authorization", bearer);
  assert.equal(me.status, 200);
  assert.deepEqual([...me.body.roles].sort(), ["admin", "participante", "staff"]);
  assert.equal((await r.http.get("/api/v1/admin/roles/admins").set("Authorization", bearer)).status, 200);
  problem(await r.invite(grantId, true), 409, "TOTP_ALREADY_ACTIVATED");
  const recoveryLogin = await r.login();
  assert.equal((await verify(recoveryLogin.body.tempToken, receipt.body.recoveryCodes[1])).status, 200);
  problem(await verify((await r.login()).body.tempToken, receipt.body.recoveryCodes[1]), 401, "ADMIN_2FA_INVALID");
  assert.equal((await revoke(r.admin, grantId)).status, 200);
  assert.equal((await pool.query("SELECT is_verified FROM user_totp_credentials WHERE user_id=$1", [r.holder.id])).rows[0].is_verified, true);
  assert.deepEqual([...(await r.login()).body.user.roles].sort(), ["participante", "staff"]);
  const regranted = await r.promote();
  assert.notEqual(regranted, grantId);
  const returning = await r.login();
  assert.equal(returning.body.twoFactorFlow, "verify");
  const restored = await verify(returning.body.tempToken, await r.code(secret, 30_000));
  assert.equal(restored.status, 200);
  const restoredBearer = `Bearer ${restored.body.accessToken}`;
  assert.equal((await r.http.get("/api/v1/auth/me").set("Authorization", restoredBearer)).status, 200);
  assert.equal((await r.http.get("/api/v1/admin/roles/admins").set("Authorization", restoredBearer)).status, 200);
  problem(await r.start(returning.body.tempToken, token), 403, "TOTP_ENROLLMENT_INVALID");
  assert.equal((await pool.query("SELECT count(*)::int AS count FROM totp_activation_tokens WHERE user_id=$1 AND used_at IS NULL AND revoked_at IS NULL",
    [r.holder.id])).rows[0].count, 0);
});

test("ADMIN-12.B PostgreSQL reemissão concorrente, entrega inconclusiva e desafio substituído", async t => {
  const r = await enrollmentRig(t);
  const grantId = await r.promote();
  r.failDelivery(true);
  problem(await r.invite(grantId), 503, "TOTP_INVITATION_DELIVERY_UNCONFIRMED");
  assert.equal(r.deliveries.length, 0);
  problem(await r.invite(grantId), 409, "TOTP_INVITATION_PENDING");
  problem(await r.invite(grantId, true), 429, "TOTP_INVITATION_RATE_LIMITED");
  await r.allowReissue();
  r.failDelivery(false);
  const sends = await simultaneousRoleRequests(() => [
    r.invite(grantId, true).then(value => value), r.invite(grantId, true).then(value => value),
  ]);
  assert.deepEqual(sends.map(value => value.status).sort(), [202, 429]);
  assert.equal(r.deliveries.length, 1);
  const token = r.deliveries[0].token;
  const first = await r.login(), replacement = await r.login();
  const other = await account();
  assert.equal((await grant(r.admin, { role: "admin", email: other.email })).status, 201);
  await pool.query("UPDATE users SET password_hash=$2 WHERE id=$1", [other.id, await argon2.hash(enrollmentPassword)]);
  const foreign = await r.http.post("/api/v1/auth/login").send({ email: other.email, password: enrollmentPassword });
  assert.equal(foreign.body.twoFactorFlow, "enrollment");
  problem(await r.start(foreign.body.tempToken, token), 403, "TOTP_ENROLLMENT_INVALID");
  problem(await r.start(first.body.tempToken, token), 403, "TOTP_ENROLLMENT_INVALID");
  const setup = await r.start(replacement.body.tempToken, token);
  assert.equal(setup.status, 200);
  const newer = await r.login();
  problem(await r.start(newer.body.tempToken, token), 403, "TOTP_ENROLLMENT_INVALID");
  problem(await r.confirm(newer.body.tempToken, token, await r.code(setup.body.secret)), 403, "TOTP_ENROLLMENT_INVALID");
});

test("ADMIN-12.B PostgreSQL revogação no setup invalida convite mesmo após nova concessão", async t => {
  const r = await enrollmentRig(t);
  const grantId = await r.promote();
  assert.equal((await r.invite(grantId)).status, 202);
  const token = r.deliveries[0].token;
  const login = await r.login();
  const setup = await r.start(login.body.tempToken, token);
  assert.equal(setup.status, 200);
  // Este desafio nasceu durante a concessão antiga, depois do setup anterior.
  // Ele continua íntegro e vigente até a rejeição temporal abaixo.
  const temporal = await r.login();
  const { verifyTotpChallengeSignature } = await import("../../src/auth/totp-challenge");
  const claims = verifyTotpChallengeSignature(temporal.body.tempToken)!;
  assert.equal((await revoke(r.admin, grantId)).status, 200);
  problem(await r.confirm(login.body.tempToken, token, await r.code(setup.body.secret)), 403, "TOTP_ENROLLMENT_INVALID");
  const nextGrant = await r.promote();
  assert.notEqual(nextGrant, grantId);
  await r.allowReissue();
  assert.equal((await r.invite(nextGrant)).status, 202);
  const freshToken = r.deliveries[1].token;
  const { rows: [temporalProof] } = await pool.query(`SELECT c.consumed_at IS NULL AS unused,c.invalidated_at IS NULL AS valid,
    c.expires_at>clock_timestamp() AS unexpired,c.created_at<r.granted_at AS predates
    FROM admin_2fa_challenges c CROSS JOIN user_roles r WHERE c.jti=$1 AND r.id=$2`, [claims.jti, nextGrant]);
  assert.deepEqual(temporalProof, { unused: true, valid: true, unexpired: true, predates: true });
  problem(await r.start(temporal.body.tempToken, freshToken), 403, "TOTP_ENROLLMENT_INVALID");
  const newLogin = await r.login();
  problem(await r.start(newLogin.body.tempToken, token), 403, "TOTP_ENROLLMENT_INVALID");
  const { rows: [record] } = await pool.query("SELECT count(*)::int AS count FROM user_backup_codes WHERE user_id=$1", [r.holder.id]);
  assert.equal(record.count, 0);
  const positive = await r.start(newLogin.body.tempToken, freshToken);
  assert.equal(positive.status, 200);
  assert.equal((await r.confirm(newLogin.body.tempToken, freshToken, await r.code(positive.body.secret))).status, 200);
});

for (const transition of ["expiração", "revogação"] as const) {
test(`ADMIN-12.B PostgreSQL revalida ${transition} depois da espera por lock, sem ativação parcial`, async t => {
  const r = await enrollmentRig(t);
  const grantId = await r.promote();
  assert.equal((await r.invite(grantId)).status, 202);
  const token = r.deliveries[0].token;
  const { body: login } = await r.login();
  const setup = await r.start(login.tempToken, token);
  assert.equal(setup.status, 200);
  const code = await r.code(setup.body.secret);
  const blocker = await pool.connect();
  let pending: Promise<supertest.Response> | undefined;
  let discard = false;
  const failures: unknown[] = [];
  try {
    await blocker.query("BEGIN");
    await blocker.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [r.holder.id]);
    const { rows: [backend] } = await blocker.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
    pending = Promise.resolve(r.confirm(login.tempToken, token, code));
    void pending.catch(() => undefined);
    let blocked = false;
    const deadline = Date.now() + barrierWindowMs;
    while (Date.now() < deadline && !blocked) {
      const { rows } = await pool.query(`SELECT pid FROM pg_stat_activity
        WHERE $1::int=ANY(pg_blocking_pids(pid)) AND query LIKE '%email_verified_at IS NOT NULL FOR UPDATE%'`, [backend.pid]);
      blocked = rows.length === 1;
      if (!blocked) await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.equal(blocked, true);
    if (transition === "expiração") {
      await blocker.query(`UPDATE totp_activation_tokens SET expires_at=clock_timestamp()-interval '1 second'
        WHERE admin_grant_id=$1`, [grantId]);
    } else {
      // O lock do titular representa a decisão de revogação enquanto a confirmação aguarda.
      await blocker.query("UPDATE user_roles SET revoked_at=clock_timestamp(),revoked_by=$2 WHERE id=$1", [grantId, r.admin.id]);
    }
    await blocker.query("COMMIT");
    const result = await pending;
    assert.equal(result.status, 403);
    assert.equal(result.body.code, "TOTP_ENROLLMENT_INVALID");
    const { rows: [record] } = await pool.query(`SELECT tc.is_verified,t.used_at,
      (SELECT count(*)::int FROM user_backup_codes WHERE user_id=tc.user_id) AS codes,
      (SELECT count(*)::int FROM audit_logs WHERE target_user_id=tc.user_id AND action='admin_totp_enrollment_confirmed') AS confirms
      FROM user_totp_credentials tc JOIN totp_activation_tokens t ON tc.user_id=t.user_id WHERE tc.user_id=$1`, [r.holder.id]);
    assert.deepEqual(record, { is_verified: false, used_at: null, codes: 0, confirms: 0 });
  } catch (error) { failures.push(error); }
  finally {
    try { await blocker.query("ROLLBACK"); }
    catch (error) {
      discard = true;
      failures.push(new Error("Rollback da barreira de enrollment falhou.", { cause: error }));
      blockCleanup(error);
    }
    finally { blocker.release(discard); if (pending) await Promise.allSettled([pending]); }
  }
  if (failures.length) throw new AggregateError(failures, "Falha na prova da barreira de enrollment.");
});
}

test("ADMIN-06 PostgreSQL lista apenas vínculos ativos do evento, inclusive contas inelegíveis", async () => {
  const admin = await account({ admin: true }), targetEvent = await event(), otherEvent = await event();
  const active = await account({ staffEventId: targetEvent });
  const unverified = await account({ staffEventId: targetEvent, verified: false });
  const inactive = await account({ staffEventId: targetEvent, active: false });
  const removed = await account({ staffEventId: targetEvent });
  const unrelatedStaff = await account({ staffEventId: otherEvent });
  const participant = await account();
  assert.equal((await revoke(admin, removed.staffRoleIds[0])).status, 200);

  const response = await staffList(admin, targetEvent);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.headers["cache-control"], "no-store");
  assert.equal(response.body.eventId, targetEvent);
  assert.deepEqual(response.body.items.map((item: { grantId: string }) => item.grantId),
    [active, unverified, inactive].map(user => user.staffRoleIds[0]));
  for (const [index, user] of [active, unverified, inactive].entries()) {
    const member = response.body.items[index];
    assert.ok(Number.isFinite(Date.parse(member.grantedAt)));
    assert.deepEqual(member, { grantId: user.staffRoleIds[0], userId: user.id, name: "T6.1-D fixture",
      email: user.email, grantedAt: member.grantedAt, eligible: index === 0 });
  }
  assert.equal((await revoke(admin, unverified.staffRoleIds[0])).status, 200);
  const afterRevoke = await staffList(admin, targetEvent);
  assert.equal(afterRevoke.status, 200);
  assert.deepEqual(afterRevoke.body.items.map((item: { grantId: string }) => item.grantId),
    [active.staffRoleIds[0], inactive.staffRoleIds[0]]);
  problem(await staffList(admin, randomUUID()), 404, "RESOURCE_NOT_FOUND");
  problem(await staffList(participant, targetEvent), 403, "ADMIN_REQUIRED");
  problem(await staffList(unrelatedStaff, targetEvent), 403, "ADMIN_REQUIRED");
  problem(await staffList(await account({ admin: true, admin2fa: false }), targetEvent), 401, "ADMIN_2FA_REQUIRED");
});

test("ADMIN-06 PostgreSQL GET Staff reflete concessão e revogação pelos endpoints reais", async () => {
  const admin = await account({ admin: true }), target = await account(), eventId = await event();
  const created = await grant(admin, { role: "staff", email: target.email, eventId });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const grantId = created.body.grant.id;

  const listed = await staffList(admin, eventId);
  assert.equal(listed.status, 200, JSON.stringify(listed.body));
  const [member] = listed.body.items;
  assert.equal(new Date(member.grantedAt).toISOString(), created.body.grant.grantedAt);
  assert.deepEqual(listed.body, { eventId, items: [{ grantId, userId: target.id, name: "T6.1-D fixture",
    email: target.email, grantedAt: member.grantedAt, eligible: true }] });

  const revoked = await revoke(admin, member.grantId);
  assert.equal(revoked.status, 200, JSON.stringify(revoked.body));
  assert.equal(revoked.body.grant.id, grantId);
  const afterRevoke = await staffList(admin, eventId);
  assert.equal(afterRevoke.status, 200, JSON.stringify(afterRevoke.body));
  assert.deepEqual(afterRevoke.body, { eventId, items: [] });
});

test("ADMIN-06 PostgreSQL GET Staff distingue equipe vazia de evento inexistente", async () => {
  const admin = await account({ admin: true }), eventId = await event();
  const response = await staffList(admin, eventId);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.headers["cache-control"], "no-store");
  assert.deepEqual(response.body, { eventId, items: [] });
  problem(await staffList(admin, randomUUID()), 404, "RESOURCE_NOT_FOUND");
});

test("ADMIN-06 PostgreSQL GET Staff desempata concessões de mesmo instante pelo UUID", async () => {
  const admin = await account({ admin: true }), eventId = await event();
  const first = await account(), second = await account();
  const [lowerId, higherId] = [randomUUID(), randomUUID()].sort();
  const grantedAt = "2026-01-02T03:04:05.123456Z";
  await pool.query(`INSERT INTO user_roles(id,user_id,role,event_id,granted_by,granted_at)
    VALUES($1,$2,'staff',$3,$4,$5::timestamptz), ($6,$7,'staff',$3,$4,$5::timestamptz)`,
  [higherId, first.id, eventId, admin.id, grantedAt, lowerId, second.id]);

  const response = await staffList(admin, eventId);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.eventId, eventId);
  assert.deepEqual(response.body.items.map((item: { grantId: string; grantedAt: string }) => [item.grantId, item.grantedAt]),
    [[lowerId, grantedAt], [higherId, grantedAt]]);
});

test("ADMIN-06 PostgreSQL GET Staff recupera a concessão em uma nova instância Nest", async () => {
  const admin = await account({ admin: true }), target = await account(), eventId = await event();
  const created = await grant(admin, { role: "staff", email: target.email, eventId });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const original = await staffList(admin, eventId);
  assert.equal(original.status, 200, JSON.stringify(original.body));
  assert.equal(original.body.eventId, eventId);
  assert.deepEqual(original.body.items.map((item: { grantId: string }) => item.grantId), [created.body.grant.id]);

  const { AppModule } = await import("../../src/app.module");
  const { POSTGRES_POOL } = await import("../../src/database/database.module");
  const freshApp = await NestFactory.create(AppModule, { logger: false });
  try {
    observeHandlers(freshApp);
    freshApp.setGlobalPrefix("api/v1");
    await freshApp.listen(0, "127.0.0.1");
    assert.notEqual(freshApp.get(POSTGRES_POOL), app.get(POSTGRES_POOL));
    const response = await staffList(admin, eventId, freshApp);
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.deepEqual(response.body, original.body);
  } finally {
    try { await finishDatabaseOperations(); }
    finally { freshApp.getHttpServer().closeAllConnections(); await freshApp.close(); }
  }
});

test("ADMIN-06 PostgreSQL GET Staff recusa Admin sem e-mail verificado sem revelar a existência do evento", async () => {
  const admin = await account({ admin: true, verified: false }), eventId = await event();
  await account({ staffEventId: eventId });
  const existing = await staffList(admin, eventId);
  const absent = await staffList(admin, randomUUID());
  problem(existing, 403, "ADMIN_EMAIL_UNVERIFIED");
  problem(absent, 403, "ADMIN_EMAIL_UNVERIFIED");
  assert.deepEqual(existing.body, absent.body);
});

test("ADMIN-06 PostgreSQL GET Staff recupera 80 vínculos persistidos e limpa as fixtures", async t => {
  const admin = await account({ admin: true }), eventId = await event(), otherEventId = await event();
  await account({ staffEventId: otherEventId });
  const expected = new Map<string, Account>();
  for (let i = 0; i < 80; i++) {
    const member = await account({ staffEventId: eventId });
    expected.set(member.staffRoleIds[0], member);
  }
  assert.equal(expected.size, 80);

  const startedAt = performance.now();
  const response = await staffList(admin, eventId);
  t.diagnostic(`GET Staff com 80 vínculos: ${(performance.now() - startedAt).toFixed(1)} ms no executor local.`);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.headers["cache-control"], "no-store");
  assert.deepEqual(Object.keys(response.body).sort(), ["eventId", "items"]);
  assert.equal(response.body.eventId, eventId);
  assert.ok(Array.isArray(response.body.items));
  assert.equal(response.body.items.length, 80);
  for (const item of response.body.items) {
    const member = expected.get(item.grantId);
    assert.ok(member, `Vínculo inesperado ou duplicado: ${item.grantId}`);
    assert.match(item.grantedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/);
    assert.ok(Number.isFinite(Date.parse(item.grantedAt)));
    assert.deepEqual(item, { grantId: member.staffRoleIds[0], userId: member.id, name: "T6.1-D fixture",
      email: member.email, grantedAt: item.grantedAt, eligible: true });
    expected.delete(item.grantId);
  }
  assert.equal(expected.size, 0);

  const users = [...ownedUsers], events = [...ownedEvents];
  await cleanupOwnedFixtures();
  const residue = await pool.query(`SELECT
    EXISTS (SELECT 1 FROM users WHERE id=ANY($1::uuid[])) AS users,
    EXISTS (SELECT 1 FROM user_roles WHERE user_id=ANY($1::uuid[]) OR event_id=ANY($2::uuid[])) AS roles,
    EXISTS (SELECT 1 FROM sessions WHERE user_id=ANY($1::uuid[])) AS sessions,
    EXISTS (SELECT 1 FROM events WHERE id=ANY($2::uuid[])) AS events`, [users, events]);
  assert.deepEqual(residue.rows, [{ users: false, roles: false, sessions: false, events: false }]);
});

test("T6.1-D PostgreSQL concede Admin global com email normalizado sem remover papel participante", async () => {
  const admin = await account({ admin: true }), target = await account();
  const sessionsBefore = (await pool.query("SELECT * FROM sessions WHERE user_id=$1 ORDER BY id", [target.id])).rows;
  const response = await grant(admin, { role: "admin", email: ` ${target.email.toUpperCase()} ` });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  assert.equal(response.body.grant.role, "admin"); assert.equal(response.body.grant.eventId, null);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_roles WHERE user_id=$1 AND role='participante' AND revoked_at IS NULL", [target.id])).rows[0].n, 1);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_totp_credentials WHERE user_id=$1", [target.id])).rows[0].n, 0);
  assert.deepEqual((await pool.query("SELECT * FROM sessions WHERE user_id=$1 ORDER BY id", [target.id])).rows, sessionsBefore);
});

test("T6.1-D PostgreSQL concede Staff ao evento e registra autor e instante na mesma operação", async () => {
  const admin = await account({ admin: true }), target = await account(), eventId = await event();
  const response = await grant(admin, { role: "staff", email: target.email, eventId });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  const stored = await pool.query(`SELECT r.granted_by=r2.user_id AS actor_ok,r.granted_at=a.occurred_at AS same_time,
      a.target_user_id=r.user_id AND a.event_id=r.event_id AS target_ok,a.action,a.metadata
    FROM user_roles r JOIN user_roles r2 ON r2.user_id=$2 AND r2.role='admin' AND r2.revoked_at IS NULL
    JOIN audit_logs a ON a.actor_user_id=r.granted_by AND a.target_user_id=r.user_id AND a.event_id=r.event_id AND a.action='admin_role_granted'
    WHERE r.id=$1`, [response.body.grant.id, admin.id]);
  assert.equal(stored.rowCount, 1); assert.equal(stored.rows[0].actor_ok, true); assert.equal(stored.rows[0].same_time, true); assert.equal(stored.rows[0].target_ok, true);
  assert.deepEqual(stored.rows[0].metadata, { grantId: response.body.grant.id, role: "staff" });
});

test("T6.1-D PostgreSQL recusa destinatário inexistente", async () => {
  problem(await grant(await account({ admin: true }), { role: "admin", email: `${randomUUID()}@example.test` }), 404, "RESOURCE_NOT_FOUND");
});
test("T6.1-D PostgreSQL recusa conta destinatária inativa", async () => {
  const admin = await account({ admin: true }), target = await account({ active: false });
  problem(await grant(admin, { role: "admin", email: target.email }), 422, "ROLE_TARGET_INELIGIBLE");
});
test("T6.1-D PostgreSQL recusa e-mail destinatário não verificado", async () => {
  const admin = await account({ admin: true }), target = await account({ verified: false });
  problem(await grant(admin, { role: "staff", email: target.email, eventId: await event() }), 422, "ROLE_TARGET_INELIGIBLE");
});
test("T6.1-D PostgreSQL recusa evento inexistente sem gravar concessão", async () => {
  const admin = await account({ admin: true }), target = await account(), eventId = randomUUID();
  problem(await grant(admin, { role: "staff", email: target.email, eventId }), 404, "RESOURCE_NOT_FOUND");
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_roles WHERE user_id=$1 AND role='staff'", [target.id])).rows[0].n, 0);
});
test("T6.1-D PostgreSQL rejeita payload, escopo e campos extras inválidos", async () => {
  const admin = await account({ admin: true }), eventId = await event();
  for (const body of [{ role: "admin", email: "person@example.test", eventId }, { role: "staff", email: "person@example.test" },
    { role: "participante", email: "person@example.test" }, { role: "staff", email: "person@example.test", eventId, grantedBy: admin.id }]) {
    assert.equal((await grant(admin, body)).status, 400);
  }
});
test("T6.1-D PostgreSQL exige Admin global e recusa Staff", async () => {
  const eventId = await event(), staff = await account({ staffEventId: eventId }), target = await account();
  problem(await grant(staff, { role: "admin", email: target.email }), 403, "ADMIN_REQUIRED");
});
test("T6.1-D PostgreSQL exige autenticação", async () => {
  problem(await send(undefined, "/admin/roles/grant", { role: "admin", email: "person@example.test" }), 401, "MISSING_ACCESS_TOKEN");
});
test("T6.1-D PostgreSQL exige segundo fator persistido na sessão Admin", async () => {
  const admin = await account({ admin: true, admin2fa: false }), target = await account();
  problem(await grant(admin, { role: "admin", email: target.email }), 401, "ADMIN_2FA_REQUIRED");
});
test("T6.1-D PostgreSQL revalida sessão revogada", async () => {
  const admin = await account({ admin: true }), target = await account();
  await pool.query("UPDATE sessions SET revoked_at=clock_timestamp() WHERE id=$1", [admin.sessionId]);
  problem(await grant(admin, { role: "admin", email: target.email }), 401, "SESSION_REVOKED");
});
test("T6.1-D PostgreSQL revalida sessão expirada", async () => {
  const admin = await account({ admin: true }), target = await account();
  await pool.query("UPDATE sessions SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1", [admin.sessionId]);
  problem(await grant(admin, { role: "admin", email: target.email }), 401, "SESSION_EXPIRED");
});
test("T6.1-D PostgreSQL revalida conta Admin inativa", async () => {
  const admin = await account({ admin: true }), target = await account();
  await pool.query("UPDATE users SET is_active=false WHERE id=$1", [admin.id]);
  problem(await grant(admin, { role: "admin", email: target.email }), 401, "ACCOUNT_DEACTIVATED");
});
test("T6.1-D PostgreSQL revalida e-mail do ator Admin", async () => {
  const admin = await account({ admin: true }), target = await account();
  await pool.query("UPDATE users SET email_verified_at=NULL WHERE id=$1", [admin.id]);
  problem(await grant(admin, { role: "admin", email: target.email }), 403, "ADMIN_EMAIL_UNVERIFIED");
});
test("T6.1-D PostgreSQL evita concessão duplicada", async () => {
  const admin = await account({ admin: true }), target = await account();
  const body = { role: "admin", email: target.email };
  assert.equal((await grant(admin, body)).status, 201); problem(await grant(admin, body), 409, "ROLE_ALREADY_GRANTED");
});
test("T6.1-D PostgreSQL replay não duplica papel nem auditoria", async () => {
  const admin = await account({ admin: true }), target = await account(), key = randomUUID(), body = { role: "admin", email: target.email };
  const first = await grant(admin, body, key), second = await grant(admin, body, key);
  assert.equal(first.status, 201); assert.deepEqual(second.body, first.body);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_roles WHERE user_id=$1 AND role='admin' AND revoked_at IS NULL", [target.id])).rows[0].n, 1);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE action='admin_role_granted' AND target_user_id=$1", [target.id])).rows[0].n, 1);
});
test("T6.1-D PostgreSQL concessões simultâneas com a mesma chave têm um único efeito", async () => {
  const admin = await account({ admin: true }), target = await account(), key = randomUUID();
  const body = { role: "admin", email: target.email };
  const responses = await simultaneousRoleRequests(() => [
    Promise.resolve(grant(admin, body, key).timeout(httpTimeout)),
    Promise.resolve(grant(admin, body, key).timeout(httpTimeout)),
  ]);
  for (const response of responses) assert.equal(response.status, 201, JSON.stringify(response.body));
  assert.deepEqual(responses[0].body, responses[1].body);
  const grantId = responses[0].body.grant.id;
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM user_roles
    WHERE user_id=$1 AND role='admin' AND event_id IS NULL AND revoked_at IS NULL AND id=$2`, [target.id, grantId])).rows[0].n, 1);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_roles WHERE user_id=$1 AND role='admin'", [target.id])).rows[0].n, 1);
  const audits = await pool.query<{ n: number; linked: boolean }>(`SELECT count(*)::int AS n,
    bool_and(metadata->>'grantId'=$2) AS linked FROM audit_logs
    WHERE action='admin_role_granted' AND target_user_id=$1`, [target.id, grantId]);
  assert.equal(audits.rows[0].n, 1); assert.equal(audits.rows[0].linked, true);
  const intents = await pool.query<{ n: number; completed: boolean }>(`SELECT count(*)::int AS n,
    bool_and(status='completed' AND result_reference=$3) AS completed FROM idempotency_operations
    WHERE actor_user_id=$1 AND operation='admin_grant_role' AND idempotency_key=$2`, [admin.id, key, grantId]);
  assert.equal(intents.rows[0].n, 1); assert.equal(intents.rows[0].completed, true);
});

test("T6.1-D PostgreSQL falha após SQL atômico de concessão/auditoria faz rollback integral e permite retry", async () => {
  const admin = await account({ admin: true }), target = await account(), key = randomUUID();
  const { DRIZZLE_DATABASE } = await import("../../src/database/database.module");
  const { AdminRoleManagementService } = await import("../../src/auth/admin-role-management.service");
  const database = app.get(DRIZZLE_DATABASE) as NodePgDatabase<typeof schema>;
  const transaction = database.transaction.bind(database);
  const faulted = new Proxy(database, {
    get(targetDatabase, property, receiver) {
      if (property === "transaction") {
        return (work: (tx: unknown) => Promise<unknown>, config?: unknown) => transaction(async tx => {
          const wrapped = new Proxy(tx, {
            get(targetTx, txProperty, txReceiver) {
              if (txProperty === "execute") return async (statement: SQL) => {
                const result = await targetTx.execute(statement);
                if (new PgDialect().sqlToQuery(statement).sql.includes("admin_role_granted")) {
                  throw new Error("injected failure after role and audit SQL");
                }
                return result;
              };
              const value = Reflect.get(targetTx, txProperty, txReceiver);
              return typeof value === "function" ? value.bind(targetTx) : value;
            },
          });
          return work(wrapped);
        }, config as never);
      }
      const value = Reflect.get(targetDatabase, property, receiver);
      return typeof value === "function" ? value.bind(targetDatabase) : value;
    },
  }) as unknown as NodePgDatabase<typeof schema>;
  const service = new AdminRoleManagementService(faulted);
  await assert.rejects(service.grant({ userId: admin.id, sessionId: admin.sessionId,
    body: { role: "admin", email: target.email }, idempotencyKey: key, expiresAt: new Date(Date.now() + 60_000) }),
  /injected failure/);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_roles WHERE user_id=$1 AND role='admin'", [target.id])).rows[0].n, 0);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE action='admin_role_granted' AND target_user_id=$1", [target.id])).rows[0].n, 0);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM idempotency_operations WHERE actor_user_id=$1 AND idempotency_key=$2", [admin.id, key])).rows[0].n, 0);
  assert.equal((await grant(admin, { role: "admin", email: target.email }, key)).status, 201);
});

test("T6.1-D PostgreSQL resposta incerta após COMMIT é recuperada pelo replay idempotente", async () => {
  const admin = await account({ admin: true }), target = await account(), key = randomUUID();
  const { DRIZZLE_DATABASE } = await import("../../src/database/database.module");
  const { AdminRoleManagementService } = await import("../../src/auth/admin-role-management.service");
  const database = app.get(DRIZZLE_DATABASE) as NodePgDatabase<typeof schema>;
  const committedThenLost = new Proxy(database, {
    get(targetDatabase, property, receiver) {
      if (property === "transaction") {
        const run = Reflect.get(targetDatabase, property, targetDatabase).bind(targetDatabase) as (...args: unknown[]) => Promise<unknown>;
        return (...args: unknown[]) => run(...args).then(() => { throw new Error("injected lost COMMIT acknowledgement"); });
      }
      const value = Reflect.get(targetDatabase, property, receiver);
      return typeof value === "function" ? value.bind(targetDatabase) : value;
    },
  }) as unknown as NodePgDatabase<typeof schema>;
  const service = new AdminRoleManagementService(committedThenLost);
  await assert.rejects(service.grant({ userId: admin.id, sessionId: admin.sessionId,
    body: { role: "admin", email: target.email }, idempotencyKey: key, expiresAt: new Date(Date.now() + 60_000) }), /lost COMMIT acknowledgement/);
  const stored = await pool.query(`SELECT r.id,a.id AS audit_id,i.id AS intent_id FROM user_roles r
    JOIN audit_logs a ON a.action='admin_role_granted' AND a.target_user_id=r.user_id
    JOIN idempotency_operations i ON i.actor_user_id=$2 AND i.operation='admin_grant_role' AND i.idempotency_key=$3
    WHERE r.user_id=$1 AND r.role='admin' AND r.revoked_at IS NULL`, [target.id, admin.id, key]);
  assert.equal(stored.rowCount, 1);
  const replay = await grant(admin, { role: "admin", email: target.email }, key);
  assert.equal(replay.status, 201); assert.equal(replay.body.grant.id, stored.rows[0].id);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE action='admin_role_granted' AND target_user_id=$1", [target.id])).rows[0].n, 1);
});

test("T6.1-D PostgreSQL falha no limite transacional antes de COMMIT reverte todas as escritas", async () => {
  const admin = await account({ admin: true }), target = await account(), key = randomUUID();
  const { DRIZZLE_DATABASE } = await import("../../src/database/database.module");
  const { AdminRoleManagementService } = await import("../../src/auth/admin-role-management.service");
  const database = app.get(DRIZZLE_DATABASE) as NodePgDatabase<typeof schema>;
  const transaction = database.transaction.bind(database);
  const failingBeforeCommit = new Proxy(database, {
    get(databaseTarget, property, receiver) {
      if (property === "transaction") return (work: (tx: unknown) => Promise<unknown>, config?: unknown) => transaction(async tx => {
        await work(tx);
        throw new Error("injected failure before COMMIT");
      }, config as never);
      const value = Reflect.get(databaseTarget, property, receiver);
      return typeof value === "function" ? value.bind(databaseTarget) : value;
    },
  }) as unknown as NodePgDatabase<typeof schema>;
  const service = new AdminRoleManagementService(failingBeforeCommit);
  await assert.rejects(service.grant({ userId: admin.id, sessionId: admin.sessionId, body: { role: "admin", email: target.email },
    idempotencyKey: key, expiresAt: new Date(Date.now() + 60_000) }), /failure before COMMIT/);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_roles WHERE user_id=$1 AND role='admin'", [target.id])).rows[0].n, 0);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE target_user_id=$1", [target.id])).rows[0].n, 0);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM idempotency_operations WHERE actor_user_id=$1 AND idempotency_key=$2", [admin.id, key])).rows[0].n, 0);
  assert.equal((await grant(admin, { role: "admin", email: target.email }, key)).status, 201);
});

for (const operation of ["grant", "revoke"] as const) {
  for (const fault of ["audit", "sql-after-write"] as const) {
    test(`T6.1-D PostgreSQL ${operation}: erro PostgreSQL real em ${fault} reverte papel, auditoria e intenção e permite retry`, async () => {
      const admin = await account({ admin: true }), target = await account(), eventId = await event(), key = randomUUID();
      const body = { role: "staff" as const, email: target.email, eventId };
      const previous = operation === "revoke" ? await grant(admin, body) : undefined;
      if (previous) assert.equal(previous.status, 201);
      const { DRIZZLE_DATABASE } = await import("../../src/database/database.module");
      const { AdminRoleManagementService } = await import("../../src/auth/admin-role-management.service");
      const database = app.get(DRIZZLE_DATABASE) as NodePgDatabase<typeof schema>;
      const transaction = database.transaction.bind(database);
      const instrumented = new Proxy(database, {
        get(databaseTarget, property, receiver) {
          if (property === "transaction") return (work: (tx: unknown) => Promise<unknown>, config?: unknown) => transaction(async tx => {
            const wrapped = new Proxy(tx, {
              get(txTarget, txProperty, txReceiver) {
                if (txProperty === "execute") return async (statement: SQL) => {
                  const query = new PgDialect().sqlToQuery(statement);
                  const action = operation === "grant" ? "admin_role_granted" : "admin_role_revoked";
                  if (!query.sql.includes(action)) return txTarget.execute(statement);
                  if (fault === "audit") {
                    // Mantém o CTE real de papel e seus parâmetros; apenas o id obrigatório da auditoria vira NULL.
                    // O INSERT/UPDATE de papel alimenta a auditoria, cuja constraint provoca 23502 e rollback.
                    const invalidAudit = query.sql.replace(/(INSERT INTO audit_logs[\s\S]*?SELECT )\$\d+::uuid/, "$1NULL::uuid");
                    assert.notEqual(invalidAudit, query.sql, "A instrumentação deve interceptar o INSERT de auditoria real.");
                    const chunks = invalidAudit.split(/(\$\d+)/).map(chunk => /^\$\d+$/.test(chunk)
                      ? sql`${query.params[Number(chunk.slice(1)) - 1]}` : sql.raw(chunk));
                    return txTarget.execute(sql.join(chunks, sql.raw("")));
                  }
                  const result = await txTarget.execute(statement);
                  await txTarget.execute(sql`SELECT 1 / 0`);
                  return result;
                };
                const value = Reflect.get(txTarget, txProperty, txReceiver);
                return typeof value === "function" ? value.bind(txTarget) : value;
              },
            });
            return work(wrapped);
          }, config as never);
          const value = Reflect.get(databaseTarget, property, receiver);
          return typeof value === "function" ? value.bind(databaseTarget) : value;
        },
      }) as unknown as NodePgDatabase<typeof schema>;
      const service = new AdminRoleManagementService(instrumented);
      const actorInput = { userId: admin.id, sessionId: admin.sessionId, idempotencyKey: key, expiresAt: new Date(Date.now() + 60_000) };
      const mutation = operation === "grant" ? service.grant({ ...actorInput, body }) : service.revoke({ ...actorInput, grantId: previous!.body.grant.id });
      await assert.rejects(mutation, (error: unknown) => {
        let current = error;
        while (current && typeof current === "object") {
          if ("code" in current && current.code === (fault === "audit" ? "23502" : "22012")) return true;
          current = "cause" in current ? current.cause : undefined;
        }
        return false;
      });
      const roles = await pool.query("SELECT revoked_at FROM user_roles WHERE user_id=$1 AND role='staff' AND event_id=$2", [target.id, eventId]);
      assert.equal(roles.rowCount, operation === "grant" ? 0 : 1);
      if (operation === "revoke") assert.equal(roles.rows[0].revoked_at, null);
      const action = operation === "grant" ? "admin_role_granted" : "admin_role_revoked";
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE action=$1 AND target_user_id=$2", [action, target.id])).rows[0].n, 0);
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM idempotency_operations WHERE actor_user_id=$1 AND idempotency_key=$2", [admin.id, key])).rows[0].n, 0);
      const retry = operation === "grant" ? await grant(admin, body, key) : await revoke(admin, previous!.body.grant.id, key);
      assert.equal(retry.status, operation === "grant" ? 201 : 200);
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE action=$1 AND target_user_id=$2", [action, target.id])).rows[0].n, 1);
    });
  }
}
test("T6.1-D PostgreSQL conflito de chave idempotente não aplica outra operação", async () => {
  const admin = await account({ admin: true }), first = await account(), second = await account(), key = randomUUID();
  assert.equal((await grant(admin, { role: "admin", email: first.email }, key)).status, 201);
  problem(await grant(admin, { role: "admin", email: second.email }, key), 409, "IDEMPOTENCY_KEY_REUSED");
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_roles WHERE user_id=$1 AND role='admin' AND revoked_at IS NULL", [second.id])).rows[0].n, 0);
});
test("T6.1-D PostgreSQL serializa concessões concorrentes iguais", async () => {
  const admin = await account({ admin: true }), target = await account(), body = { role: "admin", email: target.email };
  const responses = await Promise.all([grant(admin, body), grant(admin, body)]);
  assert.equal(responses.filter(response => response.status === 201).length, 1);
  assert.equal(responses.filter(response => response.status === 409).length, 1);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_roles WHERE user_id=$1 AND role='admin' AND revoked_at IS NULL", [target.id])).rows[0].n, 1);
});
test("T6.1-D PostgreSQL revoga Staff logicamente, audita e preserva sessão", async () => {
  const admin = await account({ admin: true }), target = await account(), eventId = await event();
  const created = await grant(admin, { role: "staff", email: target.email, eventId }); assert.equal(created.status, 201);
  const response = await revoke(admin, created.body.grant.id); assert.equal(response.status, 200, JSON.stringify(response.body));
  const row = await pool.query(`SELECT r.revoked_at IS NOT NULL AS revoked,r.revoked_by=$2 AS actor_ok,
      a.occurred_at=r.revoked_at AS audit_time,a.target_user_id=r.user_id AS target_ok
    FROM user_roles r JOIN audit_logs a ON a.action='admin_role_revoked' AND a.actor_user_id=$2 AND a.target_user_id=r.user_id AND a.event_id=r.event_id
    WHERE r.id=$1`, [created.body.grant.id, admin.id]);
  assert.equal(row.rowCount, 1); assert.equal(row.rows[0].revoked, true); assert.equal(row.rows[0].actor_ok, true);
  assert.equal(row.rows[0].audit_time, true); assert.equal(row.rows[0].target_ok, true);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM sessions WHERE user_id=$1", [target.id])).rows[0].n, 1);
});
test("T6.1-D PostgreSQL replay de revogação não duplica auditoria", async () => {
  const admin = await account({ admin: true }), target = await account(), eventId = await event();
  const created = await grant(admin, { role: "staff", email: target.email, eventId }); const key = randomUUID();
  const first = await revoke(admin, created.body.grant.id, key), second = await revoke(admin, created.body.grant.id, key);
  assert.equal(first.status, 200); assert.deepEqual(second.body, first.body);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE action='admin_role_revoked' AND target_user_id=$1", [target.id])).rows[0].n, 1);
});
test("T6.1-D PostgreSQL revogações simultâneas com a mesma chave têm um único efeito", async () => {
  const admin = await account({ admin: true }), target = await account(), key = randomUUID();
  const created = await grant(admin, { role: "admin", email: target.email });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const grantId = created.body.grant.id;
  const responses = await simultaneousRoleRequests(() => [
    Promise.resolve(revoke(admin, grantId, key).timeout(httpTimeout)),
    Promise.resolve(revoke(admin, grantId, key).timeout(httpTimeout)),
  ]);
  for (const response of responses) assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.deepEqual(responses[0].body, responses[1].body);
  assert.equal(responses[0].body.grant.id, grantId);
  assert.notEqual(responses[0].body.grant.revokedAt, null);
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM user_roles
    WHERE id=$1 AND user_id=$2 AND role='admin' AND event_id IS NULL AND revoked_at IS NOT NULL`, [grantId, target.id])).rows[0].n, 1);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_roles WHERE user_id=$1 AND role='admin'", [target.id])).rows[0].n, 1);
  const audits = await pool.query<{ n: number; linked: boolean }>(`SELECT count(*)::int AS n,
    bool_and(metadata->>'grantId'=$2) AS linked FROM audit_logs
    WHERE action='admin_role_revoked' AND target_user_id=$1`, [target.id, grantId]);
  assert.equal(audits.rows[0].n, 1); assert.equal(audits.rows[0].linked, true);
  const intents = await pool.query<{ n: number; completed: boolean }>(`SELECT count(*)::int AS n,
    bool_and(status='completed' AND result_reference=$3) AS completed FROM idempotency_operations
    WHERE actor_user_id=$1 AND operation='admin_revoke_role' AND idempotency_key=$2`, [admin.id, key, grantId]);
  assert.equal(intents.rows[0].n, 1); assert.equal(intents.rows[0].completed, true);
});
test("T6.1-D PostgreSQL revogação repetida com nova chave não duplica efeitos", async () => {
  const admin = await account({ admin: true }), target = await account(), created = await grant(admin, { role: "admin", email: target.email });
  await pool.query("INSERT INTO user_totp_credentials(id,user_id,secret_encrypted,is_verified,verified_at,created_at,updated_at) VALUES($1,$2,'fixture',true,clock_timestamp(),clock_timestamp(),clock_timestamp())", [randomUUID(), target.id]);
  assert.equal((await revoke(admin, created.body.grant.id)).status, 200);
  problem(await revoke(admin, created.body.grant.id), 404, "RESOURCE_NOT_FOUND");
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE action='admin_role_revoked' AND target_user_id=$1", [target.id])).rows[0].n, 1);
});
test("T6.1-D PostgreSQL não revoga papel participante", async () => {
  const admin = await account({ admin: true }), target = await account();
  const participantRole = await pool.query<{ id: string }>("SELECT id FROM user_roles WHERE user_id=$1 AND role='participante'", [target.id]);
  problem(await revoke(admin, participantRole.rows[0].id), 404, "RESOURCE_NOT_FOUND");
  assert.equal((await pool.query("SELECT revoked_at FROM user_roles WHERE id=$1", [participantRole.rows[0].id])).rows[0].revoked_at, null);
});
test("T6.1-D PostgreSQL recusa concessão ausente", async () => {
  problem(await revoke(await account({ admin: true }), randomUUID()), 404, "RESOURCE_NOT_FOUND");
});
test("T6.1-D PostgreSQL protege a revogação do último Admin com TOTP", async () => {
  const admin = await account({ admin: true });
  problem(await revoke(admin, admin.adminRoleId!), 409, "LAST_ADMIN_REQUIRED");
  assert.equal((await pool.query("SELECT revoked_at FROM user_roles WHERE id=$1", [admin.adminRoleId])).rows[0].revoked_at, null);
});
test("T6.1-D PostgreSQL permite autorrevogação quando outro Admin viável permanece", async () => {
  const admin = await account({ admin: true }), second = await account({ admin: true });
  assert.equal((await revoke(admin, admin.adminRoleId!)).status, 200);
  assert.equal((await pool.query("SELECT revoked_at IS NOT NULL AS revoked FROM user_roles WHERE id=$1", [admin.adminRoleId])).rows[0].revoked, true);
  assert.equal((await pool.query("SELECT revoked_at FROM user_roles WHERE id=$1", [second.adminRoleId])).rows[0].revoked_at, null);
});
test("T6.1-D PostgreSQL revogações concorrentes de Admin não removem a última autoridade viável", async () => {
  const first = await account({ admin: true }), second = await account({ admin: true });
  const responses = await Promise.all([revoke(first, first.adminRoleId!), revoke(second, second.adminRoleId!)]);
  assert.equal(responses.filter(response => response.status === 200).length, 1);
  assert.equal(responses.filter(response => response.status === 409).length, 1);
  problem(responses.find(response => response.status === 409)!, 409, "LAST_ADMIN_REQUIRED");
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM user_roles r JOIN users u ON u.id=r.user_id
    JOIN user_totp_credentials t ON t.user_id=u.id WHERE r.role='admin' AND r.event_id IS NULL AND r.revoked_at IS NULL
      AND u.is_active AND u.email_verified_at IS NOT NULL AND t.is_verified`)).rows[0].n, 1);
});
test("T6.1-D PostgreSQL permite revogar Admin já sem TOTP sem retirar o último Admin viável", async () => {
  const admin = await account({ admin: true }), target = await account({ admin: true, totp: false });
  assert.equal((await revoke(admin, target.adminRoleId!)).status, 200);
});
test("T6.1-D PostgreSQL efeito da revogação Admin é imediato no endpoint protegido", async () => {
  const admin = await account({ admin: true }), second = await account({ admin: true }), target = await account();
  assert.equal((await revoke(admin, admin.adminRoleId!)).status, 200);
  problem(await grant(admin, { role: "admin", email: target.email }), 403, "ADMIN_REQUIRED");
  assert.equal((await pool.query("SELECT revoked_at FROM user_roles WHERE id=$1", [second.adminRoleId])).rows[0].revoked_at, null);
});
test("T6.1-D PostgreSQL permite revogar o último Staff sem encerrar evento", async () => {
  const admin = await account({ admin: true }), eventId = await event("open"), staff = await account();
  const experienceId = randomUUID(); ownedExperiences.add(experienceId);
  await pool.query("INSERT INTO experiences(id,event_id,name,created_at,updated_at) VALUES($1,$2,'Prontidão T6.1-D',clock_timestamp(),clock_timestamp())", [experienceId, eventId]);
  await pool.query("INSERT INTO stations(id,experience_id,label,availability,created_at,updated_at) VALUES($1,$2,'Estação T6.1-D','available',clock_timestamp(),clock_timestamp())", [randomUUID(), experienceId]);
  const { EventsService } = await import("../../src/events/events.service");
  const eventsService = app.get(EventsService);
  const created = await grant(admin, { role: "staff", email: staff.email, eventId });
  const ready = await eventsService.evaluateEventAvailabilityById(eventId, new Date());
  assert.ok(ready.eventExists); assert.equal(ready.eventAcceptingNewEntries, true);
  assert.equal((await revoke(admin, created.body.grant.id)).status, 200);
  assert.equal((await pool.query("SELECT status FROM events WHERE id=$1", [eventId])).rows[0].status, "open");
  const unavailable = await eventsService.evaluateEventAvailabilityById(eventId, new Date());
  assert.ok(unavailable.eventExists); assert.equal(unavailable.eventAcceptingNewEntries, false);
  assert.deepEqual(unavailable.missing, ["EVENT_HAS_NO_AUTHORIZED_STAFF"]);
  const admission = await participationWriter.createParticipation({ userId: staff.id, eventId,
    idempotencyKey: randomUUID(), expiresAt: new Date(Date.now() + 60_000) });
  assert.equal(admission.kind, "blocked");
  if (admission.kind !== "blocked") assert.fail("Nenhuma admissão é permitida sem Staff apto.");
  assert.ok(admission.eligibility.blockingReasons.includes("EVENT_NOT_READY"));
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM participations WHERE event_id=$1", [eventId])).rows[0].n, 0);
  assert.equal((await grant(admin, { role: "staff", email: staff.email, eventId })).status, 201);
  const restored = await eventsService.evaluateEventAvailabilityById(eventId, new Date());
  assert.ok(restored.eventExists); assert.equal(restored.eventAcceptingNewEntries, true);
});
test("T6.1-D PostgreSQL revogar Staff preserva participação e entrada waiting", async () => {
  const admin = await account({ admin: true }), staff = await account(), eventId = await event("open");
  const queue = await waitingQueue(eventId, staff.id);
  const created = await grant(admin, { role: "staff", email: staff.email, eventId });
  assert.equal((await revoke(admin, created.body.grant.id)).status, 200);
  const state = await pool.query(`SELECT p.status AS participation_status,p.current_queue_entry_id=q.id AS pointer_ok,
      q.status AS queue_status,q.event_id=p.event_id AS event_ok FROM participations p JOIN queue_entries q ON q.id=$2
    WHERE p.id=$1`, [queue.participationId, queue.queueEntryId]);
  assert.deepEqual(state.rows[0], { participation_status: "active", pointer_ok: true, queue_status: "waiting", event_ok: true });
});

async function prepareStaffAdmissionRace() {
  const admin = await account({ admin: true }), staff = await account(), entrant = await account(), eventId = await event("open");
  const experienceId = randomUUID(), stationId = randomUUID(), versionId = randomUUID(), gameId = randomUUID();
  ownedExperiences.add(experienceId); ownedVersions.add(versionId); ownedGames.add(gameId);
  await pool.query("INSERT INTO experiences(id,event_id,name,created_at,updated_at) VALUES($1,$2,'Concor. T6.1-D',clock_timestamp(),clock_timestamp())", [experienceId, eventId]);
  await pool.query("INSERT INTO stations(id,experience_id,label,availability,created_at,updated_at) VALUES($1,$2,'Estação T6.1-D','available',clock_timestamp(),clock_timestamp())", [stationId, experienceId]);
  await pool.query("INSERT INTO questionnaire_versions(id,version,definition,activated_at,created_at) VALUES($1,$2,'{}',clock_timestamp(),clock_timestamp())", [versionId, `d-${versionId}`]);
  await pool.query(`INSERT INTO profiles(user_id,birth_date,gender,education,market_knowledge,market_interest,questionnaire_version_id,completed_at,created_at,updated_at)
    VALUES($1,'2000-01-01','Prefiro não informar','Superior','Sim, conheço.','Sim, tenho interesse.',$2,clock_timestamp(),clock_timestamp(),clock_timestamp())`, [entrant.id, versionId]);
  await pool.query("INSERT INTO games(id,name,is_curated,created_at) VALUES($1,$2,false,clock_timestamp())", [gameId, `T61D-${gameId}`]);
  await pool.query("INSERT INTO user_games(user_id,game_id,created_at) VALUES($1,$2,clock_timestamp())", [entrant.id, gameId]);
  const created = await grant(admin, { role: "staff", email: staff.email, eventId });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  return { admin, entrant, eventId, grantId: created.body.grant.id as string };
}

async function waitForEventLockWaiter(blockerPid: number): Promise<number> {
  const deadline = Date.now() + barrierWindowMs;
  while (Date.now() < deadline) {
    const blocked = await pool.query<{ pid: number }>(`SELECT pid FROM pg_stat_activity
      WHERE state='active' AND wait_event_type='Lock' AND $1=ANY(pg_blocking_pids(pid))`, [blockerPid]);
    if (blocked.rows.length === 1) return blocked.rows[0].pid;
    if (blocked.rows.length > 1) throw new Error("Mais de uma transação aguardou o mesmo bloqueador na prova de ordem.");
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error("A ordem de espera pelo lock do evento não foi observada no prazo.");
}

async function orderedStaffAdmissionRace(first: "revoke" | "admission") {
  const { admin, entrant, eventId, grantId } = await prepareStaffAdmissionRace();
  const client = await pool.connect();
  let transactionOpen = false;
  let discard = false;
  const pending: Promise<unknown>[] = [];
  try {
    await client.query("BEGIN"); transactionOpen = true;
    await client.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [eventId]);
    const blocker = (await client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
    const startAdmission = () => {
      const joining = participationWriter.createParticipation({ userId: entrant.id, eventId,
        idempotencyKey: randomUUID(), expiresAt: new Date(Date.now() + 60_000) });
      pending.push(joining); joining.catch(() => undefined);
      return joining;
    };
    const startRevocation = () => {
      const revoking = Promise.resolve(revoke(admin, grantId).timeout(httpTimeout));
      pending.push(revoking); revoking.catch(() => undefined);
      return revoking;
    };
    let joining: ReturnType<typeof startAdmission>;
    let revoking: ReturnType<typeof startRevocation>;
    if (first === "revoke") {
      revoking = startRevocation();
      const revokePid = await waitForEventLockWaiter(blocker);
      joining = startAdmission();
      const admissionPid = await waitForEventLockWaiter(revokePid);
      assert.notEqual(admissionPid, blocker);
    } else {
      joining = startAdmission();
      const admissionPid = await waitForEventLockWaiter(blocker);
      revoking = startRevocation();
      const revokePid = await waitForEventLockWaiter(admissionPid);
      assert.notEqual(revokePid, blocker);
    }
    await client.query("COMMIT"); transactionOpen = false;
    const [admission, response] = await Promise.all([joining, revoking]);
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal((await pool.query("SELECT revoked_at IS NOT NULL AS revoked FROM user_roles WHERE id=$1", [grantId])).rows[0].revoked, true);
    return { admission, entrant, eventId, grantId };
  } catch (error) {
    if (transactionOpen) await client.query("ROLLBACK").catch(rollbackError => {
      discard = true;
      blockCleanup(rollbackError);
      throw new AggregateError([error, rollbackError], "Rollback da fixture concorrente falhou.");
    });
    throw error;
  } finally { client.release(discard); await Promise.allSettled(pending); }
}

test("T6.1-D PostgreSQL revogação Staff confirmada primeiro bloqueia admissão posterior", async () => {
  const { admission, entrant, eventId } = await orderedStaffAdmissionRace("revoke");
  assert.equal(admission.kind, "blocked");
  if (admission.kind !== "blocked") assert.fail("A admissão posterior à revogação não pode ser criada.");
  assert.ok(admission.eligibility.blockingReasons.includes("EVENT_NOT_READY"));
  const { EventsService } = await import("../../src/events/events.service");
  const availability = await app.get(EventsService).evaluateEventAvailabilityById(eventId, new Date());
  if (!availability.eventExists) assert.fail("O evento da fixture deve existir ao verificar a causa da indisponibilidade.");
  assert.deepEqual(availability.missing, ["EVENT_HAS_NO_AUTHORIZED_STAFF"]);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM participations WHERE user_id=$1 AND event_id=$2", [entrant.id, eventId])).rows[0].n, 0);
});

test("T6.1-D PostgreSQL ingresso decidido primeiro é preservado após revogação Staff", async () => {
  const { admission, entrant, eventId, grantId } = await orderedStaffAdmissionRace("admission");
  assert.equal(admission.kind, "created");
  if (admission.kind !== "created") assert.fail("A admissão anterior à revogação deve ser criada.");
  const persisted = await pool.query<{ count: number; ordered: boolean }>(`SELECT count(*)::int AS count,
    bool_and(p.joined_at <= r.revoked_at) AS ordered FROM participations p CROSS JOIN user_roles r
    WHERE p.id=$1 AND p.user_id=$2 AND p.event_id=$3 AND r.id=$4`,
  [admission.participationId, entrant.id, eventId, grantId]);
  assert.equal(persisted.rows[0].count, 1);
  assert.equal(persisted.rows[0].ordered, true);
});
test("T6.1-D PostgreSQL revogação Staff tem efeito imediato nas consultas Staff", async () => {
  const admin = await account({ admin: true }), eventId = await event("open"), staff = await account();
  const created = await grant(admin, { role: "staff", email: staff.email, eventId });
  assert.equal((await requests().get(`/api/v1/staff/events/${eventId}/stations`).set("Authorization", `Bearer ${staff.token}`)).status, 200);
  assert.equal((await revoke(admin, created.body.grant.id)).status, 200);
  const denied = await requests().get(`/api/v1/staff/events/${eventId}/stations`).set("Authorization", `Bearer ${staff.token}`);
  problem(denied, 404, "RESOURCE_NOT_FOUND");
});
test("T6.1-D PostgreSQL Staff posterior não reabre evento encerrado", async () => {
  const admin = await account({ admin: true }), target = await account(), eventId = await event("closed");
  const response = await grant(admin, { role: "staff", email: target.email, eventId });
  assert.equal(response.status, 201); assert.equal((await pool.query("SELECT status FROM events WHERE id=$1", [eventId])).rows[0].status, "closed");
});
test("T6.1-D PostgreSQL duas revogações concorrentes da mesma concessão têm um único efeito", async () => {
  const admin = await account({ admin: true }), second = await account({ admin: true }), target = await account(), eventId = await event();
  const created = await grant(admin, { role: "staff", email: target.email, eventId });
  const responses = await Promise.all([revoke(admin, created.body.grant.id), revoke(second, created.body.grant.id)]);
  assert.equal(responses.filter(response => response.status === 200).length, 1);
  assert.equal(responses.filter(response => response.status === 404).length, 1);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE action='admin_role_revoked' AND target_user_id=$1", [target.id])).rows[0].n, 1);
});
test("T6.1-D PostgreSQL concessão concorrente com revogação mantém histórico único e estado válido", async () => {
  const admin = await account({ admin: true }), target = await account(), eventId = await event();
  const created = await grant(admin, { role: "staff", email: target.email, eventId });
  const key = randomUUID(), body = { role: "staff", email: target.email, eventId };
  const responses = await Promise.all([revoke(admin, created.body.grant.id), grant(admin, body, key)]);
  assert.equal(responses[0].status, 200);
  if (responses[1].status === 409) {
    problem(responses[1], 409, "ROLE_ALREADY_GRANTED");
    assert.equal((await grant(admin, body, key)).status, 201);
  } else assert.equal(responses[1].status, 201);
  const roles = await pool.query("SELECT revoked_at FROM user_roles WHERE user_id=$1 AND role='staff' AND event_id=$2 ORDER BY granted_at", [target.id, eventId]);
  assert.equal(roles.rowCount, 2); assert.notEqual(roles.rows[0].revoked_at, null); assert.equal(roles.rows[1].revoked_at, null);
});
test("T6.1-D PostgreSQL revogar Staff preserva papel participante e os demais escopos Staff", async () => {
  const admin = await account({ admin: true }), target = await account(), firstEvent = await event(), secondEvent = await event();
  const first = await grant(admin, { role: "staff", email: target.email, eventId: firstEvent });
  assert.equal((await grant(admin, { role: "staff", email: target.email, eventId: secondEvent })).status, 201);
  assert.equal((await revoke(admin, first.body.grant.id)).status, 200);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM user_roles WHERE user_id=$1 AND revoked_at IS NULL AND (role='participante' OR (role='staff' AND event_id=$2))", [target.id, secondEvent])).rows[0].n, 2);
});
