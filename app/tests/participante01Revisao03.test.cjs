// PARTICIPANTE-01 R03: serviço e cliente HTTP reais, transporte/armazenamento controlados.
// Nenhum sleep, rede ou banco. Cada corrida tem um sinal explícito de entrada e liberação.
const assert = require('node:assert/strict');
const test = require('node:test');
const { loadModule } = require('./helpers/questionnaireHarness.cjs');
const { USER_A, USER_B, EVENT_A, EVENT_B, uuid, deferred } = require('./helpers/admissionBackend.cjs');

const service = loadModule('services/eventAdmissionService.js', name => {
  if (name === 'react-native') return { Platform: { OS: 'web' } };
  if (name === 'expo-crypto') return {};
  if (name === 'expo-secure-store') return {};
  if (name === './httpClient') return { httpClient: {} };
  return require(name);
}).exports;
const { createHttpClient } = loadModule('services/httpClient.js', name => {
  assert.equal(name, '../config/apiConfig');
  return { DEFAULT_HTTP_TIMEOUT_MS: 0, resolveApiBaseUrl: () => 'http://admission.test/api/v1' };
}).exports;
const KEY = uuid('3', 1), NEXT_KEY = uuid('3', 2), PARTICIPATION = uuid('2', 1);
const initialIntent = (eventId = EVENT_A, key = KEY, attempts = 1) =>
  ({ userId: USER_A, eventId, key, attempts, confirmedParticipationId: null });

function storageRig() {
  const raw = service.createAdmissionIntentStorage({ platformOS: 'web' });
  const paused = new Map();
  const storage = Object.fromEntries(Object.keys(raw).map(method => [method, async (...args) => {
    const gate = paused.get(method);
    const selected = gate && gate.accepts(args);
    if (selected) paused.delete(method);
    const value = await raw[method](...args);
    if (selected) { gate.entered.resolve(value); await gate.release.promise; }
    return value;
  }]));
  return { raw, storage, pause(method, accepts = () => true) {
    const gate = { entered: deferred(), release: deferred(), accepts };
    paused.set(method, gate);
    return gate;
  } };
}

function rig() {
  let epoch = 1, identity = { userId: USER_A, epoch }, refreshes = 0;
  let snapshot = { ...identity, status: 'ready', participation: null };
  let unauthorized = false, serial = 0, refreshGate = null, snapshotReady = true;
  const scope = {}, requests = [], responses = new Map(), participations = [];
  const tokens = new Map();
  const persistence = storageRig();
  const token = () => {
    if (!identity) return null;
    const value = `test-session-${identity.userId}-${identity.epoch}`;
    tokens.set(value, { ...identity });
    return value;
  };
  const client = createHttpClient({
    getAccessToken: token, getSessionEpoch: () => epoch,
    fetchImpl: async (url, options) => {
      const path = url.slice('http://admission.test/api/v1'.length);
      const actor = tokens.get(options.headers.Authorization?.slice('Bearer '.length));
      const body = options.body ? JSON.parse(options.body) : null;
      const request = { path, body, actor, key: options.headers['Idempotency-Key'] ?? null };
      requests.push(request);
      assert.ok(actor, 'nenhuma requisição autenticada usa identidade ausente');
      if (unauthorized && path === '/participations') {
        unauthorized = false;
        return { ok: false, status: 401, json: async () => ({ code: 'ACCESS_TOKEN_EXPIRED' }) };
      }
      let result;
      if (path === '/events/lookup') {
        const eventId = body.accessCode === 'XYZ' ? EVENT_B : EVENT_A;
        result = { event: { id: eventId, name: 'Arena', timezone: 'America/Sao_Paulo',
          startsAt: '2026-11-08T10:00:00.000Z', officialEndsAt: '2026-11-08T20:00:00.000Z',
          operationalDeadlineAt: '2026-11-08T21:00:00.000Z', externalQueueEnabled: true },
        eligibility: { eligible: true, blockingReasons: [] } };
      } else if (path === '/participations') {
        let participation = participations.find(p => p.userId === actor.userId && p.key === request.key);
        if (!participation) {
          participation = { id: PARTICIPATION, eventId: body.eventId, userId: actor.userId,
            key: request.key, status: 'waiting' };
          participations.push(participation);
        }
        result = { participationId: participation.id };
      } else if (path === '/participations/current') {
        result = { participation: participations.find(p => p.userId === actor.userId) ?? null };
      } else if (path.startsWith('/participations/admission-intents/')) {
        const participation = participations.find(p => p.userId === actor.userId && p.key === request.key);
        result = { intent: participation ? { state: 'completed', participationId: participation.id }
          : { state: path.endsWith('/abandon') ? 'abandoned' : 'not_found' } };
      } else {
        const participation = participations.find(p => path === `/participations/${p.id}` && p.userId === actor.userId);
        result = { participation };
      }
      const gate = responses.get(path);
      if (gate) { responses.delete(path); gate.entered.resolve(request); await gate.release.promise; }
      return { ok: true, status: path === '/participations' ? 201 : 200, json: async () => result };
    },
  });
  client.setAuthHandlers({ getAuthScope: () => scope, onUnauthorized: async () => {
    refreshGate.entered.resolve();
    await refreshGate.release.promise;
    return token();
  } });
  const store = service.createEventAdmissionStore({ client, getIdentity: () => identity,
    refreshParticipation: async () => {
      refreshes++;
      const original = identity;
      const result = await client.get('/participations/current', { auth: true });
      if (identity === original) snapshot = { ...identity, status: snapshotReady ? 'ready' : 'error', participation: result.participation };
    },
    getParticipationSnapshot: () => snapshot,
    intentStorage: persistence.storage, createKey: () => uuid('3', ++serial),
  });
  store.setIdentity(identity);
  return { store, client, requests, participations, ...persistence,
    joins: () => requests.filter(r => r.path === '/participations'),
    refreshes: () => refreshes,
    setSnapshotReady(value) { snapshotReady = value; },
    switchTo(userId, applyEffect = true) {
      epoch++;
      identity = userId ? { userId, epoch } : null;
      snapshot = { userId: identity?.userId ?? null, epoch: identity?.epoch ?? null, status: 'ready', participation: null };
      if (applyEffect) store.setIdentity(identity);
    },
    resetGeneration() { store.setIdentity(identity); },
    holdResponse(path) {
      const gate = { entered: deferred(), release: deferred() };
      responses.set(path, gate);
      return gate;
    },
    holdUnauthorizedRefresh() {
      unauthorized = true;
      refreshGate = { entered: deferred(), release: deferred() };
      return refreshGate;
    },
  };
}

