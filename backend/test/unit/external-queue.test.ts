import assert from "node:assert/strict";
import { test } from "node:test";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import * as schema from "../../src/database/schema";
import { buildEventAvailabilityResult, evaluateEventConfigurationReadiness } from "../../src/events/event-availability";
import { evaluateEventEntryWindow } from "../../src/events/event-entry-window";
import { buildEventOperationalCapacityResult } from "../../src/events/event-operational-capacity";
import { EventsService } from "../../src/events/events.service";
import { ParticipationsService } from "../../src/participations/participations.service";

const eventId = "00000000-0000-4000-8000-000000000001";
const decisionAt = new Date("2026-10-28T15:00:00Z");
const releasedIds = [2, 3, 4].map(n => `00000000-0000-4000-8000-00000000000${n}`);

function fixture(options: {
  enabled?: boolean;
  exists?: boolean;
  clock?: number;
  status?: string;
  startsAt?: Date;
  officialEndsAt?: Date;
  closureRequestedAt?: Date | null;
  hasStaff?: boolean;
  hasStation?: boolean;
  failRelease?: boolean;
  failAgeCapture?: boolean;
  decisiveClock?: number;
} = {}) {
  const queries: Array<{ text: string; params: unknown[] }> = [];
  const availabilityChecks: Array<{ at: number; accepting: boolean }> = [];
  const client = {
    async query(config: { text: string }, params: unknown[]) {
      const query = config.text;
      queries.push({ text: query, params });
      if (query.startsWith("select") && query.includes('from "events"')) {
        return { rows: options.exists === false ? [] : [[options.enabled ?? true]], rowCount: 1 };
      }
      if (query.startsWith("select") && query.includes('from "participations"')) {
        return { rows: releasedIds.map(id => [id]), rowCount: releasedIds.length };
      }
      if (query.includes('UPDATE events e SET external_queue_enabled')) {
        const at = options.decisiveClock ?? options.clock ?? decisionAt.getTime();
        const cutoff = (options.officialEndsAt ?? new Date('2026-10-28T16:00:00Z')).getTime();
        return { rows: [{ decisionAtMs: at, changed: at < cutoff }], rowCount: 1 };
      }
      if (query.startsWith("SELECT") && query.includes("clock_timestamp()")) {
        return { rows: [{ decisionAtMs: options.clock ?? decisionAt.getTime() }], rowCount: 1 };
      }
      if (query.startsWith('update "participations"')) {
        if (options.failRelease) throw new Error("falha de persistência da liberação");
        return { rows: releasedIds.map(id => [id]), rowCount: releasedIds.length };
      }
      if (options.failAgeCapture && query.includes("UPDATE participation_profile_snapshots")) {
        throw new Error("falha de captura da faixa etária");
      }
      return { rows: [], rowCount: 0 };
    },
  };
  const database = drizzle(client as unknown as Client, { schema });
  const events = new EventsService(database);
  events.evaluateEventAvailabilityById = async (id, at, executor) => {
    assert.equal(id, eventId);
    assert.ok([decisionAt.getTime(), options.decisiveClock].includes(at.getTime()));
    assert.notEqual(executor, database, "a disponibilidade precisa usar a mesma transação");
    const event = {
      name: "E05 unit",
      accessCodeNormalized: "E05-UNIT",
      timezone: "America/Sao_Paulo",
      externalQueueEnabled: options.enabled ?? true,
      startsAt: options.startsAt ?? new Date("2026-10-28T14:00:00Z"),
      officialEndsAt: options.officialEndsAt ?? new Date("2026-10-28T16:00:00Z"),
      operationalDeadlineAt: new Date((options.officialEndsAt ?? new Date("2026-10-28T16:00:00Z")).getTime() + 3_600_000),
      closureRequestedAt: options.closureRequestedAt ?? null,
      adminDeadlineAt: null,
    };
    const availability = buildEventAvailabilityResult({
      eventId: id,
      eventStatus: options.status ?? "open",
      configuration: evaluateEventConfigurationReadiness(event),
      entryWindow: evaluateEventEntryWindow(event, at),
      operationalCapacity: buildEventOperationalCapacityResult(
        options.hasStaff ?? true, options.hasStation ?? true,
      ),
    });
    availabilityChecks.push({ at: at.getTime(), accepting: availability.eventExists && availability.eventAcceptingNewEntries });
    return availability;
  };
  return { service: new ParticipationsService(database, events), queries, availabilityChecks };
}

