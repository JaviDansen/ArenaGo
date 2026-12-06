import assert from "node:assert/strict";
import { test } from "node:test";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import * as schema from "../../src/database/schema";
import { EvaluationReadService } from "../../src/evaluations/evaluation-read.service";

const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", pid = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const at = "2026-12-05T15:00:00.000000Z";
function setup(owner = true, items: unknown[] = []) {
  const queries: Array<{ text: string; params: unknown[] }> = [];
  const database = drizzle({ async query(config: { text: string }, params: unknown[]) {
    const text = config.text; queries.push({ text, params });
    if (/^(begin|commit|rollback)/.test(text)) return { rows: [] };
    if (text.includes("SELECT to_char(clock_timestamp()")) return { rows: [{ at }] };
    if (text.includes("SELECT id FROM participations")) return { rows: owner ? [{ id: pid }] : [] };
    if (text.includes("JOIN service_sessions")) return { rows: items };
    throw new Error("UNEXPECTED_SYNTHETIC_QUERY");
  } } as unknown as Client, { schema });
  return { reads: new EvaluationReadService(database), queries };
}
test("PARTICIPANTE-03 experiências de outra conta e ausentes têm resultado neutro", async () => {
  const f = setup(false);
  assert.equal(await f.reads.getCompletedExperiences(userId, pid), null);
  assert.ok(!f.queries.some(query => query.text.includes("JOIN service_sessions")));
});
test("PARTICIPANTE-03 histórico vazio não inventa experiências e permanece read-only", async () => {
  const f = setup();
  assert.deepEqual(await f.reads.getCompletedExperiences(userId, pid), { participationId: pid, items: [] });
  assert.ok(f.queries[0].text.includes("read only"));
  assert.ok(!f.queries.some(query => /INSERT|UPDATE|DELETE|DROP|TRUNCATE/.test(query.text)));
});
test("PARTICIPANTE-03 preserva ocorrências repetidas, conclusões Staff e microssegundos", async () => {
  const repeated = [1, 2].map(n => ({ id: String(n), experienceId: "same-experience", experienceName: "Simulador",
    stationId: "same-station", stationLabel: "Estação 1", calledAt: at, completedAt: at }));
  const f = setup(true, repeated), result = await f.reads.getCompletedExperiences(userId, pid);
  assert.deepEqual(result?.items, repeated);
  const query = f.queries.find(query => query.text.includes("JOIN service_sessions"))!;
  assert.ok(query.params.includes(userId) && query.params.includes(pid));
  assert.ok(query.text.includes("s.status='completed'"));
  assert.ok(query.text.includes("q.event_id=p.event_id"));
  assert.ok(query.text.includes("ORDER BY s.resolved_at,s.id"));
});
test("PARTICIPANTE-03 data de conclusão ausente não vira atendimento válido", async () => {
  const f = setup(true, [{ calledAt: at, completedAt: null }]);
  await assert.rejects(f.reads.getCompletedExperiences(userId, pid), /INTEGRITY/);
});
