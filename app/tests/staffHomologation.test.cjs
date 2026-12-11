const assert = require('node:assert/strict');
const test = require('node:test');
const { loadModule } = require('./helpers/questionnaireHarness.cjs');
const entry = loadModule('services/staffEntryService.js', require).exports;
const ops = loadModule('services/staffOperationsService.js', name =>
  name === './staffEntryService.js' ? entry : require(name)).exports;
const { createStaffDashboardStore, staffExperienceCatalogSignature } = loadModule('services/staffDashboardService.js', name =>
  name === './staffOperationsService' ? ops : require(name)).exports;
const eventId = '11111111-1111-4111-8111-111111111111';
const experienceId = '33333333-3333-4333-8333-333333333333';
const secondExperience = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const stationId = '44444444-4444-4444-8444-444444444444';
const plain = value => JSON.parse(JSON.stringify(value));
const body = (count = 1) => ({ eventId, stations: [{ id: stationId, experienceId,
  label: 'Estação', availability: 'available', pendingServiceSessionId: null }],
  experienceQueues: [{ experienceId, waitingCount: count }, { experienceId: secondExperience, waitingCount: 0 }] });
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject }; };

function auditHarness() {
  let context = { eventId, userId: 'A', epoch: 1, revision: 1 };
  let stationResponse = { ...body(), experienceQueues: [{ experienceId, waitingCount: 1 }] };
  let experienceResponse = { eventId, experiences: [{ id: experienceId, name: 'Play' }] };
  const calls = [];
  const store = createStaffDashboardStore({ getContext: () => context, client: { async get(url) {
    calls.push(url);
    const result = url.endsWith('/stations') ? stationResponse : url.endsWith('/experiences') ? experienceResponse
      : { eventId: context.eventId, externalQueueEnabled: true, canManage: true, observedAt: '2026-11-10T15:00:00.000Z',
        waitingCount: 0, waiting: [], pendingCall: null, canCall: false, canConfirm: false, canMarkAbsent: false, canRemove: false };
    if (result instanceof Error) throw result;
    return result;
  } } });
  store.setContext(context);
  return { store, calls,
    stations(value) { stationResponse = value; },
    experiences(value) { experienceResponse = value; },
    context(change) { context = change ? { ...context, ...change } : null; store.setContext(context); },
    expCalls() { return calls.filter(url => url.endsWith('/experiences')).length; } };
}

test('HOMOL-AUD-02 resumo descobre inclusão e remoção sem estação; estável não consulta catálogo', async () => {
  const h = auditHarness(); await h.store.refreshPanel();
  assert.equal(h.expCalls(), 1);
  h.stations(body());
  await h.store.pollStations();
  assert.ok(staffExperienceCatalogSignature(h.store.getSnapshot()));
  h.experiences({ eventId, experiences: [{ id: experienceId, name: 'Play' }, { id: secondExperience, name: 'Sem estação' }] });
  await h.store.syncOrphanExperiences();
  assert.equal(h.expCalls(), 2);
  assert.equal(h.store.getSnapshot().experiences[1].name, 'Sem estação');
  for (let i = 0; i < 3; i++) { await h.store.pollStations(); await h.store.syncOrphanExperiences(); }
  assert.equal(h.expCalls(), 2, 'resumo estável sem GET por experiência/ciclo');
  const single = body(); single.experienceQueues = [single.experienceQueues[0]];
  h.stations(single); await h.store.pollStations();
  h.experiences({ eventId, experiences: [{ id: experienceId, name: 'Play' }] });
  await h.store.syncOrphanExperiences();
  assert.equal(h.store.getSnapshot().experiences.length, 1);
  assert.equal(h.expCalls(), 3);
  assert.equal(staffExperienceCatalogSignature(h.store.getSnapshot()), null);
});