test("E05 libera waiting na mesma transação e usa o relógio após todos os locks", async () => {
  const { service, queries } = fixture();
  assert.deepEqual(await service.setExternalQueueEnabled(eventId, false), {
    kind: "changed", eventId, externalQueueEnabled: false, releasedCount: 3, changedAt: decisionAt,
  });
  assert.equal(queries[0].text, "begin isolation level read committed");
  assert.match(queries[1].text, /from "events".*for update/);
  assert.match(queries[2].text, /from "participations".*order by.*for update/);
  assert.deepEqual(queries[2].params, [eventId, "waiting"]);
  assert.match(queries[3].text, /ORDER BY u.id FOR SHARE OF u/);
  assert.deepEqual(queries[3].params, [releasedIds]);
  assert.match(queries[4].text, /clock_timestamp\(\)/);
  const writes = queries.filter((q) => q.text.startsWith("update") || q.text.includes('UPDATE events e SET external_queue_enabled'));
  assert.equal(writes.length, 2);
  assert.match(writes[0].text, /clock_timestamp\(\)[\s\S]*UPDATE events e SET[\s\S]*d.at < e.official_ends_at/);
  assert.deepEqual(writes[0].params, [false, eventId]);
  // Copia o instante PostgreSQL integral; não aceita Date/ISO como parâmetro da liberação.
  assert.match(writes[1].text, /^update "participations" set "status" = \$1, "arena_entered_at" = \(SELECT updated_at FROM events WHERE id = \$2\) where/);
  assert.deepEqual(writes[1].params, ["active", eventId, eventId, "waiting"]);
  assert.doesNotMatch(writes[0].text + writes[1].text, /date_trunc|date_bin|round\(/i);
  assert.match(writes[0].text, /updated_at\s*=\s*d\.at/);
  const ageCapture = queries.find(q => q.text.includes("UPDATE participation_profile_snapshots"));
  assert.ok(ageCapture && queries.indexOf(ageCapture) > queries.indexOf(writes[1]));
  assert.deepEqual(ageCapture.params[0], releasedIds);
  assert.match(ageCapture.text, /p\.arena_entered_at AT TIME ZONE e\.timezone/);
  assert.match(ageCapture.text, /s\.age_band_at_event IS NULL/);
  assert.match(ageCapture.text, /SET age_band_at_event = CASE/);
  assert.equal(queries.at(-1)?.text, "commit");
});

test("E05 recusa mudança se o corte ocorrer entre prontidão e UPDATE decisivo", async () => {
  for (const enabled of [false, true]) {
    const { service, queries, availabilityChecks } = fixture({ enabled: !enabled,
      officialEndsAt: new Date(decisionAt.getTime() + 1000), decisiveClock: decisionAt.getTime() + 1000 });
    const result = await service.setExternalQueueEnabled(eventId, enabled);
    assert.equal(result.kind, 'blocked');
    assert.deepEqual(availabilityChecks, [
      { at: decisionAt.getTime(), accepting: true },
      { at: decisionAt.getTime() + 1000, accepting: false },
    ]);
    assert.equal(queries.some(q => q.text.startsWith('update "participations"')), false);
    const decisions = queries.filter(q => q.text.includes('UPDATE events e SET external_queue_enabled'));
    assert.equal(decisions.length, 1);
    assert.match(decisions[0].text, /d.at < e.official_ends_at/);
    assert.equal(queries.at(-1)?.text, 'commit');
  }
});

test("E05 reativação só muda o evento; repetições não escrevem nem consultam novo horário", async () => {
  const enabling = fixture({ enabled: false });
  const result = await enabling.service.setExternalQueueEnabled(eventId, true);
  assert.equal(result.kind, "changed");
  if (result.kind === "changed") assert.equal(result.releasedCount, 0);
  assert.equal(enabling.queries.some((q) => q.text.includes('"participations"')), false);
  for (const enabled of [false, true]) {
    const repeated = fixture({ enabled, status: "closed" });
    assert.deepEqual(await repeated.service.setExternalQueueEnabled(eventId, enabled), {
      kind: "unchanged", eventId, externalQueueEnabled: enabled, releasedCount: 0,
    });
    assert.equal(repeated.queries.length, 3); // BEGIN, lock/leitura do evento, COMMIT.
  }
});

test("E05 evento ausente não altera dados", async () => {
  const { service, queries } = fixture({ exists: false });
  assert.deepEqual(await service.setExternalQueueEnabled(eventId, false), { kind: "event_not_found" });
  assert.equal(queries.length, 3);
});

test("E05 início inclusivo permite mudança; cortes exatos, fechamento e falta de prontidão bloqueiam", async () => {
  const atStart = fixture({ startsAt: decisionAt });
  assert.equal((await atStart.service.setExternalQueueEnabled(eventId, false)).kind, "changed");
  const cases = [
    { startsAt: new Date(decisionAt.getTime() + 1) },
    { officialEndsAt: decisionAt },
    { closureRequestedAt: decisionAt },
    { status: "closing" },
    { status: "closed" },
    { hasStaff: false },
    { hasStation: false },
  ];
  for (const options of cases) {
    for (const enabled of [true, false]) {
      const { service, queries } = fixture({ ...options, enabled: !enabled });
      const result = await service.setExternalQueueEnabled(eventId, enabled);
      assert.equal(result.kind, "blocked", JSON.stringify(options));
      assert.equal(queries.some((q) => q.text.startsWith("update") || q.text.includes('UPDATE events e SET external_queue_enabled')), false);
    }
  }
});

test("E05 relógio inválido e falha na liberação abortam a transação", async () => {
  for (const clock of [NaN, Infinity, 9e15]) {
    const { service, queries } = fixture({ clock });
    await assert.rejects(service.setExternalQueueEnabled(eventId, false), /PostgreSQL/);
    assert.equal(queries.at(-1)?.text, "rollback");
    assert.equal(queries.some((q) => q.text.startsWith("update")), false);
  }
  const failed = fixture({ failRelease: true });
  await assert.rejects(failed.service.setExternalQueueEnabled(eventId, false));
  assert.equal(failed.queries.at(-1)?.text, "rollback");
  const failedCapture = fixture({ failAgeCapture: true });
  await assert.rejects(failedCapture.service.setExternalQueueEnabled(eventId, false), (error: unknown) => {
    let cause: unknown = error instanceof Error ? error.cause : undefined;
    while (cause instanceof Error) {
      if (cause.message === "falha de captura da faixa etária") return true;
      cause = cause.cause;
    }
    return false;
  });
  assert.equal(failedCapture.queries.at(-1)?.text, "rollback");
});
