const test = require('node:test');
const assert = require('node:assert/strict');
const { Renderer, deferred } = require('./helpers/visualR01Harness.cjs');
const { createTransportRig, response } = require('./helpers/waitingNameTransportR02Harness.cjs');
const { createExternalRig, waiting } = require('./helpers/externalQueueR01Harness.cjs');

const historyRequests = rig => rig.requests.filter(r => r.path === '/participations/history');
async function start(rig, { pendingReads = new Map(), controller = new AbortController(),
  isCurrent = () => true, client = rig.client } = {}) {
  let outcome;
  const operation = rig.fetchWaitingEventName(client, waiting.id, waiting.eventId, {
    expectedStatus: 'waiting', contextKey: 'A:1', pendingReads, signal: controller.signal, isCurrent,
  }).then(name => { outcome = { name }; }, error => { outcome = { error }; });
  await Renderer.act(async () => {});
  return { operation, controller, pendingReads, get outcome() { return outcome; } };
}

test('R02 transport: real HTTP completes a valid name read and cleans timers and records', async () => {
  const h = await createTransportRig();
  const op = await start(h);
  await op.operation;
  assert.equal(op.outcome.name, 'Evento real');
  assert.equal(historyRequests(h).length, 1);
  assert.equal(op.pendingReads.size, 0); assert.equal(h.clock.size, 0);
});

test('R02 transport: actual 401, session refresh and replay share the remaining absolute budget', async () => {
  const h = await createTransportRig({ unauthorized: true, hangReplay: true });
  const op = await start(h);
  assert.equal(h.refreshCount, 1); assert.equal(historyRequests(h).length, 1);
  await h.clock.advance(6000); await h.renew();
  const reads = historyRequests(h);
  assert.equal(reads.length, 2); assert.equal(reads[1].at, 6000);
  assert.equal(reads[1].options.headers.Authorization, 'Bearer rotated-access');
  await h.clock.advance(1999);
  assert.equal(op.outcome, undefined); assert.equal(reads[1].options.signal.aborted, false);
  await h.clock.advance(1); await op.operation;
  assert.ok(op.outcome.error); assert.equal(reads[1].options.signal.aborted, true);
  assert.equal(op.pendingReads.size, 0); assert.equal(h.clock.size, 0);
  assert.equal(h.manager.isIdentityVerified(), true);
  assert.equal(h.storedToken, 'rotated-refresh', 'local deadline must not invalidate the renewed session');
});

test('R02 transport: valid refresh and replay return the actual name inside eight seconds', async () => {
  const h = await createTransportRig({ unauthorized: true });
  const op = await start(h);
  await h.clock.advance(4500); await h.renew(); await op.operation;
  assert.equal(op.outcome.name, 'Evento real'); assert.equal(historyRequests(h).length, 2);
  assert.equal(h.refreshCount, 1); assert.equal(h.clock.size, 0); assert.equal(op.pendingReads.size, 0);
});

test('R02 transport: expiration while awaiting shared renewal releases the read without replay', async () => {
  const h = await createTransportRig({ unauthorized: true });
  const op = await start(h);
  assert.equal(h.refreshCount, 1);
  await h.clock.advance(8000); await op.operation;
  assert.ok(op.outcome.error); assert.equal(op.pendingReads.size, 0);
  assert.equal(historyRequests(h).length, 1);
  const renewal = h.requests.find(r => r.path === '/auth/refresh');
  assert.equal(renewal.options.signal.aborted, false);
  await h.renew();
  assert.equal(historyRequests(h).length, 1, 'late refresh cannot replay the expired auxiliary request');
  assert.equal(h.manager.isIdentityVerified(), true); assert.equal(h.clock.size, 0);
  const retry = await start(h, { pendingReads: op.pendingReads });
  await retry.operation;
  assert.equal(retry.outcome.name, 'Evento real'); assert.equal(historyRequests(h).length, 2);
  assert.equal(retry.pendingReads.size, 0); assert.equal(h.clock.size, 0);
});

test('R02 transport: actual single-flight refresh remains available to an unrelated consumer', async () => {
  const h = await createTransportRig({ unauthorized: true });
  const op = await start(h);
  let other;
  const unrelated = h.client.get('/other-protected', { auth: true }).then(value => { other = value; });
  await Renderer.act(async () => {});
  assert.equal(h.refreshCount, 1);
  await Renderer.act(async () => op.controller.abort()); await op.operation;
  assert.equal(op.pendingReads.size, 0);
  await h.renew(); await unrelated;
  assert.ok(other.items); assert.equal(h.refreshCount, 1);
  assert.equal(historyRequests(h).length, 1);
  assert.equal(h.requests.filter(r => r.path === '/other-protected').length, 2);
  assert.equal(h.manager.isIdentityVerified(), true); assert.equal(h.clock.size, 0);
});

