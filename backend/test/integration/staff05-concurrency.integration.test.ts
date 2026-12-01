import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { devNull } from "node:os";
import { after, before, test } from "node:test";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../../src/database/schema";
import { ProblemException } from "../../src/common/errors/problem.exception";
import { assertSafeStaffEntryCallsSchemaDatabase } from "./test-db-guard";

// Campanha PostgreSQL dedicada da STAFF-05 (NÃO usar arenago_events_test, pois linhas
// comprometidas de external_entry_calls são imutáveis pelos triggers da migration 0008).
// Exige NODE_ENV=test, opt-in STAFF05_POSTGRES_CONCURRENCY_TEST=authorized-local e 3 URLs
// idênticas apontando exclusivamente para 127.0.0.1:55432/arenago_staff_homolog_20261111.
function authorizedDatabaseUrl(): string {
  if (process.env.NODE_ENV !== "test" || process.env.STAFF05_POSTGRES_CONCURRENCY_TEST !== "authorized-local") {
    throw new Error("Campanha PostgreSQL da STAFF-05 exige NODE_ENV=test e STAFF05_POSTGRES_CONCURRENCY_TEST=authorized-local.");
  }
  const urls = ["DATABASE_URL", "DATABASE_DIRECT_URL", "EVENTS_TEST_DATABASE_URL"].map((name) =>
    assertSafeStaffEntryCallsSchemaDatabase(process.env[name]),
  );
  const parsed = new URL(urls[0]);
  if (
    urls.some((value) => value !== urls[0])
    || parsed.hostname !== "127.0.0.1"
    || parsed.port !== "55432"
    || parsed.pathname !== "/arenago_staff_homolog_20261111"
    || parsed.search
    || parsed.hash
  ) {
    throw new Error("Configuração PostgreSQL da STAFF-05 exige 127.0.0.1:55432/arenago_staff_homolog_20261111.");
  }
  return urls[0];
}

const connectionString = authorizedDatabaseUrl();
process.env.DOTENV_CONFIG_PATH = devNull;

const poolConfig = {
  connectionString,
  ssl: false as const,
  max: 4,
  connectionTimeoutMillis: 3000,
  statement_timeout: 10000,
  lock_timeout: 8000,
};

const fixturePool = new Pool(poolConfig);
const poolA = new Pool(poolConfig);
const poolB = new Pool(poolConfig);
const dbA = drizzle(poolA, { schema });
const dbB = drizzle(poolB, { schema });

const created = { eventsWithoutExternalCalls: [] as string[], usersWithoutExternalCalls: [] as string[] };
const expiresAt = new Date("2099-01-01T00:00:00.000Z");
const baseOrder = 9007199254742000n;

before(async () => {
  const row = (await fixturePool.query("SELECT current_database() AS name, inet_server_port() AS port")).rows[0];
  assert.deepEqual(row, { name: "arenago_staff_homolog_20261111", port: 55432 });
  assert.ok(
    (await fixturePool.query("SELECT to_regclass('public.external_entry_calls') AS name")).rows[0]?.name,
    "Migration 0008 precisa estar aplicada no banco dedicado.",
  );
});

