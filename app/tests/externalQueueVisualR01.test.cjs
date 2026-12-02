const test = require('node:test');
const assert = require('node:assert/strict');
const { Renderer, deferred } = require('./helpers/visualR01Harness.cjs');
const { createExternalRig, waiting, historyItem } = require('./helpers/externalQueueR01Harness.cjs');

test('R01 queue: real name, focus recovery, valid call and backend active transition', async () => {
  const h = await createExternalRig();
  try {
    assert.match(h.text(), /Evento real/); assert.equal(h.tree.root.findByProps({ accessibilityLabel: 'Posição 7 na fila' }).props.children.join(''), '7º');
    assert.equal(h.requests.length, 1);
    await h.change({ focus: false }); await h.change({ focus: true });
    assert.match(h.text(), /Evento real/);
    const beforeCall = h.requests.length;
    await h.change({ participation: { ...waiting, externalEntryCall: {
      participationId: waiting.id, eventId: 'wrong-event', kind: 'external_entry', status: 'pending',
    } } });
    assert.doesNotMatch(h.text(), /VOCÊ FOI CHAMADO/);
    await h.change({ participation: { ...waiting, externalEntryCall: {
      callId: '30000000-0000-4000-8000-000000000001', participationId: waiting.id, eventId: waiting.eventId,
      kind: 'external_entry', status: 'pending', calledAt: '2026-11-01T10:10:00.000000Z',
    } } });
    assert.match(h.text(), /VOCÊ FOI CHAMADO/); assert.equal(h.tree.root.findAllByProps({ accessibilityLabel: 'Posição 7 na fila' }).length, 0);
    assert.equal(h.requests.length, beforeCall, 'call updates do not duplicate the name read');
    assert.equal(h.tree.root.findAllByType('RealArena').length, 0);
    await h.change({ participation: { ...waiting, status: 'active' } });
    assert.equal(h.tree.root.findAllByType('RealArena').length, 1);
    assert.deepEqual(h.navigation, []);
  } finally { await h.dispose(); }
});

test('R01 queue: focus return recovers after invalidating a pending read', async () => {
  const first = deferred(), second = deferred(); let count = 0;
  const h = await createExternalRig({ getPage: () => ++count === 1 ? first.promise : second.promise });
  try {
    await h.change({ focus: false });
    await Renderer.act(async () => first.resolve({ items: [], nextCursor: 'do-not-follow' }));
    assert.equal(count, 1);
    await h.change({ focus: true });
    await Renderer.act(async () => second.resolve({ items: [historyItem()], nextCursor: null }));
    assert.match(h.text(), /Evento real/); assert.equal(count, 2);
  } finally { await h.dispose(); }
});

test('R02 queue: immediate focus return starts a valid read instead of reusing invalidated transport', async () => {
  const d = deferred();
  const h = await createExternalRig({ getPage: () => d.promise });
  try {
    await h.change({ focus: false }); await h.change({ focus: true });
    assert.equal(h.requests.length, 2);
    await Renderer.act(async () => d.resolve({ items: [historyItem()], nextCursor: null }));
    assert.match(h.text(), /Evento real/);
  } finally { await h.dispose(); }
});

test('R01 queue: old responses cannot cross account, session, focus, event, participation, logout or completion', async () => {
  for (const change of [{ account: 'B' }, { session: 2 }, { authenticated: false }, { focus: false },
    { participation: { ...waiting, eventId: '20000000-0000-4000-8000-000000000002' } },
    { participation: { ...waiting, id: '10000000-0000-4000-8000-000000000002' } }, { participation: null }]) {
    const d = deferred(), next = deferred(); let count = 0;
    const h = await createExternalRig({ getPage: () => ++count === 1 ? d.promise : next.promise });
    try {
      await h.change(change);
      await Renderer.act(async () => d.resolve({ items: [historyItem(waiting, 'Resposta antiga')], nextCursor: null }));
      assert.doesNotMatch(h.text(), /Resposta antiga/);
    } finally { await h.dispose(); }
  }
});

test('R01 queue: distinct late response and retry cannot replace the current account result', async () => {
  const first = deferred(), second = deferred(); let count = 0;
  const h = await createExternalRig({ getPage: () => ++count === 1 ? first.promise : second.promise });
  try {
    await h.change({ account: 'B', session: 2 });
    await Renderer.act(async () => second.resolve({ items: [historyItem(waiting, 'Nome atual')], nextCursor: null }));
    await Renderer.act(async () => first.resolve({ items: [historyItem(waiting, 'Nome antigo')], nextCursor: null }));
    assert.match(h.text(), /Nome atual/); assert.doesNotMatch(h.text(), /Nome antigo/);
  } finally { await h.dispose(); }
});

test('R01 queue: name failure offers contextual recovery and does not add a permanent refresh', async () => {
  let count = 0;
  const h = await createExternalRig({ getPage: async () => {
    if (++count === 1) throw new Error('offline'); return { items: [historyItem()], nextCursor: null };
  } });
  try {
    assert.match(h.text(), /Evento indisponível/); await h.retry();
    assert.match(h.text(), /Evento real/); assert.doesNotMatch(h.text(), /Tentar novamente|Atualizar participação/);
  } finally { await h.dispose(); }
});

test('R01 queue: pagination has finite page/time budgets, repeated cursor detection and unmount cancellation', async () => {
  for (const mode of ['pages', 'cursor', 'time', 'unmount']) {
    const d = deferred(); let pages = 0;
    const h = await createExternalRig({ getPage: () => {
      pages += 1;
      return mode === 'time' || mode === 'unmount' ? d.promise
        : Promise.resolve({ items: [], nextCursor: mode === 'cursor' ? 'same' : `cursor-${pages}` });
    } });
    try {
      if (mode === 'unmount') {
        await h.dispose(); await Renderer.act(async () => d.resolve({ items: [], nextCursor: 'later' }));
        assert.equal(pages, 1); assert.equal(h.clock.size, 0); continue;
      }
      if (mode === 'time') await h.clock.advance(8000);
      assert.match(h.text(), /Tentar novamente/);
      assert.equal(pages, mode === 'pages' ? 10 : mode === 'cursor' ? 2 : 1);
      if (mode === 'time') {
        await Renderer.act(async () => d.resolve({ items: [], nextCursor: 'too-late' }));
        assert.equal(pages, 1);
      }
    } finally { if (mode !== 'unmount') await h.dispose(); }
  }
});
