import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { devNull } from "node:os";
import { after, before, test } from "node:test";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolClient } from "pg";
import * as schema from "../../src/database/schema";
import { ProblemException } from "../../src/common/errors/problem.exception";
import { assertSafeStaffEntryCallsSchemaDatabase } from "./test-db-guard";

// Campanha PostgreSQL dedicada da STAFF-05 (NÃO usar arenago_events_test, pois linhas
// comprometidas de external_entry_calls são imutáveis pelos triggers da migration 0008).
// Compatível com `npm run test:integration`: sem STAFF05_POSTGRES_CONCURRENCY_TEST definido,
// os cenários ficam explicitamente ignorados (skip) sem falhar campanhas destinadas a outros bancos.
// Quando qualquer valor for definido em STAFF05_POSTGRES_CONCURRENCY_TEST, exige estritamente
// `authorized-local`, NODE_ENV=test e as 3 URLs idênticas para 127.0.0.1:55432/arenago_staff_homolog_20261111.
const staff05OptIn = process.env.STAFF05_POSTGRES_CONCURRENCY_TEST;
const skipOption: { skip: string } | Record<string, never> = staff05OptIn === undefined
  ? { skip: "STAFF05_POSTGRES_CONCURRENCY_TEST=authorized-local não definido para campanha dedicada." }
  : {};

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

type Database = NodePgDatabase<typeof schema>;

let fixturePool: Pool;
let poolA: Pool;
let poolB: Pool;
let dbA: Database;
let dbB: Database;

const created = { eventsWithoutExternalCalls: [] as string[], usersWithoutExternalCalls: [] as string[] };
const expiresAt = new Date("2099-01-01T00:00:00.000Z");
const baseOrder = 9007199254742000n;

before(async () => {
  if (staff05OptIn === undefined) return;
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
  fixturePool = new Pool(poolConfig);
  poolA = new Pool(poolConfig);
  poolB = new Pool(poolConfig);
  dbA = drizzle(poolA, { schema });
  dbB = drizzle(poolB, { schema });

  const row = (await fixturePool.query("SELECT current_database() AS name, inet_server_port() AS port")).rows[0];
  assert.deepEqual(row, { name: "arenago_staff_homolog_20261111", port: 55432 });
  assert.ok(
    (await fixturePool.query("SELECT to_regclass('public.external_entry_calls') AS name")).rows[0]?.name,
    "Migration 0008 precisa estar aplicada no banco dedicado.",
  );
});

after(async () => {
  if (staff05OptIn === undefined || !fixturePool) return;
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
  for (const res of await Promise.allSettled([poolA?.end(), poolB?.end(), fixturePool?.end()])) {
    if (res.status === "rejected") errors.push(res.reason);
  }
  if (errors.length) throw new AggregateError(errors, "Falha no encerramento da suíte STAFF-05.");
});

