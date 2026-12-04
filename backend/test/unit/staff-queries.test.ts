import assert from "node:assert/strict";
import { test } from "node:test";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import * as schema from "../../src/database/schema";
import { EventsService } from "../../src/events/events.service";
import { StaffQueriesService } from "../../src/events/staff-queries.service";

const eventId = "event", experienceId = "experience", userId = "staff", at = new Date("2026-11-03T15:00:00Z");
const station = { id: "station", experienceId, label: "Estação", availability: "available",
  pendingServiceSessionId: "pending", pendingCalledAtMs: at.getTime() };
const queue = { queueAcceptingEntries: true, hasAvailableStation: true, waitingCount: "2", firstWaitingQueueEntryId: "first" };

test("HOMOL-02 resumo agregado inclui zero/um/vários e experiência sem estação no mesmo snapshot", async () => {
  const rows = [{ experienceId, waitingCount: "0" }, { experienceId: "one", waitingCount: "1" },
    { experienceId: "many", waitingCount: "5" }, { experienceId: "without-station", waitingCount: "0" }];
  const f = fixture({ experienceQueues: rows, stations: [station, { ...station, id: "second" }] });
  const result = await f.service.getStations(userId, eventId);
  assert.ok(result.kind === "ok");
  assert.deepEqual(result.experienceQueues, rows.map(row => ({ ...row, waitingCount: Number(row.waitingCount) })));
  assert.equal(result.stations.length, 2);
  assert.equal(f.queries.length, 5, "BEGIN + autorização + estações + agregação + COMMIT; sem N+1");
  const aggregate = f.queries[3];
  assert.match(aggregate.text, /LEFT JOIN queue_entries q/);
  assert.match(aggregate.text, /q.experience_id=e.id AND q.event_id=e.event_id AND q.status='waiting'/);
  assert.match(aggregate.text, /WHERE e.event_id=\$1/);
  assert.match(aggregate.text, /GROUP BY e.id/);
  assert.match(aggregate.text, /ORDER BY e.id/);
  assert.deepEqual(aggregate.params, [eventId]);
  const queueResult = await fixture({ experienceQueues: [{ experienceId, waitingCount: "2" }] }).service.getQueue(userId, eventId, experienceId);
  const stationsResult = await fixture({ experienceQueues: [{ experienceId, waitingCount: "2" }] }).service.getStations(userId, eventId);
  assert.ok(queueResult.kind === "ok" && stationsResult.kind === "ok");
  assert.equal(stationsResult.experienceQueues[0].waitingCount, queueResult.waitingCount);
});