after(async () => {
  const errors: unknown[] = [];
  if (created.eventsWithoutExternalCalls.length > 0) {
    const client = await fixturePool.connect();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE participations SET current_queue_entry_id=NULL WHERE event_id=ANY($1::uuid[])", [created.eventsWithoutExternalCalls]);
      await client.query("DELETE FROM service_sessions s USING queue_entries q WHERE s.queue_entry_id=q.id AND q.event_id=ANY($1::uuid[])", [created.eventsWithoutExternalCalls]);
      await client.query("DELETE FROM queue_entries WHERE event_id=ANY($1::uuid[])", [created.eventsWithoutExternalCalls]);
      await client.query("DELETE FROM participations WHERE event_id=ANY($1::uuid[])", [created.eventsWithoutExternalCalls]);
      await client.query("DELETE FROM stations s USING experiences x WHERE s.experience_id=x.id AND x.event_id=ANY($1::uuid[])", [created.eventsWithoutExternalCalls]);
      await client.query("DELETE FROM experiences WHERE event_id=ANY($1::uuid[])", [created.eventsWithoutExternalCalls]);
      await client.query("DELETE FROM audit_logs WHERE event_id=ANY($1::uuid[])", [created.eventsWithoutExternalCalls]);
      await client.query("DELETE FROM user_roles WHERE event_id=ANY($1::uuid[])", [created.eventsWithoutExternalCalls]);
      await client.query("DELETE FROM events WHERE id=ANY($1::uuid[])", [created.eventsWithoutExternalCalls]);
      await client.query("DELETE FROM idempotency_operations WHERE actor_user_id=ANY($1::uuid[])", [created.usersWithoutExternalCalls]);
      await client.query("DELETE FROM sessions WHERE user_id=ANY($1::uuid[])", [created.usersWithoutExternalCalls]);
      await client.query("DELETE FROM users WHERE id=ANY($1::uuid[])", [created.usersWithoutExternalCalls]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      errors.push(error);
    } finally {
      client.release();
    }
  }
  for (const res of await Promise.allSettled([poolA.end(), poolB.end(), fixturePool.end()])) {
    if (res.status === "rejected") errors.push(res.reason);
  }
  if (errors.length) throw new AggregateError(errors, "Falha no encerramento da suíte STAFF-05.");
});

async function createSyntheticUser(withExternalCallFlag = false): Promise<{ userId: string; sessionId: string }> {
  const userId = randomUUID();
  const sessionId = randomUUID();
  await fixturePool.query(
    `INSERT INTO users(id,name,email,password_hash,email_verified_at,is_active,created_at,updated_at)
     VALUES($1,'STAFF05 Sintético',$2,'fixture-hash',clock_timestamp(),true,clock_timestamp(),clock_timestamp())`,
    [userId, `staff05-${userId}@example.test`],
  );
  await fixturePool.query(
    `INSERT INTO sessions(id,user_id,expires_at,last_activity_at,created_at)
     VALUES($1,$2,clock_timestamp()+interval '2 hours',clock_timestamp(),clock_timestamp())`,
    [sessionId, userId],
  );
  if (!withExternalCallFlag) created.usersWithoutExternalCalls.push(userId);
  return { userId, sessionId };
}

async function createSyntheticEvent(options: {
  externalQueueEnabled?: boolean;
  deadlineOffsetSql?: string;
  withExternalCalls?: boolean;
} = {}) {
  const eventId = randomUUID();
  const deadlineExpr = options.deadlineOffsetSql ?? "clock_timestamp() + interval '90 minutes'";
  await fixturePool.query(
    `INSERT INTO events(id,name,access_code_normalized,timezone,starts_at,official_ends_at,operational_deadline_at,
      status,external_queue_enabled,external_last_order,created_at,updated_at)
     VALUES($1,'STAFF-05 Evento Concorrência',$2,'America/Sao_Paulo',
      clock_timestamp()-interval '1 hour',clock_timestamp()+interval '1 hour',
      ${deadlineExpr},'open',$3,0,clock_timestamp(),clock_timestamp())`,
    [eventId, `ST05-${eventId.slice(0, 12).toUpperCase()}`, Boolean(options.externalQueueEnabled)],
  );
  if (!options.withExternalCalls) created.eventsWithoutExternalCalls.push(eventId);
  return eventId;
}

async function grantStaff(userId: string, eventId: string) {
  await fixturePool.query(
    `INSERT INTO user_roles(id,user_id,role,event_id,granted_at) VALUES($1,$2,'staff',$3,clock_timestamp())`,
    [randomUUID(), userId, eventId],
  );
}

