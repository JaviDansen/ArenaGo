const test = require('node:test');
const assert = require('node:assert/strict');
const { services, U, deferred } = require('./helpers/participante02Harness.cjs');
const { createHarness, textOf } = require('./helpers/questionnaireHarness.cjs');
const USER = U(1), PID = U(2), EVAL = U(3), KEY = U(4);
const flush = () => new Promise(resolve => setImmediate(resolve));
const evaluation = { id: EVAL, participationId: PID, rating: 4, comment: '  Conteúdo original\ncom espaços  ',
  permissions: { canEditRating: true, canEditComment: true, canAddFirstComment: false } };
const item = { participationId: PID, event: { id: U(9), name: 'Evento' }, status: 'finished',
  joinedAt: '2026-12-05T15:00:00.000000Z', arenaEnteredAt: '2026-12-05T15:01:00.000000Z',
  finishedAt: '2026-12-05T16:00:00.000000Z', finishReason: 'voluntary', completedServicesCount: 1,
  evaluation: { eligible: true, submitted: true, pending: false } };
const auth = client => ({ isAuthenticated: true, user: { id: USER }, getSessionEpoch: () => 1, httpClient: client });
const input = (h, id, value) => h.act(() => h.nodes.find(node => node.type === 'TextInput' && node.props.testID === id).props.onChangeText(value));
function coordinator(client) {
  const service = services().load('services/participationActionService.js');
  const storage = service.createParticipationActionStorage({ platformOS: 'web' });
  let sequence = 4;
  const generatedKeys = [];
  const createKey = () => { const key = U(sequence++); generatedKeys.push(key); return key; };
  return { service, storage, generatedKeys, action: service.createParticipationActionCoordinator({ client, storage, createKey }) };
}

test('R1 comentários obedecem DTO: NUL/surrogate isolado recusados, Unicode e espaços significativos preservados', async () => {
  let writes = 0;
  const { service, storage, action } = coordinator({ patch: async () => { writes++; } });
  for (const comment of ['bad\0text', '\ud800', '\udfff', 'a'.repeat(2001)]) {
    assert.equal(service.validEvaluationComment(comment), false);
    await assert.rejects(action.edit(USER, PID, EVAL, { comment }));
  }
  assert.equal(writes, 0); assert.equal(await storage.get(USER, 'evaluation-edit'), null);
  assert.equal(service.validEvaluationComment('😀'.repeat(2000)), true);
  assert.equal(service.validEvaluationComment('  texto\n  '), true);
  const noteOnly = service.changedEvaluationPayload(evaluation, 5, evaluation.comment);
  assert.equal(JSON.stringify(noteOnly), '{"rating":5}');
  assert.equal(Object.keys(service.changedEvaluationPayload(evaluation, 4, evaluation.comment)).length, 0);
  assert.equal(Object.keys(service.changedEvaluationPayload({ ...evaluation, comment: null }, 4, '  ')).length, 0);
  const changed = service.changedEvaluationPayload(evaluation, 4, '  novo\nconteúdo  ');
  assert.equal(changed.comment, '  novo\nconteúdo  '); assert.equal(Object.hasOwn(changed, 'rating'), false);
});

