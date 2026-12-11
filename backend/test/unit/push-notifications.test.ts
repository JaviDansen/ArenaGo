import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPushConfig } from "../../src/push-notifications/push-config";
import { PushStaffCallPublisher } from "../../src/push-notifications/push-call-publisher";
import { PushDispatcher, type DispatchOutcome } from "../../src/push-notifications/push-dispatcher";
import { PushReceiptTracker } from "../../src/push-notifications/push-receipts";
import { PUSH_CALL_BODY, PushPermanentError, PushTransientError, type PushMessage, type PushReceipt,
  type PushTicket, type PushTransport } from "../../src/push-notifications/push-types";
import { ExpoPushTransport } from "../../src/push-notifications/expo-push.transport";
import type { StaffCallOccurrence } from "../../src/staff-notifications/staff-call-publisher";

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const T0 = Date.parse("2026-12-05T12:00:00.000Z");
const station = (n = 1, calledAt = new Date(T0).toISOString()): StaffCallOccurrence => ({ type: "station_called",
  serviceSessionId: U(100 + n), eventId: U(1), participationId: U(2), recipientUserId: U(3), calledAt });
const external = (): StaffCallOccurrence => ({ type: "external_entry_called", callId: U(200), eventId: U(1),
  participationId: U(2), recipientUserId: U(3), calledAt: new Date(T0).toISOString() });
const target = { installationId: U(50), token: "ExponentPushToken[abcdefghij123]", tokenHash: "a".repeat(64), bindingId: U(51), ttl: 120 };
const config = { queueLimit: 500, concurrency: 4, maxRetries: 2, occurrenceTtlMs: 120_000 };
const flush = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r)); };

function harness(sendImpl: (m: PushMessage) => Promise<PushTicket>, findImpl = async () => target as typeof target | null) {
  let clock = T0;
  const sent: PushMessage[] = [];
  const revoked: string[] = [];
  const outcomes: [string, DispatchOutcome][] = [];
  const transport: PushTransport = { send: async (m) => { sent.push(m); return sendImpl(m); }, getReceipts: async () => new Map() };
  const repo = { findDeliveryTarget: findImpl, revokeInvalidToken: async (id: string, h: string, b: string) => { assert.equal(b,target.bindingId); revoked.push(`${id}:${h}`); return true; } };
  const receipts = new PushReceiptTracker(transport, repo, { delayMs: 60_000, maxAgeMs: 1_800_000, limit: 10, intervalMs: 60_000 }, () => clock);
  const dispatcher = new PushDispatcher(transport, repo, receipts, config, () => clock);
  dispatcher.onOutcome = (key, outcome) => outcomes.push([key, outcome]);
  return { dispatcher, receipts, sent, revoked, outcomes, advance: (ms: number) => { clock += ms; } };
}

test("PUSH config: none é o padrão; expo exige access token e é recusado em NODE_ENV=test", () => {
  assert.equal(loadPushConfig({}, "production").provider, "none");
  assert.throws(() => loadPushConfig({ PUSH_PROVIDER: "expo", EXPO_ACCESS_TOKEN: "x".repeat(40) }, "production"), /EXPO_PUSH_PROJECT_ID/);
  if (process.env.NODE_ENV === "test") assert.throws(() => new ExpoPushTransport("x".repeat(40),5000), /FORBIDDEN_IN_TEST/);
  assert.throws(() => loadPushConfig({ PUSH_PROVIDER: "fcm" }, "production"), /none' ou 'expo/);
  assert.throws(() => loadPushConfig({ PUSH_PROVIDER: "expo" }, "production"), /EXPO_ACCESS_TOKEN/);
  assert.throws(() => loadPushConfig({ PUSH_PROVIDER: "expo", EXPO_ACCESS_TOKEN: "x".repeat(40), EXPO_PUSH_PROJECT_ID: U(99) }, "test"), /recusado/);
  const real = loadPushConfig({ PUSH_PROVIDER: "expo", EXPO_ACCESS_TOKEN: "x".repeat(40), EXPO_PUSH_PROJECT_ID: U(99) }, "production");
  assert.deepEqual([real.provider, real.queueLimit, real.concurrency, real.timeoutMs, real.maxRetries, real.occurrenceTtlMs],
    ["expo", 500, 4, 5000, 2, 120000]);
});