test("HOMOL-02 contagens agregadas rejeitam overflow/negativo/decimal e fazem rollback", async () => {
  for (const waitingCount of ["-1", "1.5", "9007199254740992", "NaN", "01"]) {
    const f = fixture({ experienceQueues: [{ experienceId, waitingCount }] });
    await assert.rejects(f.service.getStations(userId, eventId), /Contagem/);
    assert.equal(f.queries.at(-1)?.text, "rollback");
  }
});
test("descoberta usa SQL parametrizado, concessão ativa e conta apta", async () => {
  const queries: Array<{ text: string; params: unknown[] }> = [];
  const startsAt = "2026-11-03T14:00:00.000001Z", effectiveClosedAt = "2026-11-03T16:00:00.000002Z";
  const database = drizzle({ async query(config: { text: string }, params: unknown[]) {
    queries.push({ text: config.text, params });
    return { rows: [
      { id: "e1", name: "Arena", timezone: "America/Sao_Paulo", status: "scheduled", effectivePhase: "open",
        startsAt, effectiveClosedAt: null, accessCode: "private" },
      { id: "e2", name: "Histórico", timezone: "America/Sao_Paulo", status: "closing", effectivePhase: "closed",
        startsAt, effectiveClosedAt, accessCode: "private" },
    ] };
  } } as unknown as Client, { schema });
  const service = new StaffQueriesService(database, new EventsService(database));
  assert.deepEqual(await service.listEvents(userId), [
    { id: "e1", name: "Arena", timezone: "America/Sao_Paulo", status: "scheduled", effectivePhase: "open",
      startsAt, effectiveClosedAt: null },
    { id: "e2", name: "Histórico", timezone: "America/Sao_Paulo", status: "closing", effectivePhase: "closed",
      startsAt, effectiveClosedAt },
  ]);
  assert.equal(queries.length, 1); assert.ok(queries[0].params.includes(userId));
  for (const expression of [/p\.timezone/, /r.role='staff'/, /r.event_id=e.id/, /r.revoked_at IS NULL/,
    /u.is_active=true/, /u.email_verified_at IS NOT NULL/, /ORDER BY p.name, p.id/, /not_ready/, /effectivePhase/]) {
    assert.match(queries[0].text, expression);
  }
  assert.doesNotMatch(queries[0].text, /\b(insert|update|delete)\b/i);
  assert.match(queries[0].text, /CASE WHEN phase='closed' AND LEAST\(e\.operational_deadline_at,e\.admin_deadline_at\)<=at/);
  assert.match(queries[0].text, /THEN to_char\(LEAST\(e\.operational_deadline_at,e\.admin_deadline_at\) AT TIME ZONE 'UTC'/);
});
function fixture(options: { denied?: boolean; clock?: number; operating?: boolean; accepting?: boolean;
  stations?: object[]; queue?: object[]; experiences?: object[]; experienceQueues?: object[] } = {}) {
  const queries: Array<{ text: string; params: unknown[] }> = [];
  let evaluations = 0;
  const database = drizzle({ async query(config: { text: string }, params: unknown[]) {
    queries.push({ text: config.text, params });
    if (config.text.includes("FROM events e")) return { rows: options.denied ? [] : [{ observedAtMs: options.clock ?? at.getTime(), operating: options.operating ?? true }] };
    if (config.text.includes("FROM experiences e JOIN stations")) return { rows: options.stations ?? [station] };
    if (config.text.includes("SELECT e.id, e.name FROM experiences e")) return { rows: options.experiences ?? [] };
    if (config.text.includes("WITH waiting")) return { rows: options.queue ?? [queue] };
    if (config.text.includes('count(q.id)::text')) return { rows: options.experienceQueues ??
      [...new Set((options.stations ?? [station]).map(row => Reflect.get(row, "experienceId") as string))]
        .map(experienceId => ({ experienceId, waitingCount: queue.waitingCount })) };
    return { rows: [] };
  } } as unknown as Client, { schema });
  const events = new EventsService(database);
  events.evaluateEventAvailabilityById = async (id, observed, executor) => {
    evaluations++; assert.equal(id, eventId); assert.deepEqual(observed, at); assert.ok(executor && executor !== database);
    return { eventExists: true, eventId, ready: true, withinEntryWindow: true,
      eventAcceptingNewEntries: options.accepting ?? true, checks: { nameAndAccessCode: true,
        validScheduleAndTimezone: true, externalQueueConfigured: true, hasAuthorizedStaff: true,
        hasAvailableStation: true, hasOperationalCapacity: true }, missing: [], cutoffAt: at };
  };
  return { service: new StaffQueriesService(database, events), queries, evaluations: () => evaluations };
}

test("experiências Staff consultam somente o evento autorizado, sem depender de estação", async () => {
  const f = fixture({ experiences: [{ id: "x1", name: "Arena", privateField: "PRIVATE" },
    { id: "x2", name: "Sem estação" }] });
  assert.deepEqual(await f.service.getExperiences(userId, eventId), { kind: "ok", eventId,
    experiences: [{ id: "x1", name: "Arena" }, { id: "x2", name: "Sem estação" }] });
  assert.equal(f.queries[0].text, "begin isolation level repeatable read read only");
  const access = f.queries[1], query = f.queries[2];
  assert.deepEqual(access.params, [eventId, userId]);
  for (const expression of [/r.role='staff'/, /r.event_id=e.id/, /r.revoked_at IS NULL/,
    /u.is_active=true/, /u.email_verified_at IS NOT NULL/]) assert.match(access.text, expression);
  assert.deepEqual(query.params, [eventId]);
  assert.match(query.text, /e.event_id=\$1/); assert.match(query.text, /ORDER BY e.name, e.id/);
  assert.doesNotMatch(query.text, /\b(join|stations|queue_entries|participations|access_code)\b/i);
  assert.equal(f.queries.at(-1)?.text, "commit");
});

test("experiências Staff vazias são distintas de acesso negado", async () => {
  const empty = fixture({ experiences: [] });
  assert.deepEqual(await empty.service.getExperiences(userId, eventId), { kind: "ok", eventId, experiences: [] });
  const denied = fixture({ denied: true });
  assert.deepEqual(await denied.service.getExperiences(userId, eventId), { kind: "access_denied" });
  assert.equal(denied.queries.length, 3);
  assert.equal(denied.queries.some((query) => /FROM experiences e/.test(query.text)), false);
});

test("E08.4 estações preservam configuração e instante pending sem ocupação redundante", async () => {
  const f = fixture({ stations: [station, { ...station, id: "unavailable", availability: "unavailable", pendingServiceSessionId: null, pendingCalledAtMs: null }] });
  assert.deepEqual(await f.service.getStations(userId, eventId), { kind: "ok", eventId, stations: [
    { id: "station", experienceId, label: "Estação", availability: "available", pendingServiceSessionId: "pending", pendingCalledAt: at },
    { id: "unavailable", experienceId, label: "Estação", availability: "unavailable", pendingServiceSessionId: null, pendingCalledAt: null },
  ], experienceQueues: [{ experienceId, waitingCount: 2 }] });
  assert.equal(f.evaluations(), 0); assert.match(f.queries[2].text, /p.status='pending'/);
  assert.match(f.queries[2].text, /ORDER BY e.id, s.id/);
});
test("E08.4 autorização consulta concessão vigente, conta apta e evento antes dos dados", async () => {
  for (const method of ["getStations", "getQueue"] as const) {
    const f = fixture({ denied: true });
    assert.deepEqual(await f.service[method](userId, eventId, experienceId), { kind: "access_denied" });
    assert.equal(f.queries.length, 3); assert.equal(f.evaluations(), 0);
    const access = f.queries[1]; assert.deepEqual(access.params, [eventId, userId]);
    for (const expression of [/r.role='staff'/, /r.event_id=e.id/, /r.revoked_at IS NULL/, /u.is_active=true/, /u.email_verified_at IS NOT NULL/]) assert.match(access.text, expression);
  }
});
test("E08.4 consultas usam repeatable read read only, somente SELECTs e relógio PostgreSQL", async () => {
  for (const method of ["getStations", "getQueue"] as const) {
    const f = fixture(); await f.service[method](userId, eventId, experienceId);
    assert.equal(f.queries[0].text, "begin isolation level repeatable read read only");
    assert.equal(f.queries.at(-1)?.text, "commit"); assert.match(f.queries[1].text, /statement_timestamp\(\)/);
    assert.equal(f.queries.some(q => /\b(insert|update|delete|for share|for update)\b/i.test(q.text)), false);
  }
});
test("E08.4 evento sem estações retorna coleção vazia; experiência alheia recusa neutra", async () => {
  const f = fixture({ stations: [], queue: [] });
  assert.deepEqual(await f.service.getStations(userId, eventId), { kind: "ok", eventId, stations: [], experienceQueues: [] });
  assert.deepEqual(await f.service.getQueue(userId, eventId, experienceId), { kind: "access_denied" });
  assert.equal(f.evaluations(), 0);
});
test("E08.4 FIFO e contagem são feitos no PostgreSQL sem converter queue_order bigint", async () => {
  const f = fixture(), r = await f.service.getQueue(userId, eventId, experienceId);
  assert.deepEqual(r, { kind: "ok", eventId, experienceId, observedAt: at, waitingCount: 2,
    acceptingNewEntries: true, canCallWaitingEntries: true, firstWaitingQueueEntryId: "first" });
  assert.equal(f.evaluations(), 1); const query = f.queries[2];
  assert.match(query.text, /status='waiting'/); assert.match(query.text, /ORDER BY queue_order, id LIMIT 1/);
  assert.match(query.text, /count\(\*\)::text/); assert.deepEqual(query.params, [eventId, experienceId, experienceId, eventId]);
});
test("E08.4 pausa, falta de estação ou corte de ingressos não fecham janela de chamada", async () => {
  for (const options of [{ queue: [{ ...queue, queueAcceptingEntries: false }] },
    { queue: [{ ...queue, hasAvailableStation: false }] }, { accepting: false }]) {
    const f = fixture(options), r = await f.service.getQueue(userId, eventId, experienceId);
    assert.ok(r.kind === "ok"); assert.equal(r.acceptingNewEntries, false);
    assert.equal(r.canCallWaitingEntries, true); assert.equal(r.waitingCount, 2); assert.equal(r.firstWaitingQueueEntryId, "first");
  }
});
test("E08.4 fim operacional impede chamadas e fila vazia conserva primeiro ID nulo", async () => {
  const f = fixture({ operating: false, accepting: false, queue: [{ ...queue, waitingCount: "0", firstWaitingQueueEntryId: null }] });
  const r = await f.service.getQueue(userId, eventId, experienceId); assert.ok(r.kind === "ok");
  assert.equal(r.canCallWaitingEntries, false); assert.equal(r.acceptingNewEntries, false);
  assert.equal(r.waitingCount, 0); assert.equal(r.firstWaitingQueueEntryId, null);
});
test("E08.4 contagem segura aceita limite e rejeita overflow, negativos e decimais", async () => {
  const f = fixture({ queue: [{ ...queue, waitingCount: String(Number.MAX_SAFE_INTEGER) }] });
  const r = await f.service.getQueue(userId, eventId, experienceId); assert.ok(r.kind === "ok"); assert.equal(r.waitingCount, Number.MAX_SAFE_INTEGER);
  for (const waitingCount of ["9007199254740992", "-1", "1.5", "garbage", "01"]) {
    const invalid = fixture({ queue: [{ ...queue, waitingCount }] });
    await assert.rejects(invalid.service.getQueue(userId, eventId, experienceId), /Contagem/);
    assert.equal(invalid.queries.at(-1)?.text, "rollback");
  }
});
test("E08.4 relógios inválidos falham sem resposta operacional inventada", async () => {
  for (const clock of [NaN, Infinity, 9e15]) {
    const f = fixture({ clock }); await assert.rejects(f.service.getQueue(userId, eventId, experienceId), /Instante PostgreSQL/);
    assert.equal(f.queries.at(-1)?.text, "rollback");
    const stations = fixture({ stations: [{ ...station, pendingCalledAtMs: clock }] });
    await assert.rejects(stations.service.getStations(userId, eventId), /Instante PostgreSQL/);
  }
});