test('HOMOL-AUD-02 divergência persistente é deduplicada; legado não implica remoção', async () => {
  const h = auditHarness(); await h.store.refreshPanel();
  h.stations(body()); await h.store.pollStations();
  await h.store.syncOrphanExperiences();
  assert.equal(h.expCalls(), 2);
  for (let i = 0; i < 3; i++) { await h.store.pollStations(); await h.store.syncOrphanExperiences(); }
  assert.equal(h.expCalls(), 2, '200 divergente não causa loop');
  h.experiences({ eventId, experiences: [{ id: experienceId, name: 'Play' }, { id: secondExperience, name: 'Sem estação' }] });
  await h.store.refreshExperiences();
  const legacy = body(); delete legacy.experienceQueues;
  h.stations(legacy); await h.store.pollStations();
  const before = h.expCalls(); await h.store.syncOrphanExperiences();
  assert.equal(h.expCalls(), before);
  assert.equal(h.store.getSnapshot().experiences.length, 2);
  assert.equal(staffExperienceCatalogSignature(h.store.getSnapshot()), null);
});

test('HOMOL-AUD-02 múltiplas estações usam uma assinatura; zero estações permite descoberta', async () => {
  const h = auditHarness(); await h.store.refreshPanel();
  const multi = body(); multi.stations.push({ ...multi.stations[0], id: '66666666-6666-4666-8666-666666666666' });
  h.stations(multi); await h.store.pollStations();
  await h.store.syncOrphanExperiences(); await h.store.syncOrphanExperiences();
  assert.equal(h.expCalls(), 2);
  assert.equal(h.store.getSnapshot().experienceQueues.length, 2);
  const empty = body(); empty.stations = [];
  h.stations(empty); await h.store.pollStations(); await h.store.syncOrphanExperiences();
  assert.equal(h.expCalls(), 2, 'mesmas referências não reconsultam por alteração de estações');
});

test('HOMOL-AUD-02 descoberta tardia não atravessa contexto e negativa bloqueia dados', async () => {
  for (const change of [{ userId: 'B' }, { eventId: secondExperience }, { epoch: 2 }, { revision: 2 }, null]) {
    const h = auditHarness(); await h.store.refreshPanel();
    h.stations(body()); await h.store.pollStations();
    const late = deferred(); h.experiences(late.promise);
    const flight = h.store.syncOrphanExperiences(); h.context(change);
    late.resolve({ eventId, experiences: [{ id: secondExperience, name: 'Antiga' }] }); await flight;
    assert.equal(h.store.getSnapshot().experiences.length, 0);
  }
  for (const status of [401, 403]) {
    const h = auditHarness(); await h.store.refreshPanel();
    h.stations(body()); await h.store.pollStations();
    h.experiences(Object.assign(new Error('negada'), { status }));
    await h.store.syncOrphanExperiences();
    assert.equal(h.store.getSnapshot().accessLocked, true);
    assert.equal(h.store.getSnapshot().experienceQueues, null);
    assert.equal(h.store.getSnapshot().experiences.length, 0);
  }
});

test('HOMOL-AUD-03 falha manual rede/503/malformada conserva par somente sob stale e recupera', async () => {
  for (const failure of [Object.assign(new Error('offline'), { isNetworkError: true }),
    Object.assign(new Error('timeout'), { isTimeout: true }), Object.assign(new Error('503'), { status: 503 }),
    { ...body(), experienceQueues: null }]) {
    const h = auditHarness(); await h.store.refreshPanel();
    const previous = h.store.getSnapshot();
    h.stations(failure); await h.store.refreshStations();
    const stale = h.store.getSnapshot();
    assert.equal(stale.stationStatus, 'ready'); assert.equal(stale.stationError, 'stale');
    assert.equal(stale.stations, previous.stations);
    assert.equal(stale.experienceQueues, previous.experienceQueues);
    h.stations(body(5)); await h.store.refreshStations();
    assert.equal(h.store.getSnapshot().stationError, null);
    assert.equal(h.store.getSnapshot().experienceQueues[0].waitingCount, 5);
  }
});