async function createExperienceWithStations(eventId: string, stationCount = 2) {
  const experienceId = randomUUID();
  await fixturePool.query(
    `INSERT INTO experiences(id,event_id,name,queue_accepting_entries,last_queue_order,created_at,updated_at)
     VALUES($1,$2,'Just Dance Concorrência',true,$3,clock_timestamp(),clock_timestamp())`,
    [experienceId, eventId, baseOrder.toString()],
  );
  const stationIds: string[] = [];
  for (let i = 1; i <= stationCount; i++) {
    const stationId = randomUUID();
    stationIds.push(stationId);
    await fixturePool.query(
      `INSERT INTO stations(id,experience_id,label,availability,created_at,updated_at)
       VALUES($1,$2,$3,'available',clock_timestamp(),clock_timestamp())`,
      [stationId, experienceId, `Estação ${i}`],
    );
  }
  return { experienceId, stationIds };
}

async function enqueueActiveParticipant(eventId: string, experienceId: string, orderOffset: bigint, trackCleanup = true) {
  const { userId } = await createSyntheticUser(!trackCleanup);
  const participationId = randomUUID();
  const queueEntryId = randomUUID();
  const queueOrder = (baseOrder + orderOffset).toString();
  await fixturePool.query(
    `INSERT INTO participations(id,user_id,event_id,status,joined_at,arena_entered_at)
     VALUES($1,$2,$3,'active',clock_timestamp(),clock_timestamp())`,
    [participationId, userId, eventId],
  );
  await fixturePool.query(
    `INSERT INTO queue_entries(id,participation_id,event_id,experience_id,queue_order,status,entered_at)
     VALUES($1,$2,$3,$4,$5,'waiting',clock_timestamp())`,
    [queueEntryId, participationId, eventId, experienceId, queueOrder],
  );
  await fixturePool.query(
    `UPDATE participations SET current_queue_entry_id=$1 WHERE id=$2`,
    [queueEntryId, participationId],
  );
  await fixturePool.query(
    `UPDATE experiences SET last_queue_order=GREATEST(last_queue_order, $1::bigint) WHERE id=$2`,
    [queueOrder, experienceId],
  );
  return { userId, participationId, queueEntryId, queueOrder };
}

async function enqueueWaitingExternalParticipant(eventId: string, externalOrder: number) {
  const { userId } = await createSyntheticUser(true);
  const participationId = randomUUID();
  await fixturePool.query(
    `INSERT INTO participations(id,user_id,event_id,status,joined_at,external_queue_order)
     VALUES($1,$2,$3,'waiting',clock_timestamp(),$4)`,
    [participationId, userId, eventId, String(externalOrder)],
  );
  await fixturePool.query(
    `UPDATE events SET external_last_order=GREATEST(external_last_order, $1::bigint) WHERE id=$2`,
    [String(externalOrder), eventId],
  );
  return { userId, participationId };
}