async function waitForBlocking(operationPid: number, blockerPid: number, eventId?: string) {
  const until = Date.now() + 4000;
  while (Date.now() < until) {
    const row = (await fixturePool.query<{ blocked: boolean; inTime: boolean }>(
      'SELECT $2::integer = ANY(pg_blocking_pids($1::integer)) AS blocked, CASE WHEN $3::uuid IS NULL THEN true ELSE (SELECT clock_timestamp() < operational_deadline_at FROM events WHERE id=$3::uuid) END AS "inTime"',
      [operationPid, blockerPid, eventId ?? null],
    )).rows[0];
    if (row.blocked) {
      assert.equal(row.inTime, true, "A contenção precisa ser observada dentro da janela.");
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail("A conexão específica não aguardou o bloqueador esperado.");
}

function capture<T>(operation: Promise<T>) {
  return operation.then(value => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }));
}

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
  officialEndsOffsetSql?: string;
  deadlineOffsetSql?: string;
  withExternalCalls?: boolean;
} = {}) {
  const eventId = randomUUID();
  const officialEndsExpr = options.officialEndsOffsetSql ?? "clock_timestamp() + interval '1 hour'";
  const deadlineExpr = options.deadlineOffsetSql ?? "clock_timestamp() + interval '90 minutes'";
  await fixturePool.query(
    `INSERT INTO events(id,name,access_code_normalized,timezone,starts_at,official_ends_at,operational_deadline_at,
      status,external_queue_enabled,external_last_order,created_at,updated_at)
     VALUES($1,'STAFF-05 Evento Concorrência',$2,'America/Sao_Paulo',
      clock_timestamp()-interval '1 hour',${officialEndsExpr},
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
  const { userId, sessionId } = await createSyntheticUser(!trackCleanup);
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
  return { userId, sessionId, participationId, queueEntryId, queueOrder };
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

for (const path of ["confirm", "batch"] as const) {
  for (const editFirst of [true, false]) {
    test(`ADMIN-11.G-R3 STAFF-05: ${path}, ${editFirst ? "edição antes da entrada" : "edição depois da entrada"}`, skipOption, async () => {
      const { EventsService } = await import("../../src/events/events.service");
      const { StaffEntryCallService } = await import("../../src/participations/staff-entry-call.service");
      const { StaffEntryService } = await import("../../src/participations/staff-entry.service");
      const { ParticipationsService } = await import("../../src/participations/participations.service");
      const eventId = await createSyntheticEvent({ externalQueueEnabled: true, withExternalCalls: true });
      const staff = await createSyntheticUser(true);
      await grantStaff(staff.userId, eventId);
      await createExperienceWithStations(eventId, 1);
      const target = await enqueueWaitingExternalParticipant(eventId, 1);
      const other = path === "batch" ? await enqueueWaitingExternalParticipant(eventId, 2) : undefined;
      const versionId = randomUUID();
      await fixturePool.query(
        "INSERT INTO questionnaire_versions(id,version,definition,created_at) VALUES($1,$2,'{}',clock_timestamp())",
        [versionId, `gr3-${versionId}`],
      );
      for (const person of other ? [target, other] : [target]) {
        await fixturePool.query(`INSERT INTO profiles(user_id,birth_date,gender,education,market_knowledge,market_interest,
          questionnaire_version_id,completed_at,created_at,updated_at)
          VALUES($1,(CURRENT_DATE-interval '10 years')::date,'Masculino','Superior','Conheço um pouco.','Sim, tenho interesse.',
            $2,clock_timestamp(),clock_timestamp(),clock_timestamp())`, [person.userId, versionId]);
        await fixturePool.query(`INSERT INTO participation_profile_snapshots(participation_id,questionnaire_version_id,
          answers,games_snapshot,captured_at,age_band_at_event)
          VALUES($1,$2,'{"schemaVersion":1}','[]',clock_timestamp(),$3)`,
        [person.participationId, versionId, person === other ? "25_34" : null]);
      }
      const base = { ...staff, eventId, expiresAt };
      // A mesma preparação cria a chamada a confirmar ou a cancelar na liberação em lote.
      const called = await new StaffEntryCallService(dbA, new EventsService(dbA))
        .execute("call", { ...base, idempotencyKey: randomUUID() });
      const request = { ...base, idempotencyKey: randomUUID() };
      const run = (db: Database) => {
        const events = new EventsService(db);
        return path === "confirm"
          ? new StaffEntryCallService(db, events).execute("confirm", { ...request, callId: called.call.id })
          : new StaffEntryService(db, events, new ParticipationsService(db, events)).setEnabled({ ...request, enabled: false });
      };
      const editClient = await poolB.connect();
      let entryClient: PoolClient | undefined;
      let pendingEntry: ReturnType<typeof capture<unknown>> | undefined;
      let pendingEdit: ReturnType<typeof capture<unknown>> | undefined;
      let resumeCommit!: () => void;
      const canCommit = new Promise<void>(resolve => { resumeCommit = resolve; });
      const errors: unknown[] = [];
      try {
        entryClient = await poolA.connect();
        const entryPid = (await entryClient.query<{pid:number}>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
        const editPid = (await editClient.query<{pid:number}>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
        const entryDb = drizzle(entryClient, { schema });
        const lockEdit = () => editClient.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [target.userId]);
        const writeEdit = () => editClient.query(`UPDATE profiles SET birth_date=(CURRENT_DATE-interval '40 years')::date,
          updated_at=clock_timestamp() WHERE user_id=$1`, [target.userId]);
        await editClient.query("BEGIN");
        if (editFirst) {
          // Reproduz a ordem users FOR UPDATE → profiles do questionário.
          await lockEdit();
          pendingEntry = capture<unknown>(run(entryDb));
          await waitForBlocking(entryPid, editPid);
          await writeEdit();
          await editClient.query("COMMIT");
        } else {
          let entryWritten!: () => void;
          const readyToCommit = new Promise<void>(resolve => { entryWritten = resolve; });
          const transact = entryDb.transaction.bind(entryDb);
          entryDb.transaction = (callback, config) => transact(async tx => {
            const result = await callback(tx);
            entryWritten();
            await canCommit;
            return result;
          }, config);
          pendingEntry = capture<unknown>(run(entryDb));
          await Promise.race([readyToCommit, pendingEntry.then(result => {
            if (!result.ok) throw result.error;
            assert.fail("A entrada deve aguardar a liberação do COMMIT.");
          })]);
          pendingEdit = capture<unknown>((async () => {
            await lockEdit();
            await writeEdit();
            await editClient.query("COMMIT");
          })());
          await waitForBlocking(editPid, entryPid);
          resumeCommit();
          const edit = await pendingEdit;
          if (!edit.ok) throw edit.error;
        }
        const entry = await pendingEntry;
        if (!entry.ok) throw entry.error;
        const readSnapshot = async () => (await fixturePool.query(`SELECT to_jsonb(s) AS snapshot,
          p.status, p.arena_entered_at IS NOT NULL AS entered,
          p.arena_entered_at >= pr.updated_at AS edited_first
          FROM participations p JOIN participation_profile_snapshots s ON s.participation_id=p.id
          JOIN profiles pr ON pr.user_id=p.user_id WHERE p.id=$1`, [target.participationId])).rows[0];
        const persisted = await readSnapshot();
        assert.equal(persisted.status, "active");
        assert.equal(persisted.entered, true);
        assert.equal(persisted.edited_first, editFirst);
        assert.equal(persisted.snapshot.age_band_at_event, editFirst ? "35_plus" : "under_18");
        assert.deepEqual(await run(dbA), entry.value);
        assert.deepEqual(await readSnapshot(), persisted);
        if (other) {
          const untouched = await fixturePool.query(`SELECT p.status,s.age_band_at_event FROM participations p
            JOIN participation_profile_snapshots s ON s.participation_id=p.id WHERE p.id=$1`, [other.participationId]);
          assert.deepEqual(untouched.rows, [{ status: "active", age_band_at_event: "25_34" }]);
        }
      } catch (error) {
        errors.push(error);
      } finally {
        resumeCommit();
        // Se a edição aguarda a entrada, deixa a operação terminar antes de emitir outro comando no cliente.
        const edit = await pendingEdit;
        if (edit && !edit.ok && !errors.includes(edit.error)) errors.push(edit.error);
        try { await editClient.query("ROLLBACK"); } catch (error) { errors.push(error); }
        const entry = await pendingEntry;
        if (entry && !entry.ok && !errors.includes(entry.error)) errors.push(entry.error);
        entryClient?.release();
        editClient.release();
      }
      if (errors.length) throw new AggregateError(errors, "Falha na captura serializada da faixa etária.");
    });
  }
}

test("STAFF-05 PG 1: duas estações chamam simultaneamente com 2 aguardando e com apenas 1 aguardando (FIFO estrito)", skipOption, async () => {
  const { CallNextService } = await import("../../src/events/call-next.service");
  const { CompleteService } = await import("../../src/events/complete.service");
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

  const [res1, res2] = await Promise.all([
    callerA.callNext({ staffUserId: staff1.userId, eventId, experienceId, stationId: stationIds[0], idempotencyKey: randomUUID(), expiresAt }),
    callerB.callNext({ staffUserId: staff2.userId, eventId, experienceId, stationId: stationIds[1], idempotencyKey: randomUUID(), expiresAt }),
  ]);
  assert.equal(res1.kind, "created");
  assert.equal(res2.kind, "created");
  if (res1.kind === "created" && res2.kind === "created") {
    assert.deepEqual([res1.serviceSession.queueEntryId, res2.serviceSession.queueEntryId].sort(), [p1.queueEntryId, p2.queueEntryId].sort());
  }

  const completer = new CompleteService(dbA);
  if (res1.kind === "created") {
    await completer.complete({ staffUserId: staff1.userId, eventId, serviceSessionId: res1.serviceSession.id, idempotencyKey: randomUUID(), expiresAt });
  }
  if (res2.kind === "created") {
    await completer.complete({ staffUserId: staff2.userId, eventId, serviceSessionId: res2.serviceSession.id, idempotencyKey: randomUUID(), expiresAt });
  }

  const [singleA, singleB] = await Promise.all([
    callerA.callNext({ staffUserId: staff1.userId, eventId, experienceId, stationId: stationIds[0], idempotencyKey: randomUUID(), expiresAt }),
    callerB.callNext({ staffUserId: staff2.userId, eventId, experienceId, stationId: stationIds[1], idempotencyKey: randomUUID(), expiresAt }),
  ]);
  assert.equal([singleA, singleB].filter((r) => r.kind === "created").length, 1);
  assert.equal([singleA, singleB].filter((r) => r.kind === "queue_empty").length, 1);

  const persisted = await fixturePool.query<{ queue_entry_id: string }>(
    `SELECT queue_entry_id FROM service_sessions WHERE experience_id=$1 AND status='pending'`,
    [experienceId],
  );
  assert.equal(persisted.rows.length, 1);
  assert.equal(persisted.rows[0].queue_entry_id, p3.queueEntryId);
});

test("STAFF-05 PG 2: duas chamadas concorrentes para a mesma estação criam no máximo uma sessão pendente", skipOption, async () => {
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

  const rows = await fixturePool.query<{ id: string }>(
    `SELECT id FROM service_sessions WHERE station_id=$1 AND status='pending'`,
    [stationIds[0]],
  );
  assert.equal(rows.rows.length, 1);
});

test("STAFF-05 PG 3 (AUD-08): duas chamadas concorrentes no Controle de Entrada com evento pronto garantem única external_entry_calls pending", skipOption, async () => {
  const { EventsService } = await import("../../src/events/events.service");
  const { StaffEntryCallService } = await import("../../src/participations/staff-entry-call.service");
  const entryA = new StaffEntryCallService(dbA, new EventsService(dbA));
  const entryB = new StaffEntryCallService(dbB, new EventsService(dbB));

  const eventId = await createSyntheticEvent({ externalQueueEnabled: true, withExternalCalls: true });
  const staff1 = await createSyntheticUser(true);
  const staff2 = await createSyntheticUser(true);
  await grantStaff(staff1.userId, eventId);
  await grantStaff(staff2.userId, eventId);
  await createExperienceWithStations(eventId, 1);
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

test("STAFF-05 PG 4 (AUD-08 & AUD-10): resoluções terminais concorrentes produzem resultado único e consistente", skipOption, async () => {
  const { CallNextService } = await import("../../src/events/call-next.service");
  const { CompleteService } = await import("../../src/events/complete.service");
  const { AbsentService } = await import("../../src/events/absent.service");
  const { CalledRemovalService } = await import("../../src/events/staff-called-removal.service");
  const { EventsService } = await import("../../src/events/events.service");
  const { StaffEntryCallService } = await import("../../src/participations/staff-entry-call.service");

  // 4a) Estação: complete vs absent vs remove (aceita qualquer vencedor terminal legítimo + 2 service_not_pending)
  const eventId = await createSyntheticEvent();
  const staff1 = await createSyntheticUser();
  const staff2 = await createSyntheticUser();
  await grantStaff(staff1.userId, eventId);
  await grantStaff(staff2.userId, eventId);
  const { experienceId, stationIds } = await createExperienceWithStations(eventId, 1);
  const p = await enqueueActiveParticipant(eventId, experienceId, 1n);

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

  const wonComplete = rComplete.kind === "completed";
  const wonAbsent = rAbsent.kind === "absent";
  const wonRemove = rRemove.kind === "removed";
  assert.equal([wonComplete, wonAbsent, wonRemove].filter(Boolean).length, 1);
  assert.equal([rComplete, rAbsent, rRemove].filter((r) => r.kind === "service_not_pending").length, 2);

  const sessionRow = (await fixturePool.query<{ status: string }>(
    `SELECT status FROM service_sessions WHERE id=$1`,
    [called.serviceSession.id],
  )).rows[0];
  const entryRow = (await fixturePool.query<{ status: string; close_reason: string }>(
    `SELECT status, close_reason FROM queue_entries WHERE id=$1`,
    [p.queueEntryId],
  )).rows[0];
  assert.equal(entryRow.status, "closed");
  if (wonComplete) {
    assert.equal(sessionRow.status, "completed");
    assert.equal(entryRow.close_reason, "completed");
  } else if (wonAbsent) {
    assert.equal(sessionRow.status, "absent");
    assert.equal(entryRow.close_reason, "absent");
  } else {
    assert.equal(sessionRow.status, "canceled");
    assert.equal(entryRow.close_reason, "staff_queue_removed");
  }

  // 4b) Controle de Entrada com evento pronto: confirm vs absent vs remove
  const extEventId = await createSyntheticEvent({ externalQueueEnabled: true, withExternalCalls: true });
  const extStaff1 = await createSyntheticUser(true);
  const extStaff2 = await createSyntheticUser(true);
  await grantStaff(extStaff1.userId, extEventId);
  await grantStaff(extStaff2.userId, extEventId);
  await createExperienceWithStations(extEventId, 1);
  const extPerson = await enqueueWaitingExternalParticipant(extEventId, 1);

  const entryServiceA = new StaffEntryCallService(dbA, new EventsService(dbA));
  const entryServiceB = new StaffEntryCallService(dbB, new EventsService(dbB));
  const extCall = await entryServiceA.execute("call", { userId: extStaff1.userId, sessionId: extStaff1.sessionId, eventId: extEventId, idempotencyKey: randomUUID(), expiresAt });
  const extSettled = await Promise.allSettled([
    entryServiceA.execute("confirm", { userId: extStaff1.userId, sessionId: extStaff1.sessionId, eventId: extEventId, callId: extCall.call.id, idempotencyKey: randomUUID(), expiresAt }),
    entryServiceB.execute("absent", { userId: extStaff2.userId, sessionId: extStaff2.sessionId, eventId: extEventId, callId: extCall.call.id, idempotencyKey: randomUUID(), expiresAt }),
    entryServiceA.execute("remove", { userId: extStaff1.userId, sessionId: extStaff1.sessionId, eventId: extEventId, callId: extCall.call.id, idempotencyKey: randomUUID(), expiresAt }),
  ]);
  const extWins = extSettled.filter((s) => s.status === "fulfilled");
  const extFails = extSettled.filter((s) => s.status === "rejected");
  assert.equal(extWins.length, 1);
  assert.equal(extFails.length, 2);
  for (const failed of extFails) {
    const reason = (failed as PromiseRejectedResult).reason;
    assert.ok(reason instanceof ProblemException && (reason.getResponse() as { code: string }).code === "ENTRY_CALL_NOT_PENDING");
  }
  const persistedCall = (await fixturePool.query<{ status: string }>(
    `SELECT status FROM external_entry_calls WHERE id=$1`,
    [extCall.call.id],
  )).rows[0];
  const persistedParticipation = (await fixturePool.query<{ status: string }>(
    `SELECT status FROM participations WHERE id=$1`,
    [extPerson.participationId],
  )).rows[0];
  assert.ok(["confirmed", "absent", "removed"].includes(persistedCall.status));
  if (persistedCall.status === "confirmed") assert.equal(persistedParticipation.status, "active");
  if (persistedCall.status === "absent") assert.equal(persistedParticipation.status, "waiting");
  if (persistedCall.status === "removed") assert.equal(persistedParticipation.status, "canceled");
});

test("STAFF-05 PG 5 (AUD-07): chamada concorrente com alteração de disponibilidade respeita StationAvailabilityTypes e persiste coerência", skipOption, async () => {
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
      userId: staff2.userId, sessionId: staff2.sessionId, eventId, stationId: stationIds[0], availability: "unavailable",
    }),
  ]);

  const stationRow = (await fixturePool.query<{ availability: string }>(
    `SELECT availability FROM stations WHERE id=$1`,
    [stationIds[0]],
  )).rows[0];
  const pendingRows = (await fixturePool.query<{ id: string }>(
    `SELECT id FROM service_sessions WHERE station_id=$1 AND status='pending'`,
    [stationIds[0]],
  )).rows;

  if (callRes.kind === "created") {
    assert.equal(availRes.kind, "station_has_pending_call");
    assert.equal(stationRow.availability, "available");
    assert.equal(pendingRows.length, 1);
  } else {
    assert.equal(callRes.kind, "station_unavailable");
    assert.equal(availRes.kind, "changed");
    assert.equal(stationRow.availability, "unavailable");
    assert.equal(pendingRows.length, 0);
  }
});

test("STAFF-05 PG 6 (AUD-11): caminhos autenticados de ciclo de vida + ciclo cruzado events/users (LOCK-01) executam sem deadlock", skipOption, async () => {
  const { ParticipationLifecycleService } = await import("../../src/participations/participation-lifecycle.service");
  const { CompleteService } = await import("../../src/events/complete.service");
  const { CallNextService } = await import("../../src/events/call-next.service");

  // 6a) Caminhos autenticados: finishAuthenticated vs completeAuthenticated
  const eventId = await createSyntheticEvent();
  const staff1 = await createSyntheticUser();
  await grantStaff(staff1.userId, eventId);
  const { experienceId, stationIds } = await createExperienceWithStations(eventId, 1);
  const p1 = await enqueueActiveParticipant(eventId, experienceId, 1n);

  const called = await new CallNextService(dbA).callNext({
    staffUserId: staff1.userId, eventId, experienceId, stationId: stationIds[0], idempotencyKey: randomUUID(), expiresAt,
  });
  assert.equal(called.kind, "created");
  if (called.kind !== "created") return;

  const [finishRes, completeRes] = await Promise.all([
    new ParticipationLifecycleService(dbA).finishAuthenticated(
      { userId: p1.userId, participationId: p1.participationId, idempotencyKey: randomUUID(), expiresAt },
      { userId: p1.userId, sessionId: p1.sessionId },
    ),
    new CompleteService(dbB).completeAuthenticated(
      { staffUserId: staff1.userId, eventId, serviceSessionId: called.serviceSession.id, idempotencyKey: randomUUID(), expiresAt },
      { userId: staff1.userId, sessionId: staff1.sessionId },
    ),
  ]);
  assert.equal(finishRes.kind, "changed");
  assert.ok(completeRes.kind === "completed" || completeRes.kind === "service_not_pending");

  // 6b) Ciclo exato de LOCK-01: finishAuthenticated (events FOR UPDATE -> KEY SHARE users)
  // vs transação independente no mesmo (eventId, userId) usando events FOR UPDATE -> users FOR UPDATE (sem 40P01).
  const p2 = await enqueueActiveParticipant(eventId, experienceId, 2n);
  const lockClient = await fixturePool.connect();
  let operationClient: PoolClient | undefined;
  let pendingFinish: ReturnType<typeof capture<{ kind: string }>> | undefined;
  const errors: unknown[] = [];
  try {
    operationClient = await poolA.connect();
    const blockerPid = (await lockClient.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
    const operationPid = (await operationClient.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
    await lockClient.query("BEGIN");
    await lockClient.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [eventId]);
    pendingFinish = capture(new ParticipationLifecycleService(drizzle(operationClient, { schema })).finishAuthenticated(
      { userId: p2.userId, participationId: p2.participationId, idempotencyKey: randomUUID(), expiresAt },
      { userId: p2.userId, sessionId: p2.sessionId },
    ));
    await waitForBlocking(operationPid, blockerPid);
    // A ordem antiga já segura KEY SHARE em users e fecha aqui o ciclo de deadlock.
    await lockClient.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [p2.userId]);
    await lockClient.query("COMMIT");
    const outcome = await pendingFinish;
    if (!outcome.ok) throw outcome.error;
    assert.equal(outcome.value.kind, "changed");
    const row = (await fixturePool.query(
      "SELECT status, finish_reason FROM participations WHERE id=$1", [p2.participationId],
    )).rows[0];
    assert.deepEqual(row, { status: "finished", finish_reason: "voluntary" });
  } catch (error) {
    errors.push(error);
  } finally {
    try { await lockClient.query("ROLLBACK"); } catch (error) { errors.push(error); }
    if (pendingFinish) {
      const outcome = await pendingFinish;
      if (!outcome.ok && !errors.includes(outcome.error)) errors.push(outcome.error);
    }
    operationClient?.release();
    lockClient.release();
  }
  if (errors.length) throw new AggregateError(errors, "Falha na verificação de ordem de locks PG6b.");
});

test("STAFF-05 PG 7 (AUD-08 & AUD-12): D06 após chamada pendente preserva resolved_at >= called_at e arena_entered_at = resolved_at", skipOption, async () => {
  const { EventsService } = await import("../../src/events/events.service");
  const { ParticipationsService } = await import("../../src/participations/participations.service");
  const { StaffEntryCallService } = await import("../../src/participations/staff-entry-call.service");
  const { StaffEntryService } = await import("../../src/participations/staff-entry.service");

  const eventId = await createSyntheticEvent({ externalQueueEnabled: true, withExternalCalls: true });
  const staff1 = await createSyntheticUser(true);
  const staff2 = await createSyntheticUser(true);
  await grantStaff(staff1.userId, eventId);
  await grantStaff(staff2.userId, eventId);
  await createExperienceWithStations(eventId, 1);
  const p1 = await enqueueWaitingExternalParticipant(eventId, 1);
  const p2 = await enqueueWaitingExternalParticipant(eventId, 2);

  const eventsA = new EventsService(dbA);
  const eventsB = new EventsService(dbB);
  const entryCall = new StaffEntryCallService(dbA, eventsA);
  const entryCtrl = new StaffEntryService(dbB, eventsB, new ParticipationsService(dbB, eventsB));

  // Cria chamada pendente com called_at em microssegundos e imediatamente desativa D06 em conexão separada
  const called = await entryCall.execute("call", {
    userId: staff1.userId, sessionId: staff1.sessionId, eventId, idempotencyKey: randomUUID(), expiresAt,
  });
  const toggleRes = await entryCtrl.setEnabled({
    userId: staff2.userId, sessionId: staff2.sessionId, eventId, idempotencyKey: randomUUID(), expiresAt, enabled: false,
  });
  assert.equal(toggleRes.eventId, eventId);
  assert.equal(toggleRes.releasedCount, 2);
  assert.equal(toggleRes.externalQueueEnabled, false);
  assert.equal(typeof toggleRes.changedAt, "string");
  assert.ok(Number.isFinite(Date.parse(toggleRes.changedAt!)));

  const verified = (await fixturePool.query<{
    status: string;
    reason: string;
    nonDecreasing: boolean;
    exactMatch: boolean;
  }>(
    `SELECT c.status, c.resolution_reason AS reason,
       (c.resolved_at >= c.called_at) AS "nonDecreasing",
       (p.arena_entered_at = c.resolved_at) AS "exactMatch"
     FROM external_entry_calls c
     JOIN participations p ON p.id = c.participation_id
     WHERE c.id=$1`,
    [called.call.id],
  )).rows[0];
  assert.deepEqual(verified, {
    status: "canceled",
    reason: "external_queue_disabled",
    nonDecreasing: true,
    exactMatch: true,
  });

  const parts = await fixturePool.query<{ status: string }>(
    `SELECT status FROM participations WHERE id = ANY($1::uuid[])`,
    [[p1.participationId, p2.participationId]],
  );
  assert.equal(parts.rows.length, 2);
  assert.ok(parts.rows.every((r) => r.status === "active"));

  const pendingLeft = await fixturePool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM external_entry_calls WHERE event_id=$1 AND status='pending'`,
    [eventId],
  );
  assert.equal(pendingLeft.rows[0].count, "0");
});

