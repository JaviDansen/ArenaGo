import assert from "node:assert/strict";
import test from "node:test";
import { withFixtureLockTransaction } from "../integration/fixture-lock-transaction";

test("fixture descarta a conexão após falha de rollback e preserva ambos os erros", async () => {
  const primary = new Error("Falha de setup do lock");
  const rollback = new Error("Falha de rollback");
  const calls: (string | boolean | undefined)[] = [];
  const client = {
    async query(statement: string) {
      calls.push(statement);
      if (statement === "ROLLBACK") throw rollback;
    },
    release(destroy?: boolean) { calls.push("release", destroy); },
  };
  await assert.rejects(withFixtureLockTransaction(client, async () => { throw primary; }), error => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [primary, rollback]);
    return true;
  });
  assert.deepEqual(calls, ["BEGIN", "ROLLBACK", "release", true]);
});

test("fixture preserva resultado undefined, commit e liberação única", async () => {
  const calls: (string | boolean)[] = [];
  const client = {
    async query(statement: string) { calls.push(statement); },
    release(destroy?: boolean) { calls.push("release", Boolean(destroy)); },
  };
  assert.equal(await withFixtureLockTransaction(client, async () => undefined), undefined);
  assert.deepEqual(calls, ["BEGIN", "COMMIT", "release", false]);
});

test("fixture propaga erro primário idêntico após rollback", async () => {
  const primary = new Error("Falha primária");
  const calls: (string | boolean)[] = [];
  const client = {
    async query(statement: string) { calls.push(statement); },
    release(destroy?: boolean) { calls.push("release", Boolean(destroy)); },
  };
  await assert.rejects(withFixtureLockTransaction(client, async () => { throw primary; }), error => error === primary);
  assert.deepEqual(calls, ["BEGIN", "ROLLBACK", "release", false]);
});

test("fixture agrega falhas de callback, rollback e release na ordem", async () => {
  const primary = new Error("Falha primária");
  const rollback = new Error("Falha de rollback");
  const release = new Error("Falha de release");
  const calls: (string | boolean)[] = [];
  const client = {
    async query(statement: string) {
      calls.push(statement);
      if (statement === "ROLLBACK") throw rollback;
    },
    release(destroy?: boolean) { calls.push("release", Boolean(destroy)); throw release; },
  };
  await assert.rejects(withFixtureLockTransaction(client, async () => { throw primary; }), error => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [primary, rollback, release]);
    return true;
  });
  assert.deepEqual(calls, ["BEGIN", "ROLLBACK", "release", true]);
});

test("fixture propaga falha única de release após commit", async () => {
  const release = new Error("Falha de release");
  const calls: (string | boolean)[] = [];
  const client = {
    async query(statement: string) { calls.push(statement); },
    release(destroy?: boolean) { calls.push("release", Boolean(destroy)); throw release; },
  };
  await assert.rejects(withFixtureLockTransaction(client, async () => 42), error => error === release);
  assert.deepEqual(calls, ["BEGIN", "COMMIT", "release", false]);
});