for (const kind of ['evaluation-edit', 'evaluation']) {
  test(`R1 rejeição VALIDATION_ERROR anterior à escrita libera intenção ${kind}`, async () => {
    const h = coordinator({ patch: async () => { throw { status: 400, code: 'VALIDATION_ERROR' }; },
      post: async () => { throw { status: 400, code: 'VALIDATION_ERROR' }; },
      get: async () => ({ participationId: PID, eligible: true, submitted: false, pending: true }) });
    await h.storage.set({ userId: USER, participationId: PID, key: KEY, kind,
      ...(kind === 'evaluation-edit' ? { evaluationId: EVAL } : {}), payload: { rating: 4, comment: 'legado\0inválido' } });
    await assert.rejects(kind === 'evaluation-edit' ? h.action.edit(USER, PID, EVAL) : h.action.submit(USER, PID));
    assert.equal(await h.storage.get(USER, kind), null);
  });
}
for (const rejection of [{ status: 400 }, { status: 502, code: 'VALIDATION_ERROR' },
  { status: 504 }, { status: 400, code: 'VALIDATION_ERROR', outcomeUnknown: true }]) {
  test(`R1 erro sem prova de rejeição anterior preserva intenção: ${JSON.stringify(rejection)}`, async () => {
    const h = coordinator({ patch: async () => { throw rejection; } });
    await assert.rejects(h.action.edit(USER, PID, EVAL, { rating: 5 }));
    assert.equal((await h.storage.get(USER, 'evaluation-edit')).key, KEY);
  });
}
for (const status of [502, 504]) {
  for (const kind of ['cancel', 'finish']) {
    test(`R1 ${kind} ${status} consulta estado sem novo POST e conserva chave até ação explícita`, async () => {
      let posts = 0, reads = 0; const keys = [];
      const terminal = { id: PID, eventId: U(9), status: kind === 'cancel' ? 'canceled' : 'finished',
        finishReason: kind === 'cancel' ? 'external_wait_withdrawal' : 'voluntary',
        completedServicesCount: 1, evaluationEligibility: { eligible: true, hasSubmitted: false } };
      const h = coordinator({ post: async (path, _body, options) => {
        posts++; keys.push(options.headers['Idempotency-Key']); if (posts === 1) throw { status };
        return { participation: { ...terminal, id: path.split('/')[2] } };
      }, get: async () => { reads++; return { participation: { id: PID, status: kind === 'cancel' ? 'waiting' : 'active' } }; } });
      await assert.rejects(h.action[kind](USER, PID));
      await flush(); assert.equal(posts, 1); assert.equal(reads, 1);
      assert.equal((await h.storage.get(USER, kind)).key, KEY);
      await h.action[kind](USER, PID); assert.deepEqual(keys, [KEY, KEY]);
      assert.notEqual(h.generatedKeys[0], h.generatedKeys[1], 'O gerador distingue candidatos; só a reserva preserva a chave original.');
      assert.equal(await h.storage.get(USER, kind), null);
      await h.action[kind](USER, U(20));
      assert.equal(posts, 3); assert.equal(keys[0], keys[1]);
      assert.notEqual(keys[2], keys[0], 'Uma nova intenção deve usar outra chave.');
      assert.equal(keys[2], h.generatedKeys[2]);
    });
    test(`R1 ${kind} ${status} aceita somente estado terminal oficial confirmado`, async () => {
      const value = { id: PID, status: 'finished', finishReason: 'admin_immediate' }; let posts = 0;
      const h = coordinator({ post: async () => { posts++; throw { status }; }, get: async () => ({ participation: value }) });
      const result = await h.action[kind](USER, PID);
      assert.equal(result.finishReason, 'admin_immediate'); assert.equal(posts, 1);
      assert.equal(await h.storage.get(USER, kind), null);
    });
  }
}

test('R1 detalhes reabertos oferecem replay com permissões expiradas e conservam chave/payload', async () => {
  const service = services().load('services/participationActionService.js');
  let sequence = 4;
  const createKey = () => U(sequence++);
  const actionService = { ...service, createParticipationActionCoordinator: options => service.createParticipationActionCoordinator({ ...options, createKey }) };
  let fail = true; const patches = [];
  const expired = { ...evaluation, permissions: { canEditRating: false, canEditComment: false, canAddFirstComment: false } };
  const client = {
    get: async path => path.startsWith('/participations/history') ? { items: [item], nextCursor: null }
      : path.endsWith('/completed-experiences') ? { participationId: PID, items: [] } : { evaluation: expired },
    patch: async (path, payload, options) => {
      patches.push({ path, payload: JSON.stringify(payload), key: options.headers['Idempotency-Key'] });
      if (fail) throw { status: 504 };
      return { evaluation: { ...expired, rating: 5 } };
    },
  };
  const original = actionService.createParticipationActionCoordinator({ client });
  await assert.rejects(original.edit(USER, PID, EVAL, { rating: 5 }));
  for (let reopen = 0; reopen < 2; reopen++) {
    const details = createHarness('screens/participation/ParticipationRealDetailsScreen.js', {
      authContext: auth(client), participationActions: actionService, props: { route: { params: { participationId: PID, historyItem: item } } },
    });
    try {
      await details.actAsync(flush);
      assert.ok(details.nodes.some(node => node.type === 'Text' && textOf(node).includes('Edição indisponível')));
      details.act(() => details.press('Conferir tentativa anterior'));
      assert.ok(details.navigationCalls.some(call => call.type === 'navigate' && call.name === 'RealEvaluationEdit'));
    } finally { details.unmount(); }
  }
  fail = false;
  const editor = createHarness('screens/participation/RealEvaluationEditScreen.js', {
    authContext: auth(client), participationActions: actionService, props: { route: { params: { participationId: PID } } },
  });
  try {
    await editor.actAsync(flush); await editor.actAsync(() => editor.press('Conferir tentativa anterior'));
    assert.equal(patches.length, 2); assert.deepEqual(patches[0], patches[1]);
    assert.equal(await service.defaultParticipationActionStorage.get(USER, 'evaluation-edit'), null);
    assert.ok(editor.navigationCalls.some(call => call.type === 'back'));
  } finally { editor.unmount(); }
});

