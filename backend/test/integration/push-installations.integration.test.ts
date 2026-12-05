// PARTICIPANTE-02 (Bloco C) — PREPARADA, NÃO EXECUTADA. Exige autorização de campanha e a migration
// proposta `drizzle-proposals/0010_push_installations.sql` aplicada na base dedicada (D-11).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../../src/database/schema";
import { PushInstallationsService } from "../../src/push-notifications/push-installations.service";
import { assertSafeTestDatabase } from "./test-db-guard";

const urls = ["DATABASE_URL", "DATABASE_DIRECT_URL", "EVENTS_TEST_DATABASE_URL"].map((name) => {
  const value = assertSafeTestDatabase(process.env[name]);
  const url = new URL(value);
  if (url.hostname !== "127.0.0.1" || url.port !== "55432" || url.pathname !== "/arenago_events_test" || url.search || url.hash) {
    throw new Error(`${name} deve apontar exatamente a 127.0.0.1:55432/arenago_events_test, sem parâmetros.`);
  }
  return value;
});
if (urls.some((value) => value !== urls[0])) throw new Error("As três URLs explícitas precisam ser idênticas.");
const servicePool = new Pool({ connectionString: urls[0], max: 6 });
const fixturePool = new Pool({ connectionString: urls[0], max: 3 });
const service = new PushInstallationsService(drizzle(servicePool, { schema }));
const users: string[] = [];
const token = (n: string) => `ExponentPushToken[p02${n.replace(/-/g, "").slice(0, 20)}]`;

before(async () => {
  assert.equal((await fixturePool.query("SELECT current_database() AS name")).rows[0].name, "arenago_events_test");
  assert.equal((await fixturePool.query("SELECT to_regclass('public.push_installations') IS NOT NULL AS ok")).rows[0].ok, true,
    "Aplicar a migration proposta (autorização específica) antes desta suíte.");
});
after(async () => {
  try {
    await fixturePool.query("DELETE FROM push_installations WHERE user_id=ANY($1::uuid[])", [users]);
    await fixturePool.query("DELETE FROM sessions WHERE user_id=ANY($1::uuid[])", [users]);
    await fixturePool.query("DELETE FROM users WHERE id=ANY($1::uuid[])", [users]);
  } finally { await Promise.allSettled([servicePool.end(), fixturePool.end()]); }
});

async function account() {
  const userId = randomUUID();
  await fixturePool.query(`INSERT INTO users(id,name,email,password_hash,email_verified_at,created_at,updated_at)
    VALUES($1,'P02 push',$2,'hash',clock_timestamp(),clock_timestamp(),clock_timestamp())`, [userId, `${userId}@example.test`]);
  users.push(userId);
  return { userId, sessionId: await login(userId) };
}
async function login(userId: string) {
  const sessionId = randomUUID();
  await fixturePool.query("UPDATE sessions SET revoked_at=clock_timestamp(), revocation_reason='p02_new_login' WHERE user_id=$1 AND revoked_at IS NULL", [userId]);
  await fixturePool.query(`INSERT INTO sessions(id,user_id,expires_at,last_activity_at,created_at)
    VALUES($1,$2,clock_timestamp()+interval '1 hour',clock_timestamp(),clock_timestamp())`, [sessionId, userId]);
  return sessionId;
}
const active = async (userId: string) => (await fixturePool.query(
  "SELECT id, session_id AS \"sessionId\", revocation_reason AS reason, revoked_at IS NULL AS active FROM push_installations WHERE user_id=$1 ORDER BY created_at", [userId])).rows;

test("P02-C registro autenticado idempotente, troca de token e uma instalação ativa por conta", async () => {
  const a = await account();
  const id = randomUUID(), other = randomUUID();
  const input = { provider: "expo" as const, platform: "android" as const, token: token(id) };
  assert.equal((await service.register(id, input, a)).kind, "registered");
  assert.equal((await service.register(id, input, a)).kind, "registered");
  assert.equal((await service.register(id, { ...input, token: token(other) }, a)).kind, "registered");
  assert.equal((await service.register(other, { ...input, token: token(randomUUID()) }, a)).kind, "registered");
  const rows = await active(a.userId);
  assert.deepEqual(rows.map((r) => [r.id, r.active, r.reason]), [[id, false, "replaced_by_installation"], [other, true, null]]);
});

test("P02-C instalação de outra conta não é transferida; mesmo token em outra conta revoga a anterior", async () => {
  const a = await account(), b = await account();
  const id = randomUUID(), shared = token(randomUUID());
  await service.register(id, { provider: "expo", platform: "ios", token: shared }, a);
  assert.deepEqual(await service.register(id, { provider: "expo", platform: "ios", token: token(randomUUID()) }, b), { kind: "not_found" });
  const bId = randomUUID();
  assert.equal((await service.register(bId, { provider: "expo", platform: "ios", token: shared }, b)).kind, "registered");
  assert.deepEqual((await active(a.userId)).map((r) => [r.id, r.active, r.reason]), [[id, false, "token_reassigned"]]);
  assert.deepEqual((await active(b.userId)).map((r) => [r.id, r.active]), [[bId, true]]);
});

test("P02-C registros simultâneos da mesma conta terminam com exatamente uma instalação ativa", async () => {
  const a = await account();
  const results = await Promise.all(Array.from({ length: 5 }, () => service.register(randomUUID(),
    { provider: "expo", platform: "android", token: token(randomUUID()) }, a)));
  assert.ok(results.every((r) => r.kind === "registered" || r.kind === "conflict"));
  assert.equal((await active(a.userId)).filter((r) => r.active).length, 1);
});

test("P02-C sessão revogada: registro tardio é desfeito; DELETE tardio não revoga registro de nova sessão", async () => {
  const a = await account();
  const id = randomUUID();
  await service.register(id, { provider: "expo", platform: "android", token: token(id) }, a);
  const newSession = await login(a.userId); // logout online + novo login no mesmo aparelho
  await assert.rejects(service.register(randomUUID(), { provider: "expo", platform: "android", token: token(randomUUID()) }, a), /revogada/);
  await assert.rejects(service.unregister(id, a), /revogada/);
  const current = { userId: a.userId, sessionId: newSession };
  await service.register(id, { provider: "expo", platform: "android", token: token(id) }, current);
  await service.unregister(id, { userId: a.userId, sessionId: randomUUID() }).catch(() => undefined);
  assert.deepEqual((await active(a.userId)).map((r) => [r.sessionId, r.active]), [[newSession, true]]);
  await service.unregister(id, current);
  await service.unregister(id, current);
  assert.deepEqual((await active(a.userId)).map((r) => [r.active, r.reason]), [[false, "unregistered"]]);
});

test("P02-C token inválido: resposta antiga não revoga instalação com token atualizado", async () => {
  const a = await account();
  const id = randomUUID(), first = token(randomUUID());
  await service.register(id, { provider: "expo", platform: "ios", token: first }, a);
  const { hashPushToken } = await import("../../src/push-notifications/push-installations.service");
  await service.register(id, { provider: "expo", platform: "ios", token: token(randomUUID()) }, a);
  assert.equal(await service.revokeInvalidToken(id, hashPushToken(first)), false);
  assert.equal((await active(a.userId))[0].active, true);
});
