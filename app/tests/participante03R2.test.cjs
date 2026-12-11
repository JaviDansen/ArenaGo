const test = require('node:test');
const assert = require('node:assert/strict');
const { services, U } = require('./helpers/participante02Harness.cjs');
const { createHarness, textOf } = require('./helpers/questionnaireHarness.cjs');
const USER = U(1), PID = U(2), EVAL = U(3);
const CODE_B = 'B'.repeat(42) + 'A'; // Token opaco base64url canônico, sem identidade pública.
const flush = () => new Promise(resolve => setImmediate(resolve));
const auth = client => ({ isAuthenticated: true, user: { id: USER }, getSessionEpoch: () => 1, httpClient: client });
const snapshot = async (storage, kind) => JSON.stringify(await storage.get(USER, kind));
function setup(client) {
  const service = services().load('services/participationActionService.js');
  const storage = service.createParticipationActionStorage({ platformOS: 'web' });
  let sequence = 10;
  return { service, storage, action: service.createParticipationActionCoordinator({ client, storage, createKey: () => U(sequence++) }) };
}

for (const source of ['eligibility', 'evaluation']) {
  for (const error of [{ status: 400, code: 'VALIDATION_ERROR' }, { status: 504 }, { status: 401 }, { isNetworkError: true }]) {
    test(`R2 GET ${source} falho nunca remove POST anterior incerto: ${JSON.stringify(error)}`, async () => {
      let failedRead = false, posts = 0;
      const h = setup({
        get: async path => {
          if (path.endsWith('/evaluation-eligibility')) {
            if (failedRead && source === 'eligibility') throw error;
            return { participationId: PID, eligible: true, pending: !failedRead, submitted: failedRead };
          }
          if (failedRead) throw error;
          return { evaluation: null };
        },
        post: async () => { posts++; throw { status: 504 }; },
      });
      await assert.rejects(h.action.submit(USER, PID, { rating: 4, comment: 'Original' }));
      const before = await snapshot(h.storage, 'evaluation');
      assert.notEqual(before, 'null'); failedRead = true;
      await assert.rejects(h.action.submit(USER, PID));
      assert.equal(await snapshot(h.storage, 'evaluation'), before); assert.equal(posts, 1);
    });
  }
}
test('R2 GET inelegível preserva intenção incerta; leitura falha ou inelegível nova não reserva chave', async () => {
  let eligible = true, fail = false, posts = 0;
  const h = setup({
    get: async path => {
      if (fail) throw { status: 400, code: 'VALIDATION_ERROR' };
      return path.endsWith('/evaluation-eligibility')
        ? { participationId: PID, eligible, submitted: false, pending: eligible } : { evaluation: null };
    }, post: async () => { posts++; throw { status: 504 }; },
  });
  await assert.rejects(h.action.submit(USER, PID, { rating: 4, comment: null }));
  const before = await snapshot(h.storage, 'evaluation'); eligible = false;
  await assert.rejects(h.action.submit(USER, PID)); assert.equal(await snapshot(h.storage, 'evaluation'), before);
  assert.equal(posts, 1);
  for (const state of ['invalid-read', 'ineligible']) {
    const fresh = setup({ get: async () => {
      if (state === 'invalid-read') throw { status: 400, code: 'VALIDATION_ERROR' };
      return { participationId: PID, eligible: false, submitted: false, pending: false };
    }, post: async () => { assert.fail('Leitura não permite POST'); } });
    await assert.rejects(fresh.action.submit(USER, PID, { rating: 4, comment: null }));
    assert.equal(await fresh.storage.get(USER, 'evaluation'), null);
  }
});
test('R2 somente rejeição da escrita correspondente libera a intenção; nova intenção tem outra chave', async () => {
  const keys = []; let failRead = false;
  const h = setup({
    get: async path => {
      if (failRead) throw { status: 400, code: 'VALIDATION_ERROR' };
      return path.endsWith('/evaluation-eligibility')
        ? { participationId: PID, eligible: true, pending: true, submitted: false } : { evaluation: null };
    },
    post: async (_path, payload, options) => {
      keys.push(options.headers['Idempotency-Key']);
      if (keys.length === 1) throw { status: 504 };
      if (keys.length === 2) throw { status: 400, code: 'VALIDATION_ERROR' };
      return { evaluation: { id: EVAL, participationId: PID, ...payload } };
    },
  });
  await assert.rejects(h.action.submit(USER, PID, { rating: 4, comment: null }));
  failRead = true; await assert.rejects(h.action.submit(USER, PID)); assert.equal(keys.length, 1);
  assert.equal((await h.storage.get(USER, 'evaluation')).key, keys[0]);
  failRead = false; await assert.rejects(h.action.submit(USER, PID));
  assert.equal(await h.storage.get(USER, 'evaluation'), null); assert.equal(keys[0], keys[1]);
  await h.action.submit(USER, PID, { rating: 5, comment: null });
  assert.notEqual(keys[2], keys[0]); assert.equal(await h.storage.get(USER, 'evaluation'), null);
});
test('R2 GET de editor com VALIDATION_ERROR não apaga edição anterior incerta', async () => {
  let patches = 0;
  const service = services().load('services/participationActionService.js');
  const client = { patch: async () => { patches++; throw { status: 504 }; },
    get: async () => { throw { status: 400, code: 'VALIDATION_ERROR' }; } };
  const action = service.createParticipationActionCoordinator({ client, createKey: () => U(10) });
  await assert.rejects(action.edit(USER, PID, EVAL, { rating: 5 }));
  const before = await snapshot(service.defaultParticipationActionStorage, 'evaluation-edit');
  const h = createHarness('screens/participation/RealEvaluationEditScreen.js', { authContext: auth(client),
    participationActions: service, props: { route: { params: { participationId: PID } } } });
  try {
    await h.actAsync(flush);
    assert.equal(await snapshot(service.defaultParticipationActionStorage, 'evaluation-edit'), before);
    assert.equal(patches, 1);
  } finally { h.unmount(); }
});