const changes = [
  ['A→B', h => h.switchTo(USER_B)],
  ['logout', h => h.switchTo(null)],
  ['nova época da mesma conta', h => h.switchTo(USER_A)],
  ['A→B antes do efeito do provider', h => h.switchTo(USER_B, false)],
  ['nova geração do store com mesma identidade', h => h.resetGeneration()],
  ['nova operação/evento', h => h.store.lookup('XYZ')],
];

for (const action of ['confirm', 'repeatPrevious']) {
  for (const [name, change] of changes) {
    test(`R03 envio: ${action} interrompe ${name} durante update de attempts`, async () => {
      const h = rig();
      if (action === 'repeatPrevious') await h.raw.create(initialIntent());
      await h.store.lookup('ABC');
      const gate = h.pause('update', args => typeof args[2] === 'function');
      const pending = action === 'confirm' ? h.store.confirm(EVENT_A) : h.store.repeatPrevious();
      const counted = await gate.entered.promise;
      assert.equal(counted.attempts, action === 'confirm' ? 1 : 2);
      await change(h);
      const newer = structuredClone(h.store.getSnapshot());
      gate.release.resolve();
      const result = await pending;
      assert.equal(result.kind, 'stale', 'nenhum resultado navegável obsoleto');
      assert.equal(h.joins().length, 0, 'POST não enviado com token da sessão nova');
      assert.equal(h.refreshes(), 0);
      assert.deepEqual(structuredClone(h.store.getSnapshot()), newer, 'estado novo não foi alterado');
      const kept = await h.raw.get(USER_A);
      assert.equal(kept.key, KEY); assert.equal(kept.eventId, EVENT_A);
      assert.equal(kept.attempts, counted.attempts); assert.equal(kept.confirmedParticipationId, null);
      assert.equal(await h.raw.get(USER_B), null);
    });
  }
}

test('R03 tentativa interrompida mantém consulta e repetição explícita na sessão posterior', async () => {
  const h = rig(); await h.store.lookup('ABC');
  const gate = h.pause('update', args => typeof args[2] === 'function');
  const old = h.store.confirm(EVENT_A); await gate.entered.promise;
  h.switchTo(USER_A); gate.release.resolve();
  assert.equal((await old).kind, 'stale');
  await h.store.lookup('XYZ');
  assert.equal((await h.store.reconcile()).kind, 'unconfirmed');
  assert.equal((await h.raw.get(USER_A)).attempts, 1);
  const repeated = await h.store.repeatPrevious();
  assert.equal(repeated.outcome, 'current');
  assert.equal(h.joins().length, 1);
  assert.deepEqual(h.joins()[0], { path: '/participations', body: { eventId: EVENT_A },
    key: KEY, actor: { userId: USER_A, epoch: 2 } });
  assert.equal(await h.raw.get(USER_A), null);
});