test("STAFF-05 PG 1: duas estações chamam simultaneamente com 2 aguardando e com apenas 1 aguardando (FIFO estrito)", async () => {
  const { CallNextService } = await import("../../src/events/call-next.service");
  const callerA = new CallNextService(dbA);
  const callerB = new CallNextService(dbB);

  const eventId = await createSyntheticEvent();
  const staff1 = await createSyntheticUser();
  const staff2 = await createSyntheticUser();
  await grantStaff(staff1.userId, eventId);
  await grantStaff(staff2.userId, eventId);
  const { experienceId, stationIds } = await createExperienceWithStations(eventId, 2);

  const p1 = await enqueueActiveParticipant(eventId, experienceId, 1n);
  const p2 = await enqueueActiveParticipant(eventId, experienceId, 2n);
  const p3 = await enqueueActiveParticipant(eventId, experienceId, 3n);

  // Rodada 1a: 2 estações chamam ao mesmo tempo (>=2 aguardando)
  const [res1, res2] = await Promise.all([
    callerA.callNext({ staffUserId: staff1.userId, eventId, experienceId, stationId: stationIds[0], idempotencyKey: randomUUID(), expiresAt }),
    callerB.callNext({ staffUserId: staff2.userId, eventId, experienceId, stationId: stationIds[1], idempotencyKey: randomUUID(), expiresAt }),
  ]);
  assert.equal(res1.kind, "created");
  assert.equal(res2.kind, "created");
  if (res1.kind === "created" && res2.kind === "created") {
    const calledIds = [res1.serviceSession.queueEntryId, res2.serviceSession.queueEntryId].sort();
    assert.deepEqual(calledIds, [p1.queueEntryId, p2.queueEntryId].sort());
  }

  // Libera Estação 0 e Estação 1 concluindo via CompleteService ou marcando diretamente para testar a rodada com 1 aguardando
  const { CompleteService } = await import("../../src/events/complete.service");
  const completer = new CompleteService(dbA);
  if (res1.kind === "created") {
    await completer.complete({ staffUserId: staff1.userId, eventId, serviceSessionId: res1.serviceSession.id, idempotencyKey: randomUUID(), expiresAt });
  }
  if (res2.kind === "created") {
    await completer.complete({ staffUserId: staff2.userId, eventId, serviceSessionId: res2.serviceSession.id, idempotencyKey: randomUUID(), expiresAt });
  }

  // Rodada 1b: 2 estações livres disputam o único restante (p3)
  const [singleA, singleB] = await Promise.all([
    callerA.callNext({ staffUserId: staff1.userId, eventId, experienceId, stationId: stationIds[0], idempotencyKey: randomUUID(), expiresAt }),
    callerB.callNext({ staffUserId: staff2.userId, eventId, experienceId, stationId: stationIds[1], idempotencyKey: randomUUID(), expiresAt }),
  ]);
  const createdCount = [singleA, singleB].filter((r) => r.kind === "created").length;
  const emptyCount = [singleA, singleB].filter((r) => r.kind === "queue_empty").length;
  assert.equal(createdCount, 1);
  assert.equal(emptyCount, 1);

  const persisted = await fixturePool.query<{ queue_entry_id: string }>(
    `SELECT queue_entry_id FROM service_sessions WHERE experience_id=$1 AND status='pending'`,
    [experienceId],
  );
  assert.equal(persisted.rows.length, 1);
  assert.equal(persisted.rows[0].queue_entry_id, p3.queueEntryId);
});

test("STAFF-05 PG 2: duas chamadas concorrentes para a mesma estação criam no máximo uma sessão pendente", async () => {
  const { CallNextService } = await import("../../src/events/call-next.service");
  const callerA = new CallNextService(dbA);
  const callerB = new CallNextService(dbB);

  const eventId = await createSyntheticEvent();
  const staff1 = await createSyntheticUser();
  const staff2 = await createSyntheticUser();
  await grantStaff(staff1.userId, eventId);
  await grantStaff(staff2.userId, eventId);
  const { experienceId, stationIds } = await createExperienceWithStations(eventId, 1);
  await enqueueActiveParticipant(eventId, experienceId, 1n);
  await enqueueActiveParticipant(eventId, experienceId, 2n);

  const [r1, r2] = await Promise.all([
    callerA.callNext({ staffUserId: staff1.userId, eventId, experienceId, stationId: stationIds[0], idempotencyKey: randomUUID(), expiresAt }),
    callerB.callNext({ staffUserId: staff2.userId, eventId, experienceId, stationId: stationIds[0], idempotencyKey: randomUUID(), expiresAt }),
  ]);
  assert.equal([r1, r2].filter((r) => r.kind === "created").length, 1);
  assert.equal([r1, r2].filter((r) => r.kind === "station_has_pending_call").length, 1);
});

