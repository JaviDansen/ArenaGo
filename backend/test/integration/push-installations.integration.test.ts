// PARTICIPANTE-02: cenários Heliom ampliados com posse e versionamento Codex. NÃO EXECUTADOS.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../../src/database/schema";
import { PushInstallationsService, hashPushToken } from "../../src/push-notifications/push-installations.service";
import type { InstallationInput } from "../../src/push-notifications/push-installations.dto";
import { assertSafeTestDatabase } from "./test-db-guard";

if (process.env.NODE_ENV !== "test" || process.env.P02_POSTGRES_CAMPAIGN !== "authorized-local"
    || process.env.P02_PREFLIGHT_CONFIRMED !== "P02-PREFLIGHT-PASS") throw new Error("P02 campanha/preflight obrigatórios.");
const urls = ["DATABASE_URL", "DATABASE_DIRECT_URL", "EVENTS_TEST_DATABASE_URL"].map(name => {
  const value = assertSafeTestDatabase(process.env[name]), url = new URL(value);
  if (url.hostname !== "127.0.0.1" || url.port !== "55432" || url.pathname !== "/arenago_events_test"
      || url.search || url.hash) throw new Error("P02 destino dedicado divergente.");
  return value;
});
if (urls.some(value => value !== urls[0])) throw new Error("P02 URLs divergentes.");
const pool = new Pool({ connectionString: urls[0], max: 6 });
const service = new PushInstallationsService(drizzle(pool, { schema }));
const users: string[] = [];
before(async () => {
  assert.equal((await pool.query("SELECT current_database() AS name")).rows[0].name, "arenago_events_test");
  assert.ok((await pool.query("SELECT to_regclass('public.push_installations') AS name")).rows[0].name);
});
after(async () => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM push_installations WHERE user_id=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM sessions WHERE user_id=ANY($1::uuid[])", [users]);
    await client.query("DELETE FROM users WHERE id=ANY($1::uuid[])", [users]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); await pool.end(); }
});
async function login(userId: string) {
  const sessionId = randomUUID();
  await pool.query("UPDATE sessions SET revoked_at=clock_timestamp(),revocation_reason='p02_new_login' WHERE user_id=$1 AND revoked_at IS NULL", [userId]);
  await pool.query(`INSERT INTO sessions(id,user_id,expires_at,last_activity_at,created_at)
    VALUES($1,$2,clock_timestamp()+interval '1 hour',clock_timestamp(),clock_timestamp())`, [sessionId,userId]);
  return { userId, sessionId };
}
async function account() {
  const id = randomUUID();
  await pool.query(`INSERT INTO users(id,name,email,password_hash,email_verified_at,created_at,updated_at)
    VALUES($1,'P02 fixture',$2,'synthetic',clock_timestamp(),clock_timestamp(),clock_timestamp())`, [id,`${id}@example.test`]);
  users.push(id); return login(id);
}
const input = (revision = 1, token = `ExpoPushToken[${randomUUID().replaceAll('-','')}]`): InstallationInput => ({
  provider: "expo", platform: "android", projectId: "00000000-0000-4000-8000-000000000099",
  installationSecret: "a".repeat(64), token, revision,
});
const state = async (id: string) => (await pool.query("SELECT user_id,session_id,binding_id,revision::text,status FROM push_installations WHERE id=$1",[id])).rows[0];

test("P02-C registro idempotente preserva binding; revisões antigas não sobrescrevem token novo", async () => {
  const a = await account(), id = randomUUID(), body = input();
  const first = await service.register(a,id,body);
  assert.deepEqual(await service.register(a,id,body), first);
  const second = await service.register(a,id,{ ...input(2), installationSecret: body.installationSecret });
  assert.notEqual(second.bindingId,first.bindingId);
  await assert.rejects(service.register(a,id,body));
  assert.equal((await state(id)).binding_id,second.bindingId);
  assert.deepEqual(Object.keys(first).sort(),["bindingId","installationId","status"]);
});
test("P02-C conhecer ID/token não transfere vínculo; prova válida permite troca de conta", async () => {
  const a=await account(), b=await account(), id=randomUUID(), body=input();
  const old=await service.register(a,id,body);
  await assert.rejects(service.register(b,id,{...body,revision:2,installationSecret:"b".repeat(64)}));
  await assert.rejects(service.register(b,randomUUID(),{...body,installationSecret:"b".repeat(64)}));
  assert.equal((await state(id)).user_id,a.userId);
  const next=await service.register(b,id,{...body,revision:2});
  await service.unlink(a,id,old.bindingId);
  assert.equal((await state(id)).user_id,b.userId);
  assert.equal((await state(id)).binding_id,next.bindingId);
  assert.equal((await state(id)).status,"active");
});
test("P02-C DELETE antigo na mesma sessão e receipt A-B-A não revogam o vínculo novo", async () => {
  const a=await account(), id=randomUUID(), body=input();
  const first=await service.register(a,id,body);
  const middle=await service.register(a,id,{...body,revision:2,token:input().token});
  const latest=await service.register(a,id,{...body,revision:3});
  await service.unlink(a,id,first.bindingId);
  await service.unlink(a,id,middle.bindingId);
  assert.equal(await service.revokeInvalidToken(id,hashPushToken(body.token),first.bindingId),false);
  assert.equal((await state(id)).status,"active");
  assert.equal(await service.revokeInvalidToken(id,hashPushToken(body.token),latest.bindingId),true);
  assert.equal(await service.revokeInvalidToken(id,hashPushToken(body.token),latest.bindingId),false);
});
test("P02-C sessão revogada/expirada rejeita registro tardio e preserva vínculo atual", async () => {
  const a=await account(), id=randomUUID(), body=input();
  const first=await service.register(a,id,body);
  const newer=await login(a.userId);
  await assert.rejects(service.register(a,id,{...body,revision:99}));
  await assert.rejects(service.unlink(a,id,first.bindingId));
  const current=await service.register(newer,id,{...body,revision:2});
  await pool.query("UPDATE sessions SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",[newer.sessionId]);
  await assert.rejects(service.register(newer,id,{...body,revision:3}));
  assert.equal((await state(id)).binding_id,current.bindingId);
});
test("P02-C cadastros simultâneos mantêm uma instalação ativa e um token ativo", async () => {
  const a=await account();
  await Promise.all(Array.from({length:5},()=>service.register(a,randomUUID(),input())));
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM push_installations WHERE user_id=$1 AND status='active'",[a.userId])).rows[0].n,1);
  const body=input(), id=randomUUID();
  const results=await Promise.all([service.register(a,id,body),service.register(a,id,body)]);
  assert.equal(results[0].bindingId,results[1].bindingId);
});
test("P02-C FK composta impede sessão de conta diferente; unlink idempotente não ressuscita revisão", async () => {
  const a=await account(), b=await account(), id=randomUUID(), body=input();
  const registered=await service.register(a,id,body);
  await assert.rejects(pool.query("UPDATE push_installations SET session_id=$2 WHERE id=$1",[id,b.sessionId]),
    (e: unknown)=>(e as {code?:string}).code==="23503");
  await service.unlink(a,id,registered.bindingId); await service.unlink(a,id,registered.bindingId);
  await assert.rejects(service.register(a,id,body));
  assert.equal((await state(id)).status,"revoked");
});