test('HOMOL-AUD-03 falha inicial e revalidação negada não restauram snapshot protegido', async () => {
  for (const status of [401, 403, 404]) {
    const h = auditHarness(); await h.store.refreshPanel();
    h.stations(Object.assign(new Error('negada'), { status })); await h.store.refreshStations();
    assert.equal(h.store.getSnapshot().experienceQueues, null);
    h.stations(Object.assign(new Error('503'), { status: 503 })); await h.store.refreshPanel();
    assert.equal(h.store.getSnapshot().accessLocked, true);
    assert.equal(h.store.getSnapshot().experienceQueues, null);
    assert.equal(h.store.getSnapshot().stations.length, 0);
  }
  const h = auditHarness(); h.stations(Object.assign(new Error('offline'), { isNetworkError: true }));
  await h.store.refreshStations();
  assert.equal(h.store.getSnapshot().stationError, 'network');
  assert.equal(h.store.getSnapshot().experienceQueues, null);
});

test('HOMOL-AUD-03 revogação concorrente, acesso incerto e resposta manual atrasada não restauram', async () => {
  for (const transition of ['revoke', 'revoke200', 'verifying', 'uncertain', 'replace', 'user', 'event', 'epoch', 'revision']) {
    const h = auditHarness(); await h.store.refreshPanel();
    const late = deferred(); h.stations(late.promise); const flight = h.store.refreshStations();
    let verification, verifyGate;
    if (transition.startsWith('revoke')) h.store.reportAccessDenied();
    if (transition === 'verifying') {
      verifyGate = deferred(); h.stations(verifyGate.promise);
      verification = h.store.verifyStationAccess({ stationId, experienceId });
      assert.equal(h.store.getSnapshot().verifyingAccess, true);
    }
    if (transition === 'uncertain') {
      h.stations(Object.assign(new Error('503'), { status: 503 }));
      await h.store.verifyStationAccess({ stationId, experienceId });
    }
    if (transition === 'replace') { h.stations(body(5)); await h.store.refreshStations(); }
    if (transition === 'user') h.context({ userId: 'B' });
    if (transition === 'event') h.context({ eventId: secondExperience });
    if (transition === 'epoch') h.context({ epoch: 2 });
    if (transition === 'revision') h.context({ revision: 2 });
    const after = h.store.getSnapshot();
    if (transition === 'revoke200') late.resolve(body(5));
    else late.reject(Object.assign(new Error('503 antiga'), { status: 503 }));
    await flight;
    assert.equal(h.store.getSnapshot(), after);
    if (verification) { verifyGate.resolve(body()); await verification; }
  }
});

test('HOMOL-02 parser distingue legado desconhecido, zero e contagens válidas sem estação', () => {
  const legacy = body(); delete legacy.experienceQueues;
  assert.equal(ops.parseStaffStations(legacy, eventId).experienceQueues, null);
  for (const count of [0, 1, 5, Number.MAX_SAFE_INTEGER]) {
    const result = ops.parseStaffStations(body(count), eventId);
    assert.deepEqual(plain(result.experienceQueues), body(count).experienceQueues);
    assert.equal(result.stations.length, 1);
  }
});

test('HOMOL-02 parser rejeita UUID, duplicidade, contagens, escopo e resumo parcial inválidos', () => {
  for (const value of [null, {}, [{ experienceId: 'bad', waitingCount: 0 }],
    [{ experienceId, waitingCount: -1 }], [{ experienceId, waitingCount: 0.5 }],
    [{ experienceId, waitingCount: '1' }], [{ experienceId, waitingCount: NaN }],
    [{ experienceId, waitingCount: Number.MAX_SAFE_INTEGER + 1 }],
    [{ experienceId: secondExperience, waitingCount: 0 }],
    [{ experienceId: secondExperience, waitingCount: 0 }, { experienceId: secondExperience.toUpperCase(), waitingCount: 1 }]]) {
    assert.throws(() => ops.parseStaffStations({ ...body(), experienceQueues: value }, eventId), /filas/);
  }
  assert.throws(() => ops.parseStaffStations(body(), secondExperience), /inválida/);
});

