import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { sql, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import type { PoolClient } from "pg";
import supertest from "supertest";
import { adminEventOperationsTestHooks } from "./admin-event-operations-db-guard";
import { readCatalogBaseline } from "./admin-experience-templates-baseline";
import { withFixtureLockTransaction } from "./fixture-lock-transaction";

type Fixture = typeof import("./event-closure-fixture");
type Actor = Awaited<ReturnType<Fixture["admin"]>>;
type HttpActor = Pick<Actor, "token">;
let rig: Fixture;
const templateIds = new Set<string>();
const experienceIds = new Set<string>();
const linkedEventIds = new Set<string>();
const actorIds = new Set<string>();
const marker = randomUUID() + "-";
const root = "/api/v1/admin/experience-templates";
let baseline: Awaited<ReturnType<typeof readCatalogBaseline>>;

const postflight = adminEventOperationsTestHooks(async () => {}, async () => {}, undefined, process.env, async client => {
  assert.deepEqual(await readCatalogBaseline(client), baseline, "O baseline ADMIN-08 mudou durante a campanha.");
});

const hooks = adminEventOperationsTestHooks(async () => {
  rig = await import("./event-closure-fixture");
  await rig.setup();
}, async () => {
  if (!rig) return;
  const failures: unknown[] = [];
  try {
    const client = await rig.pool.connect();
    try {
      await client.query("BEGIN");
      // An HTTP reply can be lost after commit. Recover only IDs whose audit belongs to our actors.
      const audited = await client.query<{ id: string }>(`SELECT DISTINCT metadata->>'objectId' AS id
        FROM audit_logs WHERE actor_user_id=ANY($1::uuid[]) AND category='experience_template' AND event_id IS NULL`,
      [[...actorIds]]);
      for (const row of audited.rows) templateIds.add(row.id);
      await client.query(`DELETE FROM experiences WHERE id=ANY($1::uuid[])
        OR (event_id=ANY($2::uuid[]) AND experience_template_id=ANY($3::uuid[]))`,
        [[...experienceIds], [...linkedEventIds], [...templateIds]]);
      await client.query(`DELETE FROM audit_logs WHERE actor_user_id=ANY($1::uuid[])
        AND category='experience_template' AND event_id IS NULL AND metadata->>'objectId'=ANY($2::text[])`,
      [[...actorIds], [...templateIds]]);
      await client.query("DELETE FROM experience_templates WHERE id=ANY($1::uuid[])", [[...templateIds]]);
      await client.query("COMMIT");
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch (rollback) { throw new AggregateError([error, rollback], undefined, { cause: rollback }); }
      throw error;
    } finally { client.release(true); }
  } catch (error) { failures.push(error); }
  try { await rig.cleanup(); } catch (error) { failures.push(error); }
  try { await postflight.start(); } catch (error) { failures.push(error); }
  if (failures.length) throw new AggregateError(failures, "Falha na limpeza ou na conferência posterior da ADMIN-08.");
}, undefined, process.env, async client => {
  baseline = await readCatalogBaseline(client);
  console.info("Baseline ADMIN-08", {
    games: baseline.games.map(game => game.id), questionnaire: baseline.questionnaire.id,
  });
});
before(hooks.start);
after(hooks.finish);

async function admin() {
  const actor = await rig.admin();
  actorIds.add(actor.userId);
  return actor;
}
const http = () => supertest(rig.app.getHttpServer());
const bearer = (actor: HttpActor) => "Bearer " + actor.token;
function problem(response: supertest.Response, status: number, code: string) {
  assert.equal(response.status, status);
  assert.equal(response.body.status, status);
  assert.equal(response.body.code, code);
  assert.match(response.headers["content-type"], /application\/problem\+json/);
}
const draft = (name: string) => ({ name: marker + name, iconKey: "music" });
const create = (actor: HttpActor, body: object, key: string = randomUUID()) =>
  http().post(root).set("Authorization", bearer(actor)).set("Idempotency-Key", key).send(body);
const edit = (actor: HttpActor, id: string, body: object, key: string = randomUUID()) =>
  http().patch(root + "/" + id).set("Authorization", bearer(actor)).set("Idempotency-Key", key).send(body);
const transition = (actor: HttpActor, id: string, action: "archive" | "reactivate", key: string = randomUUID()) =>
  http().post(root + "/" + id + "/" + action).set("Authorization", bearer(actor)).set("Idempotency-Key", key).send({ reason: "Fixture de catálogo" });
const detail = (actor: HttpActor, id: string) => http().get(root + "/" + id).set("Authorization", bearer(actor));
const list = (actor: HttpActor, query: Record<string, string>) => http().get(root).set("Authorization", bearer(actor)).query(query);
const audits = async (id: string) => (await rig.pool.query(
  `SELECT actor_user_id, event_id, action, reason, metadata, occurred_at
   FROM audit_logs WHERE metadata->>'objectId'=$1 AND category='experience_template'`, [id])).rows;

async function linked(event: string, model: string | null, sqlClient: Pick<PoolClient, "query"> = rig.pool) {
  const id = randomUUID();
  experienceIds.add(id);
  await sqlClient.query(`INSERT INTO experiences (id,event_id,experience_template_id,name,created_at,updated_at)
    VALUES ($1,$2,$3,'Nome local inicial',clock_timestamp(),clock_timestamp())`, [id, event, model]);
  return id;
}

async function isBlockedBy(blockerPid: number, statement: string, waiterPid?: number) {
  const { rows: [row] } = await rig.pool.query<{ waiting: boolean }>(`SELECT EXISTS (
    SELECT 1 FROM pg_catalog.pg_stat_activity a WHERE a.datname = current_database()
      AND ($3::int IS NULL OR a.pid = $3) AND strpos(a.query, $2) > 0
      AND $1::int = ANY(pg_catalog.pg_blocking_pids(a.pid))
  ) AS waiting`, [blockerPid, statement, waiterPid ?? null]);
  return row.waiting;
}

async function waitForBlocker(blockerPid: number, statement: string, waiterPid?: number) {
  const deadline = performance.now() + 5_000;
  while (performance.now() < deadline) {
    if (await isBlockedBy(blockerPid, statement, waiterPid)) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.fail("A operação esperada não ficou bloqueada pela transação da fixture.");
}

function archiveModel(client: PoolClient, id: string) {
  return client.query("UPDATE experience_templates SET archived_at=clock_timestamp() WHERE id=$1", [id]);
}

for (const linkFirst of [true, false]) test(`ADMIN-08 PostgreSQL disputa vínculo e arquivamento: ${linkFirst ? "vínculo primeiro" : "arquivamento primeiro"}`, async () => {
  const actor = await admin(), event = await rig.bareEvent();
  const created = await create(actor, draft("Vínculo concorrente " + linkFirst)).expect(201);
  const id = created.body.template.id as string;
  const waiter = await rig.pool.connect();
  let pending: Promise<unknown> | undefined;
  try {
    const waiterPid = (await waiter.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
    await withFixtureLockTransaction(await rig.pool.connect(), async blocker => {
      const blockerPid = (await blocker.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      assert.notEqual(blockerPid, waiterPid);
      if (linkFirst) {
        await linked(event, id, blocker);
        pending = archiveModel(waiter, id);
      } else {
        await archiveModel(blocker, id);
        pending = assert.rejects(linked(event, id, waiter),
          { code: "23514", constraint: "experience_template_must_be_active" });
      }
      void pending.catch(() => {});
      await waitForBlocker(blockerPid, linkFirst ? "UPDATE experience_templates" : "INSERT INTO experiences", waiterPid);
    });
    assert.ok(pending);
    await pending;
  } finally {
    await Promise.allSettled([pending]);
    waiter.release(true);
  }
  const current = await detail(actor, id).expect(200);
  assert.ok(current.body.template.archivedAt);
  assert.equal(current.body.template.linkedEventCount, linkFirst ? 1 : 0);
  const { rows } = await rig.pool.query("SELECT event_id, experience_template_id FROM experiences WHERE event_id=$1", [event]);
  assert.deepEqual(rows, linkFirst ? [{ event_id: event, experience_template_id: id }] : []);
});

test("ADMIN-08 PostgreSQL pagina por situação sem restringir os totais da busca", async () => {
  const actor = await admin(), search = marker + "pág_%  ";
  const first = await create(actor, draft("pág_%  um")).expect(201);
  const second = await create(actor, draft("pág_%  dois")).expect(201);
  const archived = await create(actor, draft("pág_%  três")).expect(201);
  await create(actor, draft("págXYZ  quatro")).expect(201);
  await transition(actor, archived.body.template.id, "archive").expect(200);
  await rig.pool.query("UPDATE experience_templates SET created_at='2026-11-20T00:00:00.123456Z' WHERE id=ANY($1::uuid[])",
    [[first.body.template.id, second.body.template.id]]);
  const active = await list(actor, { search: search.toUpperCase(), limit: "1" }).expect(200);
  assert.deepEqual(active.body.counts, { active: 2, archived: 1 });
  assert.equal(active.headers["cache-control"], "no-store");
  assert.equal(active.body.items.length, 1);
  assert.equal(typeof active.body.nextCursor, "string");
  const next = await list(actor, { search, limit: "1", cursor: active.body.nextCursor }).expect(200);
  assert.deepEqual(next.body.counts, active.body.counts);
  assert.deepEqual([active.body.items[0].id, next.body.items[0].id], [first.body.template.id, second.body.template.id].sort().reverse());
  assert.equal(next.body.nextCursor, null);
  const archivedPage = await list(actor, { search, status: "archived", limit: "1" }).expect(200);
  assert.deepEqual(archivedPage.body.counts, active.body.counts);
  assert.deepEqual(archivedPage.body.items.map((row: { id: string }) => row.id), [archived.body.template.id]);
});

test("ADMIN-08 PostgreSQL preserva vínculos, nomes locais, histórico e contagem de eventos", async () => {
  const actor = await admin();
  const body = { ...draft("Dança  A"), description: "Descrição inicial" };
  const key = randomUUID();
  const initial = await create(actor, body, key).expect(201);
  const { id } = initial.body.template;
  assert.equal(initial.body.template.archivedAt, null);
  assert.equal(initial.body.template.linkedEventCount, 0);
  const event1 = await rig.bareEvent(), event2 = await rig.bareEvent();
  await rig.pool.query("UPDATE events SET status='closed' WHERE id=$1", [event2]);
  const x = await linked(event1, id);
  await linked(event2, id);
  const custom = await linked(event1, null);
  await assert.rejects(() => linked(event1, id), { code: "23505", constraint: "uq_experiences_template_event" });
  await assert.rejects(() => linked(event1, randomUUID()), { code: "23503", constraint: "fk_experiences_template" });
  const other = await create(actor, draft("Outro modelo")).expect(201);
  for (const [row, target] of [[custom, id], [x, null], [x, other.body.template.id]]) {
    await assert.rejects(() => rig.pool.query("UPDATE experiences SET experience_template_id=$1 WHERE id=$2", [target, row]),
      { code: "23514", constraint: "experience_template_link_immutable" });
  }
  await assert.rejects(() => rig.pool.query("DELETE FROM experience_templates WHERE id=$1", [id]),
    { code: "23001", constraint: "fk_experiences_template" });
  await rig.pool.query("UPDATE experiences SET name='Nome local editado',last_queue_order=10 WHERE id=$1", [x]);
  const changed = await edit(actor, id, { ...draft("Dança  B"), description: null }).expect(200);
  assert.equal(changed.body.template.linkedEventCount, 2);
  assert.equal(changed.body.template.description, null);
  const archived = await transition(actor, id, "archive").expect(200);
  assert.ok(archived.body.template.archivedAt);
  assert.equal(archived.body.template.updatedAt, archived.body.template.archivedAt);
  assert.equal(archived.body.template.linkedEventCount, 2);
  assert.deepEqual((await transition(actor, id, "archive").expect(200)).body, archived.body);
  problem(await edit(actor, id, { name: "Proibida" }), 409, "EXPERIENCE_TEMPLATE_ARCHIVED");
  const event3 = await rig.bareEvent();
  await assert.rejects(() => linked(event3, id), { code: "23514", constraint: "experience_template_must_be_active" });
  assert.deepEqual((await create(actor, body, key).expect(201)).body, initial.body);
  problem(await create(actor, { ...body, iconKey: "vr" }, key), 409, "IDEMPOTENCY_KEY_REUSED");
  const active = await transition(actor, id, "reactivate").expect(200);
  assert.equal(active.body.template.archivedAt, null);
  assert.equal(active.body.template.id, id);
  assert.equal(active.body.template.linkedEventCount, 2);
  assert.deepEqual((await transition(actor, id, "reactivate").expect(200)).body, active.body);
  assert.deepEqual((await rig.pool.query("SELECT name, experience_template_id FROM experiences WHERE id=$1", [x])).rows,
    [{ name: "Nome local editado", experience_template_id: id }]);
  assert.equal((await rig.pool.query("SELECT experience_template_id FROM experiences WHERE id=$1", [custom])).rows[0].experience_template_id, null);
  const log = await audits(id);
  assert.deepEqual(log.map(row => row.action).sort(), ["archive", "create", "edit", "reactivate"].map(a => "admin_" + a + "_experience_template"));
  assert.ok(log.every(row => row.actor_user_id === actor.userId && row.event_id === null && row.metadata.objectId === id));
  const archiveLog = log.find(row => row.action === "admin_archive_experience_template");
  assert.equal(archiveLog.reason, "Fixture de catálogo");
  assert.equal(archiveLog.metadata.before.archivedAt, null);
  assert.equal(archiveLog.metadata.after.archivedAt, archived.body.template.archivedAt);
});

test("ADMIN-08 PostgreSQL impõe trim, limites, ícones e unicidade mesmo em arquivados", async () => {
  const actor = await admin();
  const original = await create(actor, draft("É  Arcade")).expect(201);
  await transition(actor, original.body.template.id, "archive").expect(200);
  problem(await create(actor, { ...draft("é  arcade"), name: "\u3000" + marker + "é  arcade\u00a0" }), 409, "EXPERIENCE_TEMPLATE_NAME_ALREADY_USED");
  await create(actor, draft("E  Arcade")).expect(201);
  await create(actor, draft("É Arcade")).expect(201);
  for (const [name, description, icon, code] of [
    ["", null, "music", "23514"], ["\u00a0" + marker, null, "music", "23514"],
    ["🎮".repeat(161), null, "music", "22001"], [marker, "x".repeat(201), "music", "22001"],
    [marker, null, "arbitrary-value", "23514"],
  ] as const) {
    const id = randomUUID();
    templateIds.add(id);
    await assert.rejects(() => rig.pool.query(`INSERT INTO experience_templates
      (id,name,description,icon_key,created_at,updated_at) VALUES($1,$2,$3,$4,clock_timestamp(),clock_timestamp())`,
    [id, name, description, icon]), { code });
  }
});

test("ADMIN-08 PostgreSQL arbitra cadastro e renomeação concorrentes pelo índice único", async () => {
  const a = await admin(), b = await admin();
  const shared = draft("Concorrência Á");
  const [one, two] = await rig.ordered(() => create(a, shared), () => create(b, { ...shared, name: shared.name.toLowerCase() }));
  assert.equal(one.status, 201);
  problem(two, 409, "EXPERIENCE_TEMPLATE_NAME_ALREADY_USED");
  const x = await create(a, draft("Renomear A")).expect(201), y = await create(b, draft("Renomear B")).expect(201);
  const target = marker + "destino Á";
  const [edited, rejected] = await rig.ordered(() => edit(a, x.body.template.id, { name: target }),
    () => edit(b, y.body.template.id, { name: target.toUpperCase() }));
  assert.equal(edited.status, 200);
  problem(rejected, 409, "EXPERIENCE_TEMPLATE_NAME_ALREADY_USED");
  assert.equal((await detail(b, y.body.template.id).expect(200)).body.template.name, y.body.template.name);
});

for (const action of ["create", "edit"] as const) {
  for (const expiresWhileBlocked of [false, true]) {
    test(`ADMIN-08 PostgreSQL reautoriza conflito de ${action} com sessão ${expiresWhileBlocked ? "expirada" : "vigente"}`, async () => {
      const owner = await admin(), contender = await admin();
      const fixtureCase = action + "-" + (expiresWhileBlocked ? "expirada" : "vigente");
      const occupied = (await create(owner, draft("Reserva concorrente " + fixtureCase)).expect(201)).body.template;
      const original = action === "edit" ? (await create(owner, draft("Intacto " + fixtureCase)).expect(201)).body.template : null;
      const beforeAudits = (await rig.pool.query("SELECT id FROM audit_logs WHERE actor_user_id=$1", [contender.userId])).rows;
      const name = marker + "Conflito " + action + expiresWhileBlocked;
      const key = randomUUID();
      const statement = action === "create" ? "INSERT INTO experience_templates" : "UPDATE experience_templates SET name";
      let response: supertest.Response;
      let pending: Promise<supertest.Response> | undefined;
      try {
        await withFixtureLockTransaction(await rig.pool.connect(), async blocker => {
          // Only the unique index entry overlaps with the HTTP transaction.
          await blocker.query("UPDATE experience_templates SET name=$1 WHERE id=$2", [name, occupied.id]);
          const blockerPid = (await blocker.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
          if (expiresWhileBlocked) await rig.pool.query(
            "UPDATE sessions SET expires_at=clock_timestamp()+interval '8 seconds' WHERE id=$1", [contender.sessionId]);
          const request = original ? edit(contender, original.id, { name }, key) : create(contender, { name, iconKey: "music" }, key);
          pending = Promise.resolve(request.timeout({ deadline: 18_000 }));
          void pending.catch(() => {});
          await waitForBlocker(blockerPid, statement);
          if (expiresWhileBlocked) {
            const clock = () => rig.pool.query<{ expired: boolean }>(
              "SELECT expires_at <= clock_timestamp() AS expired FROM sessions WHERE id=$1", [contender.sessionId]);
            assert.equal((await clock()).rows[0].expired, false);
            const deadline = performance.now() + 10_000;
            while (!(await clock()).rows[0].expired) {
              assert.ok(performance.now() < deadline, "O relógio PostgreSQL não atingiu a expiração.");
              await new Promise(resolve => setTimeout(resolve, 25));
            }
            assert.equal(await isBlockedBy(blockerPid, statement), true);
          }
        });
        assert.ok(pending);
        response = await pending;
      } finally { await Promise.allSettled([pending]); }
      if (expiresWhileBlocked) problem(response, 401, "SESSION_EXPIRED");
      else problem(response, 409, "EXPERIENCE_TEMPLATE_NAME_ALREADY_USED");
      assert.deepEqual((await rig.pool.query("SELECT id FROM experience_templates WHERE name=$1", [name])).rows, [{ id: occupied.id }]);
      if (original) assert.deepEqual((await detail(owner, original.id).expect(200)).body.template, original);
      assert.deepEqual((await rig.pool.query("SELECT id FROM audit_logs WHERE actor_user_id=$1", [contender.userId])).rows, beforeAudits);
      assert.equal((await rig.pool.query("SELECT id FROM idempotency_operations WHERE actor_user_id=$1 AND idempotency_key=$2",
        [contender.userId, key])).rowCount, 0);
    });
  }
}

test("ADMIN-08 PostgreSQL edição e transições observam o estado após o lock", async () => {
  const a = await admin(), b = await admin();
  const { body: { template: { id } } } = await create(a, draft("Estado concorrente")).expect(201);
  const [archived, denied] = await rig.ordered(() => transition(a, id, "archive"), () => edit(b, id, { name: marker + "edicao recusada" }));
  assert.equal(archived.status, 200);
  problem(denied, 409, "EXPERIENCE_TEMPLATE_ARCHIVED");
  const [reactivated, archivedAgain] = await rig.ordered(() => transition(a, id, "reactivate"), () => transition(b, id, "archive"));
  assert.equal(reactivated.body.template.archivedAt, null);
  assert.ok(archivedAgain.body.template.archivedAt);
  await transition(a, id, "reactivate").expect(200);
  const [edited, editedAfter] = await rig.ordered(() => edit(a, id, { description: "Descrição concorrente" }), () => edit(b, id, { iconKey: "vr" }));
  assert.equal(edited.status, 200);
  assert.equal(editedAfter.status, 200);
  assert.equal(editedAfter.body.template.description, "Descrição concorrente");
  assert.equal(editedAfter.body.template.iconKey, "vr");
});

test("ADMIN-08 PostgreSQL recusa atualização e replay após perda de autorização durante espera", async () => {
  const c = await rig.context(), actor = c.admin;
  actorIds.add(actor.userId);
  const body = draft("Autorização concorrente"), key = randomUUID();
  const { body: { template: original } } = await create(actor, body, key).expect(201);
  await rig.pool.query("UPDATE sessions SET admin_2fa_verified_at=NULL WHERE id=$1", [actor.sessionId]);
  problem(await detail(actor, original.id), 401, "ADMIN_2FA_REQUIRED");
  await rig.pool.query("UPDATE sessions SET admin_2fa_verified_at=clock_timestamp() WHERE id=$1", [actor.sessionId]);
  problem(await list(c.staff, {}), 403, "ADMIN_REQUIRED");
  const result = await rig.lockWait(c, () => edit(actor, original.id, { name: marker + "mudança negada" }),
    async client => { await client.query("UPDATE user_roles SET revoked_at=clock_timestamp() WHERE id=$1", [actor.roleId]); }, "role");
  problem(result, 403, "ADMIN_REQUIRED");
  problem(await create(actor, body, key), 403, "ADMIN_REQUIRED");
  const observer = await admin();
  assert.deepEqual((await detail(observer, original.id).expect(200)).body.template, original);
  assert.equal((await audits(original.id)).length, 1);
});

for (const failedStage of ["audit", "completion"] as const) test(`ADMIN-08 PostgreSQL reverte alteração e reserva na falha de ${failedStage}`, async () => {
  const actor = await admin();
  const { body: { template: original } } = await create(actor, draft("Rollback " + failedStage)).expect(201);
  const key = randomUUID();
  const attempted = { name: marker + "alteração revertida " + failedStage };
  const originalTransaction = rig.database.transaction.bind(rig.database) as typeof rig.database.transaction;
  const dialect = new PgDialect();
  rig.database.transaction = (callback, config) => originalTransaction(async tx => {
    const execute = tx.execute.bind(tx);
    const update = tx.update;
    if (failedStage === "completion") {
      tx.update = (() => { throw new Error("Falha na conclusão após gravação da auditoria."); }) as typeof tx.update;
    }
    tx.execute = ((query: SQL | string) => {
      if (failedStage === "audit" && typeof query !== "string" && dialect.sqlToQuery(query).sql.includes("INSERT INTO audit_logs")) {
        throw new Error("Falha de auditoria injetada na transação de teste");
      }
      return execute(query);
    }) as typeof tx.execute;
    try { return await callback(tx); } finally { tx.update = update; }
  }, config);
  try { await edit(actor, original.id, attempted, key).expect(500); }
  finally { rig.database.transaction = originalTransaction; }
  assert.deepEqual((await detail(actor, original.id).expect(200)).body.template, original);
  assert.equal((await audits(original.id)).length, 1);
  assert.equal((await rig.pool.query("SELECT id FROM idempotency_operations WHERE actor_user_id=$1 AND idempotency_key=$2", [actor.userId, key])).rowCount, 0);
  await edit(actor, original.id, attempted, key).expect(200);
});

async function linkContext(eventId?: Parameters<typeof rig.context>[0]) {
  const c = await rig.context(eventId);
  linkedEventIds.add(c.eventId);
  actorIds.add(c.admin.userId);
  return c;
}
const eventExperiences = (c: Awaited<ReturnType<typeof linkContext>>) => '/api/v1/admin/events/' + c.eventId + '/experiences';
const addExperience = (c: Awaited<ReturnType<typeof linkContext>>, body: object, key: string = randomUUID(),
  actor: HttpActor = c.admin) => http().post(eventExperiences(c)).set("Authorization", bearer(actor))
    .set("Idempotency-Key", key).send(body).timeout({ deadline: 25_000 });
const structure = (c: Awaited<ReturnType<typeof linkContext>>) =>
  http().get(eventExperiences(c)).set("Authorization", bearer(c.admin));
async function newLinkModel(name: string) {
  const result = await create(await admin(), { ...draft(name), description: 'Descrição global', iconKey: 'vr' }).expect(201);
  return result.body.template as { id: string; name: string };
}
async function linkedEffects(c: Awaited<ReturnType<typeof linkContext>>, templateId: string, key: string) {
  return (await rig.pool.query(`SELECT
    (SELECT count(*)::int FROM experiences WHERE event_id=$1 AND experience_template_id=$2) AS linked,
    (SELECT count(*)::int FROM audit_logs WHERE event_id=$1 AND action='admin_create_experience') AS audits,
    (SELECT count(*)::int FROM idempotency_operations WHERE actor_user_id=$3 AND operation='admin_create_experience'
      AND idempotency_key=$4) AS intents`, [c.eventId, templateId, c.admin.userId, key])).rows[0];
}

test("ADMIN-08.D PostgreSQL aceita criação personalizada e replay persistido pelo contrato anterior", async () => {
  // Vetor calculado a partir da base 86d58afa, anterior à ADMIN-08.D.
  const eventId = 'abcdef00-0000-4000-8000-000000000801';
  const id = 'abcdef00-0000-4000-8000-000000000802';
  const key = 'abcdef00-0000-4000-8000-000000000803';
  const operationId = 'abcdef00-0000-4000-8000-000000000804';
  const operation = 'admin_create_experience';
  const payload = { name: '  Nome local inicial  ' };
  const requestHash = 'ca9298e8743e96b018d765a2574b8707451c9d5542ac9c6ae70022142d3c401e';
  const c = await linkContext(eventId);
  const custom = await addExperience(c, { name: 'Personalizada' }).expect(201);
  assert.equal(Object.hasOwn(custom.body.experience, 'templateId'), false);
  assert.equal((await rig.pool.query("SELECT experience_template_id FROM experiences WHERE id=$1", [custom.body.experience.id])).rows[0].experience_template_id, null);
  const at = '2026-11-20T00:00:00.123456Z';
  const experience = { id, eventId, name: 'Nome local inicial', queueAcceptingEntries: true, lastQueueOrder: '0',
    createdAt: at, updatedAt: at };
  await rig.pool.query(`INSERT INTO experiences (id,event_id,name,created_at,updated_at)
    VALUES ($1,$2,$3,$4,$4)`, [id,eventId,experience.name,at]);
  const snapshot = (await structure(c).expect(200)).body.items.find((item: {id: string}) => item.id === id);
  assert.deepEqual(snapshot, { ...experience, stations: [] });
  await rig.pool.query(`INSERT INTO idempotency_operations
    (id,actor_user_id,operation,idempotency_key,request_hash,status,http_status,result_reference,result_payload,created_at,expires_at)
    VALUES($1,$2,$3,$4,$5,'completed',201,$6,$7::jsonb,clock_timestamp(),clock_timestamp()+interval '1 hour')`,
    [operationId,c.admin.userId,operation,key,requestHash,id,JSON.stringify({experience})]);
  const persistedIntents = async () => (await rig.pool.query(`SELECT id, to_jsonb(i)::text AS data
    FROM idempotency_operations i WHERE actor_user_id=$1 AND operation=$2 ORDER BY id`,
    [c.admin.userId,operation])).rows;
  const before = await rig.state(c);
  const intentsBefore = await persistedIntents();
  assert.equal(intentsBefore.length, 2);
  assert.ok(intentsBefore.some(row => row.id === operationId));
  assert.deepEqual((await addExperience(c, payload, key).expect(201)).body, {experience});
  assert.deepEqual(await rig.state(c), before);
  assert.deepEqual(await persistedIntents(), intentsBefore);
});

test("ADMIN-08.D PostgreSQL recusa corpos mistos e distingue modelo ausente de arquivado", async () => {
  const c = await linkContext(), model = await newLinkModel("Validação HTTP"), key = randomUUID();
  for (const body of [{}, {name:'Mista',templateId:model.id}, {templateId:'inválido'}, {templateId:model.id,description:'Forjada'}]) {
    problem(await addExperience(c, body, key), 400, 'VALIDATION_ERROR');
  }
  problem(await addExperience(c, {templateId:model.id}, key, c.staff), 403, 'ADMIN_REQUIRED');
  problem(await addExperience(c, {templateId:randomUUID()}, key), 404, 'EXPERIENCE_TEMPLATE_NOT_FOUND');
  await transition(c.admin, model.id, 'archive').expect(200);
  problem(await addExperience(c, {templateId:model.id}, key), 409, 'EXPERIENCE_TEMPLATE_ARCHIVED');
  assert.deepEqual(await linkedEffects(c, model.id, key), {linked:0,audits:0,intents:0});
});

test("ADMIN-08.D PostgreSQL reaproveita modelo em outro evento e conserva histórico, autoria e replay", async () => {
  const c = await linkContext(), other = await linkContext(), model = await newLinkModel("Histórico HTTP"), key = randomUUID();
  const payload = {templateId:model.id,reason:'Planejamento do evento'};
  const initial = await addExperience(c,payload,key).expect(201);
  const x = initial.body.experience;
  assert.deepEqual(Object.keys(x).sort(), ['createdAt','eventId','id','lastQueueOrder','name','queueAcceptingEntries','templateId','updatedAt']);
  assert.equal(x.eventId,c.eventId);
  assert.equal(x.templateId,model.id);
  assert.equal(x.name,model.name);
  assert.equal(x.lastQueueOrder,'0');
  assert.equal(x.queueAcceptingEntries,true);
  const second = (await addExperience(other,payload).expect(201)).body.experience;
  assert.notEqual(second.id,x.id);
  assert.equal(second.eventId,other.eventId);
  assert.equal(second.templateId,model.id);
  problem(await addExperience(c,{templateId:model.id}),409,'EXPERIENCE_TEMPLATE_ALREADY_LINKED');
  const url = eventExperiences(c) + '/' + x.id;
  const rename = (body:object) => http().patch(url).set('Authorization',bearer(c.admin)).set('Idempotency-Key',randomUUID()).send(body);
  problem(await rename({name:'Indevida',templateId:randomUUID()}),400,'VALIDATION_ERROR');
  assert.equal((await rename({name:'Nome local'}).expect(200)).body.experience.templateId,model.id);
  assert.equal((await detail(c.admin,model.id).expect(200)).body.template.name,model.name);
  await edit(c.admin,model.id,draft('Nome global editado')).expect(200);
  await transition(c.admin,model.id,'archive').expect(200);
  assert.deepEqual((await addExperience(c,payload,key).expect(201)).body,initial.body);
  problem(await addExperience(c,{name:'Outro',reason:payload.reason},key),409,'IDEMPOTENCY_KEY_REUSED');
  const listed=(await structure(c).expect(200)).body.items.find((row:{id:string})=>row.id===x.id);
  assert.equal(listed.name,'Nome local');
  assert.equal(listed.templateId,model.id);
  assert.deepEqual(listed.stations,[]);
  assert.ok((await structure(other).expect(200)).body.items.some((row:{ id:string; name:string })=>row.id===second.id&&row.name===model.name));
  await assert.rejects(rig.pool.query('UPDATE experiences SET experience_template_id=NULL WHERE id=$1',[x.id]),
    {code:'23514',constraint:'experience_template_link_immutable'});
  await transition(c.admin,model.id,'reactivate').expect(200);
  assert.equal((await detail(c.admin,model.id).expect(200)).body.template.linkedEventCount,2);
  const {rows:[audit]}=await rig.pool.query(`SELECT actor_user_id,reason,metadata FROM audit_logs
    WHERE event_id=$1 AND action='admin_create_experience'`,[c.eventId]);
  assert.deepEqual(audit,{actor_user_id:c.admin.userId,reason:payload.reason,metadata:{
    objectId:x.id,entity:'experience',before:null,after:{name:model.name,templateId:model.id},
  }});
  assert.deepEqual(await linkedEffects(c,model.id,key),{linked:1,audits:1,intents:1});
  await rig.pool.query("UPDATE sessions SET revoked_at=clock_timestamp(),revocation_reason='fixture' WHERE id=$1",[c.admin.sessionId]);
  problem(await addExperience(c,payload,key),401,'SESSION_REVOKED');
});

for(const action of ['archive','edit'] as const) for(const linkFirst of [true,false]) test(
  'ADMIN-08.D PostgreSQL bloqueio real de '+action+', criação primeiro='+linkFirst, async()=>{
    const c=await linkContext(), model=await newLinkModel(action+' '+linkFirst), other=await admin();
    const key=randomUUID(), changed=draft('Nome atualizado '+linkFirst).name;
    const mutate=()=>action==='archive'?transition(other,model.id,'archive'):edit(other,model.id,{name:changed});
    const link=()=>addExperience(c,{templateId:model.id},key);
    const [first,second]=linkFirst?await rig.ordered(link,mutate):await rig.ordered(mutate,link);
    const creation=linkFirst?first:second, catalog=linkFirst?second:first;
    assert.equal(catalog.status,200);
    if(action==='archive'&&!linkFirst){
      problem(creation,409,'EXPERIENCE_TEMPLATE_ARCHIVED');
      assert.deepEqual(await linkedEffects(c,model.id,key),{linked:0,audits:0,intents:0});
    }else{
      assert.equal(creation.status,201);
      assert.equal(creation.body.experience.name,action==='edit'&&!linkFirst?changed:model.name);
      assert.deepEqual(await linkedEffects(c,model.id,key),{linked:1,audits:1,intents:1});
    }
});

test("ADMIN-08.D PostgreSQL serializa a duplicidade e retorna replay concorrente da mesma chave",async()=>{
  const c=await linkContext(), model=await newLinkModel('Duplicidade HTTP'), key=randomUUID();
  const [one,two]=await rig.ordered(()=>addExperience(c,{templateId:model.id},key),()=>addExperience(c,{templateId:model.id}));
  assert.equal(one.status,201);
  problem(two,409,'EXPERIENCE_TEMPLATE_ALREADY_LINKED');
  const other=await linkContext(), otherKey=randomUUID();
  const [a,b]=await rig.ordered(()=>addExperience(other,{templateId:model.id},otherKey),()=>addExperience(other,{templateId:model.id},otherKey));
  assert.equal(a.status,201);assert.equal(b.status,201);assert.deepEqual(b.body,a.body);
  assert.deepEqual(await linkedEffects(c,model.id,key),{linked:1,audits:1,intents:1});
  assert.deepEqual(await linkedEffects(other,model.id,otherKey),{linked:1,audits:1,intents:1});
});

test("ADMIN-08.D PostgreSQL revoga sessão enquanto a criação aguarda o evento",async()=>{
  const c=await linkContext(), model=await newLinkModel('Revogação HTTP'),key=randomUUID();
  const response=await rig.lockWait(c,()=>addExperience(c,{templateId:model.id},key),
    async client=>{await client.query("UPDATE sessions SET revoked_at=clock_timestamp(),revocation_reason='fixture' WHERE id=$1",[c.admin.sessionId]);});
  problem(response,401,'SESSION_REVOKED');
  assert.deepEqual(await linkedEffects(c,model.id,key),{linked:0,audits:0,intents:0});
});

test("ADMIN-08.D PostgreSQL revalida expiração durante espera pelo modelo",async()=>{
  const c=await linkContext(), model=await newLinkModel('Expiração HTTP'),key=randomUUID();
  let waiting:Promise<supertest.Response>|undefined;
  try{
    await withFixtureLockTransaction(await rig.pool.connect(),async blocker=>{
      await blocker.query('SELECT id FROM experience_templates WHERE id=$1 FOR UPDATE',[model.id]);
      const pid=(await blocker.query<{pid:number}>('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      const deadline=(await rig.pool.query<{at:string}>("UPDATE sessions SET expires_at=clock_timestamp()+interval '7 seconds' WHERE id=$1 RETURNING expires_at::text AS at",[c.admin.sessionId])).rows[0].at;
      waiting=Promise.resolve(addExperience(c,{templateId:model.id},key));
      void waiting.catch(()=>{});
      await waitForBlocker(pid,'FROM experience_templates');
      await rig.waitPast(deadline,pid);
    });
    assert.ok(waiting);
    problem(await waiting,401,'SESSION_EXPIRED');
  }finally{await Promise.allSettled([waiting]);}
  assert.deepEqual(await linkedEffects(c,model.id,key),{linked:0,audits:0,intents:0});
});

for (const expiresWhileBlocked of [false, true]) test(
  'ADMIN-08.D-R1 PostgreSQL revalida sessão após espera no INSERT: ' + (expiresWhileBlocked ? 'expirada' : 'vigente'), async () => {
    const c = await linkContext(), model = await newLinkModel('Espera no INSERT ' + expiresWhileBlocked);
    const originalKey = randomUUID(), key = randomUUID();
    const { body: { experience } } = await addExperience(c, {templateId:model.id}, originalKey).expect(201);
    const before = await rig.state(c);
    let pending: Promise<supertest.Response> | undefined;
    try {
      await withFixtureLockTransaction(await rig.pool.connect(), async blocker => {
        await blocker.query('SAVEPOINT remove_link');
        const deleted = await blocker.query('DELETE FROM experiences WHERE id=$1 AND event_id=$2 RETURNING id',
          [experience.id, c.eventId]);
        assert.deepEqual(deleted.rows, [{ id: experience.id }]);
        const pid = (await blocker.query<{pid:number}>('SELECT pg_backend_pid() AS pid')).rows[0].pid;
        const deadline = expiresWhileBlocked ? (await rig.pool.query<{at:string}>(
          "UPDATE sessions SET expires_at=clock_timestamp()+interval '8 seconds' WHERE id=$1 RETURNING expires_at::text AS at",
          [c.admin.sessionId])).rows[0].at : null;
        pending = Promise.resolve(addExperience(c, {templateId:model.id}, key));
        void pending.catch(() => {});
        await waitForBlocker(pid, 'INSERT INTO experiences(id,event_id,name,experience_template_id');
        if (deadline) await rig.waitPast(deadline, pid);
        assert.equal(await isBlockedBy(pid, 'INSERT INTO experiences(id,event_id,name,experience_template_id'), true);
        await blocker.query('ROLLBACK TO SAVEPOINT remove_link');
      });
      assert.ok(pending);
      const response = await pending;
      if (expiresWhileBlocked) problem(response, 401, 'SESSION_EXPIRED');
      else problem(response, 409, 'EXPERIENCE_TEMPLATE_ALREADY_LINKED');
    } finally { await Promise.allSettled([pending]); }
    assert.deepEqual(await rig.state(c), before);
    assert.deepEqual(await linkedEffects(c, model.id, originalKey), {linked:1,audits:1,intents:1});
    assert.deepEqual(await linkedEffects(c, model.id, key), {linked:1,audits:1,intents:0});
  },
);

test("ADMIN-08.D PostgreSQL conserva restrições de histórico e corte estrutural",async()=>{
  const history=await linkContext(), closed=await linkContext(), model=await newLinkModel('Restrições HTTP'), key=randomUUID();
  await rig.person(history,'finished');
  await rig.pool.query("UPDATE events SET status='closed' WHERE id=$1",[closed.eventId]);
  problem(await addExperience(history,{templateId:model.id},key),409,'EVENT_CONFIGURATION_LOCKED');
  problem(await addExperience(closed,{templateId:model.id},key),409,'EVENT_OPERATION_ENDED');
  for(const c of [history,closed])assert.deepEqual(await linkedEffects(c,model.id,key),{linked:0,audits:0,intents:0});
});

test("ADMIN-08.D PostgreSQL falha antes do commit reverte vínculo, auditoria e reserva",async()=>{
  const c=await linkContext(), model=await newLinkModel('Rollback HTTP'), key=randomUUID();
  const transaction=rig.database.transaction.bind(rig.database);
  let reached=false;
  rig.database.transaction=(callback,config)=>transaction(async tx=>{
    const result=await callback(tx);
    if(config?.isolationLevel==='read committed'){
      reached=true;
      await tx.execute(sql`SELECT 1/0`);
    }
    return result;
  },config);
  try{
    problem(await addExperience(c,{templateId:model.id},key),500,'INTERNAL_SERVER_ERROR');
    assert.equal(reached,true);
    assert.deepEqual(await linkedEffects(c,model.id,key),{linked:0,audits:0,intents:0});
  }finally{rig.database.transaction=transaction;}
  await addExperience(c,{templateId:model.id},key).expect(201);
  assert.deepEqual(await linkedEffects(c,model.id,key),{linked:1,audits:1,intents:1});
});
