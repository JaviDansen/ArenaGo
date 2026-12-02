import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { NestFactory } from "@nestjs/core";
import { Module } from "@nestjs/common";
import { StaffCallPublicationModule } from "../../src/staff-notifications/staff-call-publication.module";
import { NoopStaffCallPublisher, StaffCallPublisher, type StaffCallOccurrence } from "../../src/staff-notifications/staff-call-publisher";
import { CallNextService } from "../../src/events/call-next.service";
import { StaffEntryCallService } from "../../src/participations/staff-entry-call.service";
import { EventsModule } from "../../src/events/events.module";
import { ParticipationsModule } from "../../src/participations/participations.module";
import { entryFixture, intent, id, at, deferred } from "./helpers/staff-entry-fixture";
import { useHttpUnitEnvironment } from "./helpers/http-unit-environment";

useHttpUnitEnvironment();
const drain = () => new Promise<void>(resolve => setImmediate(resolve));

test("PUSH-BRIDGE Entrada só publica depois do commit, com ocorrência e destinatário oficiais", { timeout: 2000 }, async () => {
  const published: StaffCallOccurrence[] = [], entered = deferred(), release = deferred();
  const f = entryFixture({ publish: value => { published.push(value); } });
  f.flags.onCommit = async () => { entered.resolve(); await release.promise; };
  const operation = f.calls.execute("call", intent());
  await entered.promise;
  assert.deepEqual(published, []);
  release.resolve();
  const result = await operation;
  await drain();
  assert.deepEqual(published, [{ type: "external_entry_called", callId: result.call.id,
    eventId: id(3), participationId: id(4), recipientUserId: id(104), calledAt: at }]);
  assert.equal(JSON.stringify(result).includes("recipientUserId"), false);
  await f.calls.execute("call", intent()); // mesmo resultado histórico, sem publicação
  await assert.rejects(f.calls.execute("call", intent(21))); // pending anterior, sem nova ocorrência
  await drain();
  assert.equal(published.length, 1);
});

for (const failure of ["rollback", "commit", "denied", "empty"] as const) {
  test(`PUSH-BRIDGE Entrada não publica em ${failure}`, async () => {
    const published: StaffCallOccurrence[] = [];
    const f = entryFixture({ publish: value => { published.push(value); } });
    if (failure === "rollback") f.flags.fail = true;
    if (failure === "commit") f.flags.failCommit = true;
    if (failure === "denied") f.flags.revoked = true;
    if (failure === "empty") f.state.people.splice(0);
    await assert.rejects(f.calls.execute("call", intent()));
    await drain();
    assert.deepEqual(published, []);
    assert.equal(f.state.calls.length, 0);
    assert.equal(f.queries.at(-1)?.text, "rollback");
  });
}

test("PUSH-BRIDGE nova chamada legítima da mesma participação tem identidade própria", async () => {
  const published: StaffCallOccurrence[] = [];
  const f = entryFixture({ publish: value => { published.push(value); } });
  f.state.people.splice(1);
  const first = await f.calls.execute("call", intent());
  await f.calls.execute("absent", { ...intent(21), callId: first.call.id });
  const second = await f.calls.execute("call", intent(22));
  await drain();
  assert.equal(published.length, 2);
  assert.notEqual(first.call.id, second.call.id);
  assert.equal(published[0].participationId, published[1].participationId);
  assert.equal(published[0].recipientUserId, published[1].recipientUserId);
});

for (const mode of ["throw", "reject", "pending"] as const) {
  test(`PUSH-BRIDGE Entrada preserva resultado confirmado com publicador ${mode}`, { timeout: 2000 }, async () => {
    let attempts = 0;
    const f = entryFixture({ publish: () => {
      attempts++;
      if (mode === "throw") throw new Error("SYNTHETIC_PRIVATE_FAILURE");
      if (mode === "reject") return Promise.reject(new Error("SYNTHETIC_PRIVATE_FAILURE"));
      return new Promise<void>(() => {});
    } });
    const result = await f.calls.execute("call", intent());
    await drain();
    assert.equal(result.call.status, "pending");
    assert.equal(attempts, 1);
    assert.equal(f.state.calls.length, 1);
    assert.equal(f.queries.at(-1)?.text, "commit");
  });
}

test("PUSH-BRIDGE default no-op mantém operação sem transporte configurado", async () => {
  assert.equal((await entryFixture().calls.execute("call", intent())).call.status, "pending");
});

@Module({ imports: [EventsModule, ParticipationsModule, StaffCallPublicationModule] })
class PublicationCompositionModule {}

test("PUSH-BRIDGE composição Nest real compartilha o publicador padrão entre módulos", async () => {
  // Apenas composição: não usar init/listen; lifecycle do DB acessaria PostgreSQL.
  const app = await NestFactory.create(PublicationCompositionModule, { logger: false, abortOnError: false });
  try {
    const publisher = app.get(StaffCallPublisher);
    assert.ok(publisher instanceof NoopStaffCallPublisher);
    assert.equal(Reflect.get(app.get(CallNextService), "publisher"), publisher);
    assert.equal(Reflect.get(app.get(StaffEntryCallService), "publisher"), publisher);
  } finally { await app.close(); }
});