test("STAFF-05 PG 3: duas chamadas concorrentes no Controle de Entrada garantem única external_entry_calls pending", async () => {
  const { EventsService } = await import("../../src/events/events.service");
  const { StaffEntryCallService } = await import("../../src/participations/staff-entry-call.service");
  const entryA = new StaffEntryCallService(dbA, new EventsService(dbA));
  const entryB = new StaffEntryCallService(dbB, new EventsService(dbB));

  const eventId = await createSyntheticEvent({ externalQueueEnabled: true, withExternalCalls: true });
  const staff1 = await createSyntheticUser(true);
  const staff2 = await createSyntheticUser(true);
  await grantStaff(staff1.userId, eventId);
  await grantStaff(staff2.userId, eventId);
  const p1 = await enqueueWaitingExternalParticipant(eventId, 1);
  await enqueueWaitingExternalParticipant(eventId, 2);

  const settled = await Promise.allSettled([
    entryA.execute("call", { userId: staff1.userId, sessionId: staff1.sessionId, eventId, idempotencyKey: randomUUID(), expiresAt }),
    entryB.execute("call", { userId: staff2.userId, sessionId: staff2.sessionId, eventId, idempotencyKey: randomUUID(), expiresAt }),
  ]);
  const wins = settled.filter((s) => s.status === "fulfilled");
  const fails = settled.filter((s) => s.status === "rejected");
  assert.equal(wins.length, 1);
  assert.equal(fails.length, 1);
  const err = (fails[0] as PromiseRejectedResult).reason;
  assert.ok(err instanceof ProblemException && (err.getResponse() as { code: string }).code === "ENTRY_CALL_PENDING");

  const pendingCalls = await fixturePool.query<{ participation_id: string }>(
    `SELECT participation_id FROM external_entry_calls WHERE event_id=$1 AND status='pending'`,
    [eventId],
  );
  assert.equal(pendingCalls.rows.length, 1);
  assert.equal(pendingCalls.rows[0].participation_id, p1.participationId);
});

test("STAFF-05 PG 4: resoluções terminais concorrentes (Estação e Controle de Entrada) produzem resultado único", async () => {
  const { CallNextService } = await import("../../src/events/call-next.service");
  const { CompleteService } = await import("../../src/events/complete.service");
  const { AbsentService } = await import("../../src/events/absent.service");
  const { CalledRemovalService } = await import("../../src/events/staff-called-removal.service");
  const { EventsService } = await import("../../src/events/events.service");
  const { StaffEntryCallService } = await import("../../src/participations/staff-entry-call.service");

  // 4a) Estação: complete vs absent vs remove
  const eventId = await createSyntheticEvent();
  const staff1 = await createSyntheticUser();
  const staff2 = await createSyntheticUser();
  await grantStaff(staff1.userId, eventId);
  await grantStaff(staff2.userId, eventId);
  const { experienceId, stationIds } = await createExperienceWithStations(eventId, 1);
  await enqueueActiveParticipant(eventId, experienceId, 1n);

  const called = await new CallNextService(dbA).callNext({
    staffUserId: staff1.userId, eventId, experienceId, stationId: stationIds[0], idempotencyKey: randomUUID(), expiresAt,
  });
  assert.equal(called.kind, "created");
  if (called.kind !== "created") return;

  const [rComplete, rAbsent, rRemove] = await Promise.all([
    new CompleteService(dbA).complete({ staffUserId: staff1.userId, eventId, serviceSessionId: called.serviceSession.id, idempotencyKey: randomUUID(), expiresAt }),
    new AbsentService(dbB).absent({ staffUserId: staff2.userId, eventId, serviceSessionId: called.serviceSession.id, idempotencyKey: randomUUID(), expiresAt }),
    new CalledRemovalService(dbA).remove({ staffUserId: staff1.userId, eventId, serviceSessionId: called.serviceSession.id, idempotencyKey: randomUUID(), expiresAt }),
  ]);
  assert.equal([rComplete, rAbsent, rRemove].filter((r) => r.kind === "completed").length, 1);
  assert.equal([rComplete, rAbsent, rRemove].filter((r) => r.kind === "service_not_pending").length, 2);

  // 4b) Controle de Entrada: confirm vs absent vs remove
  const extEventId = await createSyntheticEvent({ externalQueueEnabled: true, withExternalCalls: true });
  const extStaff1 = await createSyntheticUser(true);
  const extStaff2 = await createSyntheticUser(true);
  await grantStaff(extStaff1.userId, extEventId);
  await grantStaff(extStaff2.userId, extEventId);
  await enqueueWaitingExternalParticipant(extEventId, 1);

  const entryServiceA = new StaffEntryCallService(dbA, new EventsService(dbA));
  const entryServiceB = new StaffEntryCallService(dbB, new EventsService(dbB));
  const extCall = await entryServiceA.execute("call", { userId: extStaff1.userId, sessionId: extStaff1.sessionId, eventId: extEventId, idempotencyKey: randomUUID(), expiresAt });
  const extSettled = await Promise.allSettled([
    entryServiceA.execute("confirm", { userId: extStaff1.userId, sessionId: extStaff1.sessionId, eventId: extEventId, callId: extCall.call.id, idempotencyKey: randomUUID(), expiresAt }),
    entryServiceB.execute("absent", { userId: extStaff2.userId, sessionId: extStaff2.sessionId, eventId: extEventId, callId: extCall.call.id, idempotencyKey: randomUUID(), expiresAt }),
    entryServiceA.execute("remove", { userId: extStaff1.userId, sessionId: extStaff1.sessionId, eventId: extEventId, callId: extCall.call.id, idempotencyKey: randomUUID(), expiresAt }),
  ]);
  assert.equal(extSettled.filter((s) => s.status === "fulfilled").length, 1);
  assert.equal(extSettled.filter((s) => s.status === "rejected").length, 2);
});