test('R02 transport: concurrent valid readers share one fetch and expire without retaining records', async () => {
  const h = await createTransportRig({ hangInitial: true });
  const pendingReads = new Map();
  const first = await start(h, { pendingReads });
  const second = await start(h, { pendingReads });
  assert.equal(historyRequests(h).length, 1); assert.equal(pendingReads.size, 1);
  await Renderer.act(async () => first.controller.abort()); await first.operation;
  assert.equal(pendingReads.size, 1);
  assert.equal(historyRequests(h)[0].options.signal.aborted, false, 'second reader still owns the read');
  await h.clock.advance(8000); await second.operation;
  assert.ok(second.outcome.error); assert.equal(pendingReads.size, 0);
  assert.equal(historyRequests(h)[0].options.signal.aborted, true); assert.equal(h.clock.size, 0);
  const retry = await start(h, { pendingReads });
  assert.equal(historyRequests(h).length, 2, 'expired entry cannot be reused');
  await Renderer.act(async () => retry.controller.abort()); await retry.operation;
  assert.equal(pendingReads.size, 0); assert.equal(h.clock.size, 0);
});

test('R02 transport: pending entries are removed immediately on invalidation during renewal', async () => {
  const h = await createTransportRig({ unauthorized: true });
  const op = await start(h);
  assert.equal(op.pendingReads.size, 1);
  await Renderer.act(async () => op.controller.abort()); await op.operation;
  assert.equal(op.pendingReads.size, 0);
  assert.equal(h.refreshCount, 1);
  await h.renew(); assert.equal(historyRequests(h).length, 1); assert.equal(h.clock.size, 0);
});

const changes = [
  ['focus', { focus: false }], ['session', { session: 2 }], ['account', { account: 'B' }],
  ['logout', { authenticated: false }],
  ['event', { participation: { ...waiting, eventId: '20000000-0000-4000-8000-000000000002' } }],
  ['participation', { participation: { ...waiting, id: '10000000-0000-4000-8000-000000000002' } }],
  ['status', { participation: { ...waiting, status: 'active' } }], ['completion', { participation: null }],
];
for (const [label, change] of changes) {
  test(`R02 transport with React effects: ${label} invalidates the old read before replay`, async () => {
    const h = await createTransportRig({ unauthorized: true });
    const ui = await createExternalRig({ clock: h.clock, httpClient: h.client });
    try {
      assert.equal(h.refreshCount, 1);
      const before = historyRequests(h).length;
      const originalSignal = historyRequests(h)[0].options.signal;
      await ui.change(change);
      const allowed = historyRequests(h).length - before;
      // New waiting contexts may create a separate valid operation; the old one cannot replay.
      await h.renew();
      assert.equal(historyRequests(h).length, before + allowed * 2);
      assert.equal(originalSignal.aborted, false, 'initial 401 already settled before cancellation');
      if (['account', 'session'].includes(label)) assert.match(ui.text(), /Evento real/);
      if (['focus', 'logout', 'status', 'completion'].includes(label)) {
        assert.equal(allowed, 0); assert.equal(historyRequests(h).length, 1);
      }
      if (['event', 'participation'].includes(label)) assert.doesNotMatch(ui.text(), /Evento real/);
    } finally { await ui.dispose(); }
    assert.equal(h.clock.size, 0);
  });
}

test('R02 transport with React effects: replacing only the client cannot reuse the old read', async () => {
  const h = await createTransportRig({ unauthorized: true });
  const ui = await createExternalRig({ clock: h.clock, httpClient: h.client });
  try {
    await ui.change({ nextClient: h.replacementClient() });
    assert.equal(historyRequests(h).length, 2);
    await h.renew();
    assert.equal(historyRequests(h).length, 3, 'only the new client replays');
    assert.match(ui.text(), /Evento real/);
  } finally { await ui.dispose(); }
  assert.equal(h.clock.size, 0);
});

test('R02 transport with React effects: unmount during renewal cancels only the auxiliary wait', async () => {
  const h = await createTransportRig({ unauthorized: true });
  const ui = await createExternalRig({ clock: h.clock, httpClient: h.client });
  await ui.dispose(); await h.renew();
  assert.equal(historyRequests(h).length, 1);
  assert.equal(h.manager.isIdentityVerified(), true); assert.equal(h.clock.size, 0);
});