test("PUSH publicação: retorna imediatamente, revalida e envia texto genérico com payload mínimo", async () => {
  const h = harness(async () => ({ status: "ok", id: "ticket-1" }));
  const publisher = new PushStaffCallPublisher(h.dispatcher);
  assert.equal(publisher.publish(station()), undefined);
  await flush();
  assert.equal(h.sent.length, 1);
  const [message] = h.sent;
  assert.equal(message.body, PUSH_CALL_BODY);
  assert.deepEqual(Object.keys(message.data).sort(), ["occurrenceId", "type", "v"]);
  assert.equal(message.data.occurrenceId, U(101));
  assert.equal(JSON.stringify(message.data).includes(U(3)), false, "destinatário não vai no payload");
  assert.equal(message.ttl, 120);
  assert.equal(h.receipts.size, 1);
  assert.deepEqual(h.outcomes, [["station_called:" + U(101), "sent"]]);
});

test("PUSH deduplicação: a mesma ocorrência não é enviada duas vezes; nova chamada legítima é", async () => {
  const h = harness(async () => ({ status: "ok", id: "t" }));
  assert.equal(h.dispatcher.enqueue(station(1)), true);
  assert.equal(h.dispatcher.enqueue(station(1)), false);
  assert.equal(h.dispatcher.enqueue(station(2)), true);
  assert.equal(h.dispatcher.enqueue(external()), true);
  await flush();
  assert.deepEqual(h.sent.map((m) => m.data.occurrenceId), [U(101), U(102), U(200)]);
});

test("PUSH revalidação: ocorrência resolvida, sem instalação ou sessão revogada não envia", async () => {
  const h = harness(async () => ({ status: "ok", id: "t" }), async () => null);
  h.dispatcher.enqueue(station());
  await flush();
  assert.equal(h.sent.length, 0);
  assert.deepEqual(h.outcomes.map(([, o]) => o), ["not_eligible"]);
});

test("PUSH validade: chamada antiga não é enviada", async () => {
  const h = harness(async () => ({ status: "ok", id: "t" }));
  h.dispatcher.enqueue(station(1, new Date(T0 - 121_000).toISOString()));
  await flush();
  assert.equal(h.sent.length, 0);
  assert.deepEqual(h.outcomes.map(([, o]) => o), ["expired"]);
});

test("PUSH falhas transitórias: duas retentativas com backoff; permanentes não repetem", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const h = harness(async () => { calls += 1; throw new PushTransientError("PUSH_HTTP_503"); });
  h.dispatcher.enqueue(station());
  await flush();
  for (const ms of [1_000, 4_000]) { h.advance(ms); t.mock.timers.tick(ms); await flush(); }
  assert.equal(calls, 3, "primeira tentativa + 2 retentativas");
  assert.equal(h.outcomes.at(-1)?.[1], "failed");
  const p = harness(async () => { throw new PushPermanentError("PUSH_HTTP_401"); });
  p.dispatcher.enqueue(station());
  await flush();
  assert.equal(p.sent.length, 1);
  assert.deepEqual(p.outcomes.map(([, o]) => o), ["provider_rejected"]);
});

test("PUSH fila limitada e falha do repositório não afetam quem publica", async () => {
  const h = harness(async () => new Promise<PushTicket>(() => {}), async () => target);
  const small = new PushDispatcher({ send: async () => new Promise<PushTicket>(() => {}), getReceipts: async () => new Map() },
    { findDeliveryTarget: async () => target, revokeInvalidToken: async () => true }, h.receipts,
    { ...config, queueLimit: 1, concurrency: 1 }, () => T0);
  assert.equal(small.enqueue(station(1)), true);
  await flush();
  assert.equal(small.enqueue(station(2)), true);
  assert.equal(small.enqueue(station(3)), false, "fila cheia descarta sem lançar");
  assert.equal(small.enqueue({ type: "station_called" } as unknown as StaffCallOccurrence), false);
  const broken = new PushStaffCallPublisher({ enqueue: () => { throw new Error("x"); } } as unknown as PushDispatcher);
  assert.throws(() => broken.publish(station()), /x/, "o adaptador real nunca lança; a ponte ainda isola (publishCommittedStaffCall)");
  small.stop();
});