test("STAFF-05 PG 5: chamada concorrente com alteração de disponibilidade preserva coerência sem pendência em estação indisponível", async () => {
  const { CallNextService } = await import("../../src/events/call-next.service");
  const { StationAvailabilityService } = await import("../../src/events/station-availability.service");

  const eventId = await createSyntheticEvent();
  const staff1 = await createSyntheticUser();
  const staff2 = await createSyntheticUser();
  await grantStaff(staff1.userId, eventId);
  await grantStaff(staff2.userId, eventId);
  const { experienceId, stationIds } = await createExperienceWithStations(eventId, 1);
  await enqueueActiveParticipant(eventId, experienceId, 1n);

  const [callRes, availRes] = await Promise.all([
    new CallNextService(dbA).callNext({ staffUserId: staff1.userId, eventId, experienceId, stationId: stationIds[0], idempotencyKey: randomUUID(), expiresAt }),
    new StationAvailabilityService(dbB).setAvailability({
      actorUserId: staff2.userId, sessionId: staff2.sessionId, eventId, stationId: stationIds[0], availability: "unavailable",
    }),
  ]);
  if (callRes.kind === "created") {
    assert.equal(availRes.kind, "pending_call");
  } else {
    assert.equal(callRes.kind, "station_unavailable");
    assert.equal(availRes.kind, "updated");
  }
});

test("STAFF-05 PG 6: ciclo de vida da participação concorrente (LOCK-01) executa sem deadlock entre finish e criação/admissão", async () => {
  const { ParticipationLifecycleService } = await import("../../src/participations/participation-lifecycle.service");
  const { CompleteService } = await import("../../src/events/complete.service");
  const { CallNextService } = await import("../../src/events/call-next.service");

  const eventId = await createSyntheticEvent();
  const staff1 = await createSyntheticUser();
  await grantStaff(staff1.userId, eventId);
  const { experienceId, stationIds } = await createExperienceWithStations(eventId, 1);
  const participant = await enqueueActiveParticipant(eventId, experienceId, 1n);

  const called = await new CallNextService(dbA).callNext({
    staffUserId: staff1.userId, eventId, experienceId, stationId: stationIds[0], idempotencyKey: randomUUID(), expiresAt,
  });
  assert.equal(called.kind, "created");
  if (called.kind !== "created") return;

  const [finishRes, completeRes] = await Promise.all([
    new ParticipationLifecycleService(dbA).finish({ userId: participant.userId, participationId: participant.participationId, idempotencyKey: randomUUID(), expiresAt }),
    new CompleteService(dbB).complete({ staffUserId: staff1.userId, eventId, serviceSessionId: called.serviceSession.id, idempotencyKey: randomUUID(), expiresAt }),
  ]);
  assert.equal(finishRes.kind, "changed");
  assert.ok(completeRes.kind === "completed" || completeRes.kind === "service_not_pending");
});