test('HOMOL-02 inicial/manual/polling/retorno usam stations sem chamadas extras; stale preserva conjunto', async () => {
  const context = { eventId, userId: 'A', epoch: 1, revision: 1 };
  let response = body(), count = 0;
  const store = createStaffDashboardStore({ getContext: () => context, client: { async get(url, options) {
    assert.equal(options.auth, true); count++;
    if (response instanceof Error) throw response;
    if (url.endsWith('/stations')) return response;
    if (url.endsWith('/experiences')) return { eventId, experiences: [] };
    return { eventId, externalQueueEnabled: true, canManage: true, observedAt: '2026-11-10T15:00:00.000Z',
      waitingCount: 0, waiting: [], pendingCall: null, canCall: false, canConfirm: false, canMarkAbsent: false, canRemove: false };
  } } });
  store.setContext(context); assert.equal(store.getSnapshot().experienceQueues, null);
  await store.refreshStations(); assert.equal(count, 1);
  response = body(5); await store.pollStations(); assert.equal(count, 2);
  assert.equal(store.getSnapshot().experienceQueues[0].waitingCount, 5);
  response = Object.assign(new Error('offline'), { isNetworkError: true });
  await store.pollStations(); assert.equal(count, 3);
  assert.equal(store.getSnapshot().stationError, 'stale');
  assert.equal(store.getSnapshot().experienceQueues[0].waitingCount, 5);
  response = body(0); await store.refreshPanel(); assert.equal(count, 6);
  await store.revalidateOnReturn(); assert.equal(count, 9);
  assert.equal(store.getSnapshot().experienceQueues[0].waitingCount, 0);
  const legacy = body(); delete legacy.experienceQueues; response = legacy;
  await store.pollStations(); assert.equal(store.getSnapshot().experienceQueues, null);
});

test('HOMOL-02 erro inicial não fabrica zero; acesso incerto limpa resumo', async () => {
  const context = { eventId, userId: 'A', epoch: 1, revision: 1 };
  let response = Object.assign(new Error('offline'), { isNetworkError: true });
  const store = createStaffDashboardStore({ getContext: () => context, client: { async get() {
    if (response instanceof Error) throw response; return response;
  } } });
  store.setContext(context); await store.refreshStations();
  assert.equal(store.getSnapshot().experienceQueues, null);
  response = body(); await store.pollStations();
  assert.equal(store.getSnapshot().experienceQueues[0].waitingCount, 1);
  response = Object.assign(new Error('503'), { status: 503 });
  await store.verifyStationAccess({ stationId, experienceId });
  assert.equal(store.getSnapshot().experienceQueues, null);
});

for (const status of [401, 403, 404]) test(`HOMOL-02 revogação ${status} remove resumo e resposta antiga não restaura`, async () => {
  let context = { eventId, userId: 'A', epoch: 1, revision: 1 };
  let response = body();
  const store = createStaffDashboardStore({ getContext: () => context, client: { async get() {
    if (response instanceof Error) throw response; return response;
  } } });
  store.setContext(context); await store.refreshStations();
  const late = deferred(); response = late.promise; const old = store.pollStations();
  response = Object.assign(new Error('denied'), { status }); await store.refreshStations();
  assert.equal(store.getSnapshot().experienceQueues, null);
  late.resolve(body(5)); await old; assert.equal(store.getSnapshot().experienceQueues, null);
  response = body(); await store.refreshStations();
  assert.equal(store.getSnapshot().experienceQueues[0].waitingCount, 1);
  for (const change of [{ userId: 'B' }, { eventId: secondExperience }, { epoch: 2 }, { revision: 2 }]) {
    context = { eventId, userId: 'A', epoch: 1, revision: 1 };
    store.setContext(context); response = body(); await store.refreshStations();
    const delayed = deferred(); response = delayed.promise; const flight = store.pollStations();
    context = { ...context, ...change }; store.setContext(context);
    delayed.resolve(body(5)); await flight;
    assert.equal(store.getSnapshot().experienceQueues, null);
    assert.equal(store.getSnapshot().stations.length, 0);
  }
});
