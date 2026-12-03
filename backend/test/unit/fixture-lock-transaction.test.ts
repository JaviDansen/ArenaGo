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
