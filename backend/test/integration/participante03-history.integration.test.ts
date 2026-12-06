import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { EvaluationReadService } from "../../src/evaluations/evaluation-read.service";
import { setup, cleanup, database, pool, context, participant, service, ownState } from "./evaluation-read-fixture";

if (process.env.P03_POSTGRES_CAMPAIGN !== "authorized-local" || process.env.P03_PREFLIGHT_CONFIRMED !== "history") {
  throw new Error("P03_HISTORY_REQUIRES_AUTHORIZED_PREFLIGHT");
}
before(setup); after(cleanup);
test("P03-PG histórico isola titular e evento, preserva repetições, ordem e microssegundos sem escrita", async () => {
  const c = await context(), otherEvent = await context(), owner = await participant(c), stranger = await participant(c);
  const elsewhere = await participant(otherEvent, { actor: owner });
  const first = await service(c, owner.participationId), repeated = await service(c, owner.participationId);
  await service(c, stranger.participationId); await service(otherEvent, elsewhere.participationId);
  await service(c, owner.participationId, "absent"); await service(c, owner.participationId, "canceled");
  const pendingOwner = await participant(c, { status: "active" }); await service(c, pendingOwner.participationId, "pending");
  // Mesma conclusão com fração fixa; desempate obrigatório pelo UUID da sessão.
  await pool.query("UPDATE service_sessions SET resolved_at=date_trunc('second',resolved_at)+interval '0.123456 seconds' WHERE id=ANY($1::uuid[])", [[first.sessionId, repeated.sessionId]]);
  const before = await ownState(c, owner), reads = new EvaluationReadService(database);
  const result = await reads.getCompletedExperiences(owner.userId, owner.participationId);
  assert.ok(result); assert.equal(result.participationId, owner.participationId);
  assert.equal(result.items.length, 2); assert.deepEqual(result.items.map(x => x.id), [first.sessionId, repeated.sessionId].sort());
  assert.ok(result.items.every(x => x.experienceId === c.experienceId && x.stationId === c.stationId && x.completedAt.endsWith(".123456Z")));
  assert.equal(await reads.getCompletedExperiences(stranger.userId, owner.participationId), null);
  assert.equal(await reads.getCompletedExperiences(owner.userId, randomUUID()), null);
  assert.deepEqual((await reads.getCompletedExperiences(pendingOwner.userId, pendingOwner.participationId))?.items, []);
  assert.equal((await reads.getCompletedExperiences(owner.userId, elsewhere.participationId))?.items.length, 1);
  assert.deepEqual(await ownState(c, owner), before);
});
