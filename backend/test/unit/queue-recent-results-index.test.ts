import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { idempotencyOperations, queueEntries } from "../../src/database/schema";

test("REF01 índice de resultados combina igualdade, ordenação e predicado da leitura limitada", () => {
  const config = getTableConfig(queueEntries).indexes.find(i => i.config.name === "ix_queue_entries_participation_closed")?.config;
  assert.ok(config); assert.equal(config.unique, false); assert.equal(config.method, "btree");
  assert.deepEqual(config.columns.map(c => "name" in c ? c.name : null), ["participation_id", "closed_at", "id"]);
  assert.ok(config.where);
  const where = new PgDialect().sqlToQuery(config.where).sql;
  assert.match(where, /status.* = 'closed' AND .*close_reason.* IN \('completed','absent','staff_queue_removed'\)/);
  const folder = resolve(__dirname, "../../drizzle");
  const bytes = readFileSync(resolve(folder, "0012_queue_recent_results_index.sql"));
  assert.equal(bytes.includes(13), false); assert.notEqual(bytes.subarray(0, 3).toString("hex"), "efbbbf");
  const sql = bytes.toString("utf8");
  assert.match(sql, /\("participation_id","closed_at" DESC,"id" DESC\)/);
  assert.match(sql, /WHERE "status" = 'closed' AND "close_reason" IN \('completed','absent','staff_queue_removed'\)/);
  assert.doesNotMatch(sql, /\b(UPDATE|DELETE|INSERT|DROP|ALTER|TRUNCATE)\b/i);
  const read = readFileSync(resolve(__dirname, "../../src/events/queue-results.read.ts"), "utf8");
  assert.match(read, /q.status='closed' AND q.close_reason IN \('completed','absent','staff_queue_removed'\)/);
  assert.match(read, /ORDER BY q.closed_at DESC, q.id DESC/);
});

test("REF01 índice do recibo localiza ator e atendimento sem percorrer o histórico do Staff", () => {
  const config = getTableConfig(idempotencyOperations).indexes.find(i => i.config.name === "ix_idempotency_absence_receipt")?.config;
  assert.ok(config); assert.equal(config.unique, false); assert.equal(config.method, "btree");
  assert.deepEqual(config.columns.map(c => "name" in c ? c.name : null), ["actor_user_id", "result_reference"]);
  assert.ok(config.where);
  const where = new PgDialect().sqlToQuery(config.where).sql;
  assert.match(where, /operation.* = 'absent_service_session' AND .*status.* = 'completed' AND .*http_status.* = 200/);
  const sql = readFileSync(resolve(__dirname, "../../drizzle/0012_queue_recent_results_index.sql"), "utf8");
  assert.match(sql, /CREATE INDEX "ix_idempotency_absence_receipt".*\("actor_user_id","result_reference"\) WHERE "operation" = 'absent_service_session' AND "status" = 'completed' AND "http_status" = 200/);
  assert.equal(sql.split("--> statement-breakpoint").length, 2);
  const read = readFileSync(resolve(__dirname, "../../src/events/queue-results.read.ts"), "utf8");
  assert.match(read, /op.actor_user_id=s.resolved_by_user_id/);
  assert.match(read, /op.result_reference=s.id/);
  assert.match(read, /op.operation='absent_service_session'/);
  assert.match(read, /op.status='completed' AND op.http_status=200/);
});

test("REF01 migration 0012 preserva o prefixo do journal e acrescenta somente os dois índices ao snapshot", () => {
  const folder = resolve(__dirname, "../../drizzle/meta");
  const json = (name: string) => JSON.parse(readFileSync(resolve(folder, name), "utf8"));
  const journal = json("_journal.json"), previous = json("0010_snapshot.json"), current = json("0011_snapshot.json");
  const prefix = journal.entries.slice(0, 12);
  const sha = (value: string) => createHash("sha256").update(value).digest("hex");
  assert.equal(prefix.length, 12);
  assert.equal(journal.version, "7");
  assert.equal(journal.dialect, "postgresql");
  // Pin the history through 0012 independently of the approved suffixes in the current checkout.
  assert.equal(sha(JSON.stringify(prefix.map(({ idx, version, when, tag, breakpoints }: {
    idx: number; version: string; when: number; tag: string; breakpoints: boolean;
  }) => [idx, version, when, tag, breakpoints]))),
  "f9a253ec8e04064b354ce6057a293dfab8f07295fcc65a1bf77beb36229ffb4e");
  assert.equal(sha(prefix.map(({ tag }: { tag: string }) =>
    sha(readFileSync(resolve(folder, "..", `${tag}.sql`), "utf8").replace(/\r\n/g, "\n"))).join("\n")),
  "0d0adf29ff803fabd567b9ef5ee23ede6718a8b68841bb52bfe3902425c35a81");
  assert.deepEqual(journal.entries[11], { idx: 11, version: "7", when: 1796385600002, tag: "0012_queue_recent_results_index", breakpoints: true });
  assert.equal(current.prevId, previous.id); assert.notEqual(current.id, previous.id);
  const index = current.tables["public.queue_entries"].indexes.ix_queue_entries_participation_closed;
  assert.ok(index);
  assert.deepEqual(index.columns.map((c: { expression: string; asc: boolean; nulls: string }) => [c.expression, c.asc, c.nulls]),
    [["participation_id", true, "last"], ["closed_at", false, "first"], ["id", false, "first"]]);
  delete current.tables["public.queue_entries"].indexes.ix_queue_entries_participation_closed;
  const receipt = current.tables["public.idempotency_operations"].indexes.ix_idempotency_absence_receipt;
  assert.ok(receipt);
  assert.deepEqual(receipt.columns.map((c: { expression: string; asc: boolean; nulls: string }) => [c.expression, c.asc, c.nulls]),
    [["actor_user_id", true, "last"], ["result_reference", true, "last"]]);
  assert.equal(receipt.where, '"idempotency_operations"."operation" = \'absent_service_session\' AND "idempotency_operations"."status" = \'completed\' AND "idempotency_operations"."http_status" = 200');
  delete current.tables["public.idempotency_operations"].indexes.ix_idempotency_absence_receipt;
  const { id: _id, prevId: _prev, ...actual } = current;
  const { id: _oldId, prevId: _oldPrev, ...expected } = previous;
  void _id; void _prev; void _oldId; void _oldPrev;
  assert.deepEqual(actual, expected);
});