test("STAFF-05 PG 8 (AUD-09): revalidação temporal em pg_locks rejeita com event_operation_ended quando prazo vence na espera", skipOption, async () => {
  const { CallNextService } = await import("../../src/events/call-next.service");
  const eventId = await createSyntheticEvent();
  const staff1 = await createSyntheticUser();
  await grantStaff(staff1.userId, eventId);
  const { experienceId, stationIds } = await createExperienceWithStations(eventId, 1);
  const queued = await enqueueActiveParticipant(eventId, experienceId, 1n);
  const lockClient = await fixturePool.connect();
  let operationClient: PoolClient | undefined;
  let pendingCall: ReturnType<typeof capture<{ kind: string }>> | undefined;
  const errors: unknown[] = [];
  try {
    operationClient = await poolA.connect();
    const blockerPid = (await lockClient.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
    const operationPid = (await operationClient.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
    // O relógio começa depois de preparar todas as entidades e conexões.
    await fixturePool.query("UPDATE events SET official_ends_at=clock_timestamp()-interval '1 minute', operational_deadline_at=clock_timestamp()+interval '5 seconds' WHERE id=$1", [eventId]);
    await lockClient.query("BEGIN");
    await lockClient.query("SELECT id FROM experiences WHERE id=$1 FOR UPDATE", [experienceId]);
    pendingCall = capture(new CallNextService(drizzle(operationClient, { schema })).callNext({
      staffUserId: staff1.userId, eventId, experienceId, stationId: stationIds[0],
      idempotencyKey: randomUUID(), expiresAt,
    }));
    await waitForBlocking(operationPid, blockerPid, eventId);
    let expired = false;
    const until = Date.now() + 6500;
    while (Date.now() < until) {
      const row = (await fixturePool.query<{ passed: boolean }>(
        "SELECT clock_timestamp() >= operational_deadline_at AS passed FROM events WHERE id=$1", [eventId],
      )).rows[0];
      if (row.passed) { expired = true; break; }
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.equal(expired, true, "O prazo precisa vencer antes de liberar o lock.");
    await lockClient.query("COMMIT");
    const outcome = await pendingCall;
    if (!outcome.ok) throw outcome.error;
    assert.equal(outcome.value.kind, "event_operation_ended");
    const sessionsCount = (await fixturePool.query<{ count: string }>(
      "SELECT count(*)::text AS count FROM service_sessions WHERE queue_entry_id=$1", [queued.queueEntryId],
    )).rows[0];
    const queueRow = (await fixturePool.query<{ status: string }>(
      "SELECT status FROM queue_entries WHERE id=$1", [queued.queueEntryId],
    )).rows[0];
    assert.equal(sessionsCount.count, "0");
    assert.equal(queueRow.status, "waiting");
  } catch (error) {
    errors.push(error);
  } finally {
    try { await lockClient.query("ROLLBACK"); } catch (error) { errors.push(error); }
    if (pendingCall) {
      const outcome = await pendingCall;
      if (!outcome.ok && !errors.includes(outcome.error)) errors.push(outcome.error);
    }
    operationClient?.release();
    lockClient.release();
  }
  if (errors.length) throw new AggregateError(errors, "Falha na verificação temporal PG8.");
});