test('R02 transport with React effects: contextual retry after deadline issues a new valid request', async () => {
  const h = await createTransportRig({ unauthorized: true });
  const ui = await createExternalRig({ clock: h.clock, httpClient: h.client });
  try {
    await h.clock.advance(8000); assert.match(ui.text(), /Tentar novamente/);
    await h.renew(); assert.equal(historyRequests(h).length, 1);
    await ui.retry();
    assert.equal(historyRequests(h).length, 2); assert.match(ui.text(), /Evento real/);
    assert.doesNotMatch(ui.text(), /Tentar novamente/);
  } finally { await ui.dispose(); }
  assert.equal(h.clock.size, 0);
});

test('R02 transport: consumers without contextual limits retain per-request timeout and auth replay', async () => {
  const h = await createTransportRig({ unauthorized: true, hangReplay: true });
  let outcome;
  const request = h.client.get('/standard', { auth: true }).catch(error => { outcome = error; });
  await Renderer.act(async () => {});
  await h.clock.advance(9000); assert.equal(outcome, undefined);
  await h.renew();
  assert.equal(h.requests.filter(r => r.path === '/standard').length, 2);
  await h.clock.advance(14999); assert.equal(outcome, undefined);
  await h.clock.advance(1); await request;
  assert.equal(outcome.code, 'REQUEST_TIMEOUT'); assert.equal(h.clock.size, 0);
});

test('R02 transport: every page uses the original deadline, including pending body reads', async () => {
  const first = deferred(), body = deferred();
  const h = await createTransportRig({ historyResponder: (_, page) => page === 1 ? first.promise
    : { ok: true, status: 200, text: () => body.promise } });
  const op = await start(h);
  await h.clock.advance(6000);
  await Renderer.act(async () => first.resolve(response(200, { items: [], nextCursor: 'page-2' })));
  assert.equal(historyRequests(h).length, 2);
  assert.equal(historyRequests(h)[1].at, 6000);
  await h.clock.advance(2000); await op.operation;
  assert.ok(op.outcome.error);
  assert.equal(historyRequests(h)[1].options.signal.aborted, true);
  assert.equal(op.pendingReads.size, 0); assert.equal(h.clock.size, 0);
  await Renderer.act(async () => body.resolve(JSON.stringify({ items: [], nextCursor: 'never-follow' })));
  assert.equal(historyRequests(h).length, 2); assert.equal(op.outcome.name, undefined);
});

test('R02 transport: unsupported native cancellation cannot retain records or block the next attempt', async () => {
  const h = await createTransportRig({ hangInitial: true, ignoreAbort: true });
  const op = await start(h);
  await h.clock.advance(8000); await op.operation;
  assert.ok(op.outcome.error); assert.equal(op.pendingReads.size, 0); assert.equal(h.clock.size, 0);
  const retry = await start(h, { pendingReads: op.pendingReads });
  assert.equal(historyRequests(h).length, 2);
  await Renderer.act(async () => retry.controller.abort()); await retry.operation;
  assert.equal(op.pendingReads.size, 0); assert.equal(h.clock.size, 0);
});

test('R02 transport: a real session epoch change during renewal prevents stale auth replay', async () => {
  const h = await createTransportRig({ unauthorized: true });
  const epoch = h.manager.getSessionEpoch();
  const op = await start(h, { isCurrent: () => h.manager.getSessionEpoch() === epoch });
  await Renderer.act(async () => { await h.manager.login({ email: 'a@example.invalid', password: 'test-only' }); });
  assert.notEqual(h.manager.getSessionEpoch(), epoch);
  await h.renew(); await op.operation;
  assert.equal(historyRequests(h).length, 1); assert.equal(op.outcome.name, undefined);
  assert.equal(op.pendingReads.size, 0); assert.equal(h.clock.size, 0);
});

test('R02 transport: expired or invalid context is rejected before any fetch begins', async () => {
  const h = await createTransportRig();
  await assert.rejects(h.client.get('/participations/history', { auth: true, deadlineMs: 0 }),
    error => error.code === 'REQUEST_DEADLINE_EXCEEDED');
  await assert.rejects(h.client.get('/participations/history', { auth: true, deadlineMs: 8000,
    isRequestCurrent: () => false }), error => error.code === 'STALE_OPERATION');
  assert.equal(h.requests.length, 0); assert.equal(h.clock.size, 0);
});