test("PUSH ticket DeviceNotRegistered revoga só a instalação com o mesmo token", async () => {
  const h = harness(async () => ({ status: "error", error: "DeviceNotRegistered" }));
  h.dispatcher.enqueue(station());
  await flush();
  assert.deepEqual(h.revoked, [`${target.installationId}:${target.tokenHash}`]);
  assert.deepEqual(h.outcomes.map(([, o]) => o), ["token_invalid"]);
});

test("PUSH receipts: consulta após o atraso, revoga token inválido com hash do ticket, descarta antigos", async () => {
  let clock = T0;
  const asked: string[][] = [];
  const revoked: string[] = [];
  const answers = new Map<string, PushReceipt>([["a", { status: "ok" }], ["b", { status: "error", error: "DeviceNotRegistered" }]]);
  const transport: PushTransport = { send: async () => ({ status: "ok", id: "x" }),
    getReceipts: async (ids) => { asked.push(ids); return new Map(ids.filter((id) => answers.has(id)).map((id) => [id, answers.get(id)!])); } };
  const tracker = new PushReceiptTracker(transport, { revokeInvalidToken: async (i, h, b) => { assert.equal(b,"binding"); revoked.push(`${i}:${h}`); return true; } },
    { delayMs: 60_000, maxAgeMs: 600_000, limit: 3, intervalMs: 60_000 }, () => clock);
  tracker.track("a", "inst-a", "h-a", "binding"); tracker.track("b", "inst-b", "h-b", "binding"); tracker.track("c", "inst-c", "h-c", "binding");
  await tracker.check();
  assert.equal(asked.length, 0, "antes do atraso não consulta");
  clock += 60_000;
  await tracker.check();
  assert.deepEqual(asked, [["a", "b", "c"]]);
  assert.deepEqual(revoked, ["inst-b:h-b"]);
  assert.equal(tracker.size, 1, "c segue aguardando o receipt");
  clock += 600_001;
  await tracker.check();
  assert.equal(tracker.size, 0, "ticket sem receipt expira (estratégia não durável)");
  tracker.track("d", "i", "h", "binding"); tracker.track("e", "i", "h", "binding"); tracker.track("f", "i", "h", "binding"); tracker.track("g", "i", "h", "binding");
  assert.equal(tracker.size, 3, "memória limitada");
});

test("PUSH transporte Expo: access token, timeout e classificação sem vazar token", async () => {
  const seen: { url: string; auth: string; body: unknown }[] = [];
  const reply = (status: number, body: unknown) => async (url: string, init: { headers: Record<string, string>; body: string }) => {
    seen.push({ url, auth: init.headers.Authorization, body: JSON.parse(init.body) });
    return { ok: status < 300, status, json: async () => body };
  };
  const ok = new ExpoPushTransport("secret-token-123456789", 5000, reply(200, { data: [{ status: "ok", id: "tk" }] }));
  const message = { to: target.token, title: "ArenaGO", body: PUSH_CALL_BODY,
    data: { v: 1 as const, type: "station_called" as const, occurrenceId: U(1) }, priority: "high" as const,
    sound: "default" as const, channelId: "arena-calls", ttl: 60 };
  assert.deepEqual(await ok.send(message), { status: "ok", id: "tk" });
  assert.equal(seen[0].auth, "Bearer secret-token-123456789");
  await assert.rejects(new ExpoPushTransport("t".repeat(20), 5000, reply(503, {})).send(message), PushTransientError);
  await assert.rejects(new ExpoPushTransport("t".repeat(20), 5000, reply(429, {})).send(message), PushTransientError);
  await assert.rejects(new ExpoPushTransport("t".repeat(20), 5000, reply(401, {})).send(message), PushPermanentError);
  const failing = new ExpoPushTransport("t".repeat(20), 5000, async () => { throw Object.assign(new Error("x"), { name: "TimeoutError" }); });
  await assert.rejects(failing.send(message), (e: unknown) => e instanceof PushTransientError && !String((e as Error).message).includes(target.token));
  const receipts = await new ExpoPushTransport("t".repeat(20), 5000,
    reply(200, { data: { r1: { status: "error", details: { error: "DeviceNotRegistered" } } } })).getReceipts(["r1", "r2"]);
  assert.deepEqual([...receipts], [["r1", { status: "error", error: "DeviceNotRegistered" }]]);
});