for (const identity of [{ id: USER, emailVerified: false }, { id: U(8), emailVerified: true }, null]) {
  test(`R1 código válido não declara sucesso do Perfil sem a mesma identidade confirmada: ${JSON.stringify(identity)}`, async () => {
    const h = createHarness('screens/auth/EmailVerificationScreen.js', { authContext: {
      ...auth({ post: async () => ({ verified: true }) }), refreshUser: async () => identity,
    } });
    try {
      input(h, 'email-verification-token', 'A'.repeat(43)); await h.actAsync(() => h.press('Confirmar e-mail'));
      assert.ok(!h.nodes.some(node => node.type === 'Text' && textOf(node).includes('O e-mail do Perfil atual está confirmado.')));
      assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node).includes('não foi comprovada')));
    } finally { h.unmount(); }
  });
}
test('R1 sucesso de confirmação aguarda releitura autenticada da mesma conta', async () => {
  const read = deferred();
  const h = createHarness('screens/auth/EmailVerificationScreen.js', { authContext: {
    ...auth({ post: async () => ({ verified: true }) }), refreshUser: () => read.promise,
  } });
  try {
    input(h, 'email-verification-token', 'A'.repeat(43));
    h.act(() => { void h.press('Confirmar e-mail'); }); await h.actAsync(flush);
    assert.ok(!h.nodes.some(node => node.type === 'Text' && textOf(node).includes('O e-mail do Perfil atual está confirmado.')));
    await h.actAsync(() => { read.resolve({ id: USER, emailVerified: true }); return flush(); });
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node).includes('O e-mail do Perfil atual está confirmado.')));
  } finally { h.unmount(); }
});
test('R1 editar apenas nota preserva comentário byte a byte e não envia campo comment', async () => {
  const patches = [];
  const h = createHarness('screens/participation/RealEvaluationEditScreen.js', { authContext: auth({
    get: async () => ({ evaluation }), patch: async (_path, payload) => { patches.push(payload); return { evaluation: { ...evaluation, ...payload } }; },
  }), props: { route: { params: { participationId: PID } } } });
  try {
    await h.actAsync(flush); h.act(() => h.press('5 estrelas'));
    await h.actAsync(() => h.press('Salvar alterações'));
    assert.equal(JSON.stringify(patches[0]), '{"rating":5}');
    assert.equal(Object.hasOwn(patches[0], 'comment'), false);
  } finally { h.unmount(); }
});

test('R1 alterar apenas comentário preserva seu conteúdo e não envia nota nem timestamps', async () => {
  const patches = [], value = '  Novo comentário\ncom final  ';
  const h = createHarness('screens/participation/RealEvaluationEditScreen.js', { authContext: auth({
    get: async () => ({ evaluation }), patch: async (_path, payload) => { patches.push(payload); return { evaluation: { ...evaluation, ...payload } }; },
  }), props: { route: { params: { participationId: PID } } } });
  try {
    await h.actAsync(flush); input(h, 'evaluation-edit-comment', value);
    await h.actAsync(() => h.press('Salvar alterações'));
    assert.equal(patches[0].comment, value); assert.deepEqual(Object.keys(patches[0]), ['comment']);
  } finally { h.unmount(); }
});
test('R1 ausência de alterações não reserva intenção nem faz PATCH', async () => {
  let patches = 0;
  const service = services().load('services/participationActionService.js');
  const h = createHarness('screens/participation/RealEvaluationEditScreen.js', { authContext: auth({
    get: async () => ({ evaluation }), patch: async () => { patches++; },
  }), participationActions: service, props: { route: { params: { participationId: PID } } } });
  try {
    await h.actAsync(flush); await h.actAsync(() => h.press('Salvar alterações'));
    assert.equal(patches, 0); assert.equal(await service.defaultParticipationActionStorage.get(USER, 'evaluation-edit'), null);
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node) === 'Nenhuma alteração para salvar.'));
  } finally { h.unmount(); }
});