for (const action of ['reconcile', 'abandonPrevious']) {
  for (const [name, change] of changes) {
    test(`R03 recuperação: ${action} interrompe ${name} durante leitura da intenção`, async () => {
      const h = rig(); await h.raw.create(initialIntent()); await h.store.lookup('XYZ');
      const gate = h.pause('get');
      const pending = h.store[action](); await gate.entered.promise;
      await change(h);
      const newer = structuredClone(h.store.getSnapshot());
      gate.release.resolve();
      assert.equal((await pending).kind, 'stale');
      assert.equal(h.requests.filter(r => r.path.includes('admission-intents')).length, 0);
      assert.equal(h.refreshes(), 0);
      assert.deepEqual(structuredClone(h.store.getSnapshot()), newer);
      assert.deepEqual(structuredClone(await h.raw.get(USER_A)), initialIntent());
      assert.equal(await h.raw.get(USER_B), null);
    });
  }
}

for (const userId of [null, USER_B, USER_A]) {
  test(`R03 sucesso já enviado é preservado depois da troca para ${userId ?? 'logout'}`, async () => {
    const h = rig(); await h.store.lookup('ABC');
    const gate = h.holdResponse('/participations');
    const pending = h.store.confirm(EVENT_A);
    const request = await gate.entered.promise;
    assert.deepEqual(request, { path: '/participations', body: { eventId: EVENT_A }, key: KEY,
      actor: { userId: USER_A, epoch: 1 } });
    h.switchTo(userId);
    const newer = structuredClone(h.store.getSnapshot());
    gate.release.resolve();
    assert.equal((await pending).kind, 'stale');
    const saved = await h.raw.get(USER_A);
    assert.equal(saved.confirmedParticipationId, PARTICIPATION); assert.equal(saved.key, KEY);
    assert.equal(h.refreshes(), 0); assert.equal(h.joins().length, 1);
    assert.equal(await h.raw.get(USER_B), null);
    assert.deepEqual(structuredClone(h.store.getSnapshot()), newer);
  });
}

for (const path of ['/participations', '/participations/admission-intents/lookup', '/participations/admission-intents/abandon']) {
  for (const replaced of [false, true]) {
    test(`R03 prova tardia ${path}: ${replaced ? 'preserva intenção posterior' : 'preserva confirmação original'}`, async () => {
      const h = rig(); await h.store.lookup('ABC');
      let gate, pending;
      if (path === '/participations') {
        gate = h.holdResponse(path); pending = h.store.confirm(EVENT_A);
      } else {
        const first = h.holdResponse('/participations');
        const sent = h.store.confirm(EVENT_A); await first.entered.promise;
        h.switchTo(USER_A); first.release.resolve(); await sent;
        // Simula confirmação perdida no aparelho: o servidor já conhece o ingresso.
        await h.raw.update(USER_A, KEY, { confirmedParticipationId: null });
        await h.store.lookup('XYZ');
        gate = h.holdResponse(path);
        pending = path.endsWith('/lookup') ? h.store.reconcile() : h.store.abandonPrevious();
      }
      const request = await gate.entered.promise;
      assert.equal(request.actor.userId, USER_A); assert.equal(request.key, KEY);
      assert.equal(request.body.eventId, EVENT_A, 'evento da intenção, mesmo exibindo B');
      h.switchTo(null);
      if (replaced) {
        // Resolução autoritativa concorrente libera a chave antiga e cria a intenção seguinte.
        await h.raw.clear(USER_A, KEY);
        await h.raw.create(initialIntent(EVENT_B, NEXT_KEY, 0));
      }
      const newer = structuredClone(h.store.getSnapshot());
      gate.release.resolve();
      assert.equal((await pending).kind, 'stale');
      const saved = await h.raw.get(USER_A);
      assert.equal(saved.key, replaced ? NEXT_KEY : KEY);
      assert.equal(saved.eventId, replaced ? EVENT_B : EVENT_A);
      assert.equal(saved.confirmedParticipationId, replaced ? null : PARTICIPATION);
      assert.equal(h.refreshes(), 0);
      assert.deepEqual(structuredClone(h.store.getSnapshot()), newer);
    });
  }
}

test('R03 troca durante persistência da confirmação não dispara sincronização na conta nova', async () => {
  const h = rig(); await h.store.lookup('ABC');
  const gate = h.pause('update', args => typeof args[2] === 'object');
  const pending = h.store.confirm(EVENT_A); await gate.entered.promise;
  h.switchTo(USER_B); gate.release.resolve();
  assert.equal((await pending).kind, 'stale');
  assert.equal(h.refreshes(), 0); assert.equal(h.joins().length, 1);
  assert.equal((await h.raw.get(USER_A)).confirmedParticipationId, PARTICIPATION);
});