for (const alreadyVerified of [true, false]) {
  test(`R2 código de B processado com A autenticada não recebe atribuição causal: A verificada=${alreadyVerified}`, async () => {
    const requests = [];
    const h = createHarness('screens/auth/EmailVerificationScreen.js', { authContext: {
      ...auth({ post: async (...args) => { requests.push(args); return { verified: true }; } }),
      user: { id: USER, emailVerified: alreadyVerified, email: 'a@example.test' },
      refreshUser: async () => ({ id: USER, emailVerified: true }),
    } });
    try {
      h.act(() => h.nodes.find(node => node.type === 'TextInput' && node.props.testID === 'email-verification-token').props.onChangeText(CODE_B));
      await h.actAsync(() => h.press('Confirmar e-mail'));
      const text = h.nodes.filter(node => node.type === 'Text').map(textOf).join('\n');
      assert.ok(text.includes('Código processado. O e-mail do Perfil atual está confirmado.'));
      assert.ok(text.includes('Esse estado não identifica a conta vinculada ao código.'));
      assert.ok(!text.includes('E-mail confirmado com sucesso.')); assert.ok(!text.includes('b@example.test'));
      assert.equal(requests[0][0], '/auth/verify-email/confirm'); assert.equal(requests[0][2].auth, false);
      assert.equal(Object.keys(requests[0][1]).join(','), 'token');
    } finally { h.unmount(); }
  });
}
test('R2 processamento público do código não revela titular nem afirma estado do Perfil', async () => {
  let reads = 0;
  const h = createHarness('screens/auth/EmailVerificationScreen.js', { authContext: {
    isAuthenticated: false, user: null, httpClient: { post: async () => ({ verified: true }) },
    refreshUser: async () => { reads++; },
  } });
  try {
    h.act(() => h.nodes.find(node => node.type === 'TextInput' && node.props.testID === 'email-verification-token').props.onChangeText(CODE_B));
    await h.actAsync(() => h.press('Confirmar e-mail'));
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node) === 'Código processado. Entre na conta desejada e confira o estado do e-mail no Perfil.'));
    assert.equal(reads, 0);
  } finally { h.unmount(); }
});
test('R2 falha da releitura mantém mensagem de código processado sem afirmar confirmação do Perfil', async () => {
  const h = createHarness('screens/auth/EmailVerificationScreen.js', { authContext: {
    ...auth({ post: async () => ({ verified: true }) }), refreshUser: async () => { throw { isNetworkError: true }; },
  } });
  try {
    h.act(() => h.nodes.find(node => node.type === 'TextInput' && node.props.testID === 'email-verification-token').props.onChangeText(CODE_B));
    await h.actAsync(() => h.press('Confirmar e-mail'));
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node).includes('O código foi processado, mas não foi possível atualizar')));
    assert.ok(!h.nodes.some(node => node.type === 'Text' && textOf(node).includes('O e-mail do Perfil atual está confirmado.')));
  } finally { h.unmount(); }
});