for (const resumeBeforeResponse of [false, true]) {
  test(`R1 confirmação web explícita e cancelamento perde foco sem spinner preso: retorna antes=${resumeBeforeResponse}`, async () => {
    const { createExternalRig } = require('./helpers/externalQueueR01Harness.cjs');
    const { Renderer } = require('./helpers/visualR01Harness.cjs');
    const pending = deferred(); let posts = 0;
    const rig = await createExternalRig({ cancellationService: {
      createParticipationActionCoordinator: () => ({ cancel: () => { posts++; return pending.promise; } }),
    } });
    try {
      const button = label => rig.tree.root.findAllByType('Pressable').find(node => node.props.children === label);
      await Renderer.act(async () => button('Sair da espera de entrada').props.onPress()); assert.equal(posts, 0);
      await Renderer.act(async () => button('Continuar aguardando').props.onPress()); assert.equal(posts, 0);
      await Renderer.act(async () => button('Sair da espera de entrada').props.onPress());
      await Renderer.act(async () => button('Confirmar saída da espera').props.onPress()); assert.equal(posts, 1);
      await rig.change({ focus: false });
      if (resumeBeforeResponse) {
        await rig.change({ focus: true });
        assert.equal(button('Conferindo saída...').props.disabled, true);
      }
      await Renderer.act(async () => { pending.resolve({ status: 'canceled' }); await flush(); });
      if (!resumeBeforeResponse) await rig.change({ focus: true });
      assert.equal(button('Sair da espera de entrada').props.disabled, false);
      assert.equal(posts, 1); assert.equal(rig.refreshes, 0);
      assert.equal(rig.navigation.length, 0);
    } finally { await rig.dispose(); }
  });
}
test('R1 confirmação externa fechada no blur não pode ser usada após recuperar foco', async () => {
  const { createExternalRig } = require('./helpers/externalQueueR01Harness.cjs');
  const { Renderer } = require('./helpers/visualR01Harness.cjs');
  let posts = 0;
  const rig = await createExternalRig({ cancellationService: {
    createParticipationActionCoordinator: () => ({ cancel: async () => { posts++; } }),
  } });
  try {
    const button = label => rig.tree.root.findAllByType('Pressable').find(node => node.props.children === label);
    await Renderer.act(async () => button('Sair da espera de entrada').props.onPress());
    const obsolete = button('Confirmar saída da espera').props.onPress;
    await rig.change({ focus: false }); await rig.change({ focus: true });
    await Renderer.act(async () => obsolete()); assert.equal(posts, 0);
  } finally { await rig.dispose(); }
});
test('R1 cancelamento antigo não interfere em outra sessão nem mantém seu indicador ocupado', async () => {
  const { createExternalRig } = require('./helpers/externalQueueR01Harness.cjs');
  const { Renderer } = require('./helpers/visualR01Harness.cjs');
  const old = deferred(); let posts = 0;
  const rig = await createExternalRig({ cancellationService: {
    createParticipationActionCoordinator: () => ({ cancel: () => { posts++; return old.promise; } }),
  } });
  try {
    const button = label => rig.tree.root.findAllByType('Pressable').find(node => node.props.children === label);
    await Renderer.act(async () => button('Sair da espera de entrada').props.onPress());
    await Renderer.act(async () => button('Confirmar saída da espera').props.onPress());
    await rig.change({ session: 2, account: 'B' });
    await Renderer.act(async () => { old.resolve({ status: 'canceled' }); await flush(); });
    assert.equal(button('Sair da espera de entrada').props.disabled, false);
    assert.equal(rig.refreshes, 0); assert.equal(posts, 1);
  } finally { await rig.dispose(); }
});