for (const [name, change] of changes) {
  test(`R03 sincronização: ${name} durante refresh impede GET de recuperação obsoleto`, async () => {
    const h = rig(); await h.raw.create({ ...initialIntent(), confirmedParticipationId: PARTICIPATION });
    await h.store.lookup('ABC');
    // Sem participação em /current: em contexto válido seria necessário GET /:id.
    const gate = h.holdResponse('/participations/current');
    const pending = h.store.reconcile(); await gate.entered.promise;
    await change(h);
    const newer = structuredClone(h.store.getSnapshot());
    gate.release.resolve();
    assert.equal((await pending).kind, 'stale');
    assert.equal(h.requests.filter(r => r.path === `/participations/${PARTICIPATION}`).length, 0);
    assert.equal((await h.raw.get(USER_A)).confirmedParticipationId, PARTICIPATION);
    assert.deepEqual(structuredClone(h.store.getSnapshot()), newer);
  });
}

test('R03 nova operação durante leitura final de recuperação impede resultado navegável antigo', async () => {
  const h = rig(); await h.raw.create(initialIntent()); await h.store.lookup('ABC');
  const response = h.holdResponse('/participations/admission-intents/lookup');
  const pending = h.store.reconcile(); await response.entered.promise;
  const read = h.pause('get'); response.release.resolve(); await read.entered.promise;
  await h.store.lookup('XYZ');
  const newer = structuredClone(h.store.getSnapshot());
  read.release.resolve();
  assert.equal((await pending).kind, 'stale');
  assert.deepEqual(structuredClone(h.store.getSnapshot()), newer);
});

for (const [name, change] of changes.slice(0, 3)) {
  test(`R03 retrySync: ${name} durante sincronização não recupera dados para a conta nova`, async () => {
    const h = rig(); await h.store.lookup('ABC');
    h.setSnapshotReady(false);
    assert.equal((await h.store.confirm(EVENT_A)).kind, 'confirmed_unsynced');
    h.setSnapshotReady(true);
    const gate = h.holdResponse('/participations/current');
    const pending = h.store.retrySync(); await gate.entered.promise;
    await change(h);
    const newer = structuredClone(h.store.getSnapshot());
    gate.release.resolve();
    assert.equal((await pending).kind, 'stale');
    assert.equal(h.joins().length, 1, 'sincronização nunca reenvia ingresso');
    assert.equal((await h.raw.get(USER_A)).confirmedParticipationId, PARTICIPATION);
    assert.deepEqual(structuredClone(h.store.getSnapshot()), newer);
  });
  test(`R03 revalidação: ${name} descarta elegibilidade recebida da sessão anterior`, async () => {
    const h = rig(); await h.store.lookup('ABC');
    const gate = h.holdResponse('/events/lookup');
    const pending = h.store.revalidate(); await gate.entered.promise;
    await change(h);
    const newer = structuredClone(h.store.getSnapshot());
    gate.release.resolve();
    assert.equal((await pending).kind, 'stale');
    assert.equal(h.joins().length, 0);
    assert.deepEqual(structuredClone(h.store.getSnapshot()), newer);
  });
}

for (const change of ['operation', 'session', 'none']) {
  test(`R03 HTTP real: refresh pendente e contexto ${change} controla replay autenticado`, async () => {
    const h = rig(); await h.store.lookup('ABC');
    const gate = h.holdUnauthorizedRefresh();
    const pending = h.store.confirm(EVENT_A); await gate.entered.promise;
    if (change === 'operation') await h.store.lookup('XYZ');
    if (change === 'session') h.switchTo(USER_B);
    gate.release.resolve();
    const result = await pending;
    assert.equal(result.kind, change === 'none' ? 'complete' : 'stale');
    assert.equal(h.joins().length, change === 'none' ? 2 : 1);
    for (const request of h.joins()) {
      assert.deepEqual(request.actor, { userId: USER_A, epoch: 1 });
      assert.equal(request.body.eventId, EVENT_A); assert.equal(request.key, KEY);
    }
    assert.equal(h.participations.length, change === 'none' ? 1 : 0);
    if (change !== 'none') assert.equal((await h.raw.get(USER_A)).attempts, 1);
    assert.equal(await h.raw.get(USER_B), null);
  });
}

test('R03 HTTP recusa contexto inválido antes de resolver token ou chamar transporte', async () => {
  let tokens = 0, requests = 0;
  const client = createHttpClient({ getAccessToken: () => { tokens++; return 'fixture'; },
    fetchImpl: () => { requests++; assert.fail('requisição obsoleta não pode ser enviada'); } });
  await assert.rejects(client.post('/participations', { eventId: EVENT_A },
    { auth: true, isRequestCurrent: () => false }), error => error.code === 'STALE_OPERATION');
  assert.equal(tokens, 0); assert.equal(requests, 0);
});