test("STAFF-05 PG 7: D06 concorrente com chamada externa preserva clock_timestamp (>= called_at) sem HTTP 500", async () => {
  const { EventsService } = await import("../../src/events/events.service");
  const { ParticipationsService } = await import("../../src/participations/participations.service");
  const { StaffEntryCallService } = await import("../../src/participations/staff-entry-call.service");
  const { StaffEntryService } = await import("../../src/participations/staff-entry.service");

  const eventId = await createSyntheticEvent({ externalQueueEnabled: true, withExternalCalls: true });
  const staff1 = await createSyntheticUser(true);
  const staff2 = await createSyntheticUser(true);
  await grantStaff(staff1.userId, eventId);
  await grantStaff(staff2.userId, eventId);
  await enqueueWaitingExternalParticipant(eventId, 1);
  await enqueueWaitingExternalParticipant(eventId, 2);

  const eventsA = new EventsService(dbA);
  const eventsB = new EventsService(dbB);
  const entryCall = new StaffEntryCallService(dbA, eventsA);
  const entryCtrl = new StaffEntryService(dbB, eventsB, new ParticipationsService(dbB, eventsB));

  // Execução concorrente imediata no mesmo milissegundo/microssegundos: call-next vs D06 disable
  const [callRes, toggleRes] = await Promise.allSettled([
    entryCall.execute("call", { userId: staff1.userId, sessionId: staff1.sessionId, eventId, idempotencyKey: randomUUID(), expiresAt }),
    entryCtrl.setEnabled({ userId: staff2.userId, sessionId: staff2.sessionId, eventId, idempotencyKey: randomUUID(), expiresAt, enabled: false }),
  ]);
  assert.equal(toggleRes.status, "fulfilled", "D06 não deve falhar com HTTP 500 por precisão temporal");
  if (callRes.status === "fulfilled") {
    const callState = (await fixturePool.query<{ status: string }>(
      `SELECT status FROM external_entry_calls WHERE id=$1`,
      [callRes.value.call.id],
    )).rows[0];
    assert.equal(callState.status, "canceled");
  }
});

test("STAFF-05 PG 8: revalidação temporal após espera por lock rejeita chamada se prazo operacional vencer", async () => {
  const { CallNextService } = await import("../../src/events/call-next.service");
  const eventId = await createSyntheticEvent({ deadlineOffsetSql: "clock_timestamp() + interval '150 milliseconds'" });
  const staff1 = await createSyntheticUser();
  await grantStaff(staff1.userId, eventId);
  const { experienceId, stationIds } = await createExperienceWithStations(eventId, 1);
  await enqueueActiveParticipant(eventId, experienceId, 1n);

  const lockClient = await fixturePool.connect();
  try {
    await lockClient.query("BEGIN");
    await lockClient.query(`SELECT id FROM experiences WHERE id=$1 FOR UPDATE`, [experienceId]);

    const pendingCall = new CallNextService(dbA).callNext({
      staffUserId: staff1.userId, eventId, experienceId, stationId: stationIds[0], idempotencyKey: randomUUID(), expiresAt,
    });
    // Segura o lock real de experiência até ultrapassar o prazo de 150 ms no servidor PostgreSQL
    await new Promise((resolve) => setTimeout(resolve, 260));
    await lockClient.query("COMMIT");

    const outcome = await pendingCall;
    assert.equal(outcome.kind, "event_ended");
  } finally {
    await lockClient.query("ROLLBACK").catch(() => {});
    lockClient.release();
  }
});
