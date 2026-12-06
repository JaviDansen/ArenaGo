const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness, textOf } = require('./helpers/questionnaireHarness.cjs');
const { U, deferred } = require('./helpers/participante02Harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));
const token = 'A'.repeat(43), USER = U(1), PID = U(2), EVAL = U(3);
const auth = client => ({ isAuthenticated: true, user: { id: USER }, getSessionEpoch: () => 1, httpClient: client });
function input(h, id, value) {
  h.act(() => h.nodes.find(node => node.type === 'TextInput' && node.props.testID === id).props.onChangeText(value));
}
test('P03 recuperação solicita o e-mail normalizado e apresenta resposta sem enumerar conta', async () => {
  const calls = [], h = createHarness('screens/auth/ForgotPasswordScreen.js', { authContext: auth({
    post: async (...args) => { calls.push(args); return { message: 'generic' }; },
  }) });
  try {
    input(h, 'forgot-password-email-input', ' Pessoa@Example.test ');
    await h.actAsync(() => h.press('Enviar instruções'));
    assert.equal(calls[0][0], '/auth/forgot-password');
    assert.equal(calls[0][1].email, 'pessoa@example.test'); assert.equal(calls[0][2].auth, false);
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node).includes('Se a conta puder')));
  } finally { h.unmount(); }
});
test('P03 redefinição exige confirmação da senha e limpa o código após sucesso', async () => {
  const calls = [], h = createHarness('screens/auth/ForgotPasswordScreen.js', { authContext: auth({
    post: async (...args) => { calls.push(args); return { reset: true }; },
  }) });
  try {
    h.act(() => h.press('Já tenho um código'));
    input(h, 'reset-password-token', token); input(h, 'reset-password-new', 'Senha-segura-2026!');
    input(h, 'reset-password-confirm', 'diferente');
    await h.actAsync(() => h.press('Redefinir senha')); assert.equal(calls.length, 0);
    input(h, 'reset-password-confirm', 'Senha-segura-2026!');
    await h.actAsync(() => h.press('Redefinir senha'));
    assert.equal(calls[0][0], '/auth/reset-password'); assert.equal(calls[0][1].token, token);
    assert.ok(!h.nodes.some(node => node.type === 'TextInput' && node.props.testID === 'reset-password-token'));
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node).includes('Todas as sessões')));
  } finally { h.unmount(); }
});
test('P03 recuperação de resultado incerto orienta conferir e não afirma sucesso', async () => {
  const h = createHarness('screens/auth/ForgotPasswordScreen.js', { authContext: auth({
    post: async () => { throw { outcomeUnknown: true }; },
  }) });
  try {
    input(h, 'forgot-password-email-input', 'person@example.test');
    await h.actAsync(() => h.press('Enviar instruções'));
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node).includes('Não foi possível confirmar')));
  } finally { h.unmount(); }
});
test('P03 confirmação aceita link existente, renova identidade e reutiliza solicitação autenticada', async () => {
  const calls = []; let refreshed = 0;
  const h = createHarness('screens/auth/EmailVerificationScreen.js', { authContext: { ...auth({
    post: async (...args) => { calls.push(args); return args[0].endsWith('/confirm') ? { verified: true } : { message: 'generic' }; },
  }), refreshUser: async () => { refreshed++; return { id: USER, emailVerified: true }; } } });
  try {
    input(h, 'email-verification-token', `https://example.test/verify?token=${token}`);
    await h.actAsync(() => h.press('Confirmar e-mail'));
    assert.equal(calls[0][1].token, token); assert.equal(calls[0][2].auth, false); assert.equal(refreshed, 1);
    await h.actAsync(() => h.press('Solicitar novo envio'));
    assert.equal(calls[1][0], '/auth/verify-email/request'); assert.equal(calls[1][2].auth, true);
  } finally { h.unmount(); }
});
test('P03 confirmação expirada ou reutilizada apresenta erro sem declarar endereço confirmado', async () => {
  const h = createHarness('screens/auth/EmailVerificationScreen.js', { authContext: auth({ post: async () => ({ verified: false }) }) });
  try {
    input(h, 'email-verification-token', token); await h.actAsync(() => h.press('Confirmar e-mail'));
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node).includes('Código inválido')));
    assert.ok(!h.nodes.some(node => node.type === 'Text' && textOf(node).includes('O e-mail do Perfil atual está confirmado.')));
  } finally { h.unmount(); }
});
test('P03 resposta de confirmação antiga não atualiza outra sessão', async () => {
  const pending = deferred(); let refreshes = 0;
  const h = createHarness('screens/auth/EmailVerificationScreen.js', { authContext: {
    ...auth({ post: () => pending.promise }), refreshUser: async () => { refreshes++; },
  } });
  try {
    input(h, 'email-verification-token', token); h.act(() => { void h.press('Confirmar e-mail'); });
    h.setAuthContext({ ...auth({}), user: { id: U(8) }, getSessionEpoch: () => 2 });
    await h.actAsync(() => { pending.resolve({ verified: true }); return flush(); });
    assert.equal(refreshes, 0);
    assert.ok(!h.nodes.some(node => node.type === 'Text' && textOf(node).includes('O e-mail do Perfil atual está confirmado.')));
  } finally { h.unmount(); }
});
for (const full of [true, false]) {
  test(`P03 editor usa permissões do servidor e omite nota no primeiro comentário tardio: full=${full}`, async () => {
    const calls = [];
    const evaluation = { id: EVAL, participationId: PID, rating: 4, comment: null,
      permissions: { canEditRating: full, canEditComment: true, canAddFirstComment: !full } };
    const h = createHarness('screens/participation/RealEvaluationEditScreen.js', {
      props: { route: { params: { participationId: PID } } }, authContext: auth({
        get: async () => ({ evaluation }), patch: async (path, payload, options) => {
          calls.push({ path, payload, options }); return { evaluation: { ...evaluation, ...payload } };
        },
      }),
    });
    try {
      await h.actAsync(flush); input(h, 'evaluation-edit-comment', 'Muito bom');
      await h.actAsync(() => h.press(full ? 'Salvar avaliação' : 'Adicionar primeiro comentário'));
      assert.equal(calls[0].path, `/evaluations/${EVAL}`);
      assert.equal(Object.hasOwn(calls[0].payload, 'rating'), false);
      assert.equal(calls[0].payload.comment, 'Muito bom');
      assert.ok(h.navigationCalls.some(call => call.type === 'back'));
    } finally { h.unmount(); }
  });
}

test('P03 editor expirado mantém dados em leitura sem permitir PATCH', async () => {
  let patches = 0;
  const h = createHarness('screens/participation/RealEvaluationEditScreen.js', {
    props: { route: { params: { participationId: PID } } }, authContext: auth({
      get: async () => ({ evaluation: { id: EVAL, participationId: PID, rating: 4, comment: 'Histórico',
        permissions: { canEditRating: false, canEditComment: false, canAddFirstComment: false } } }),
      patch: async () => { patches++; },
    }),
  });
  try {
    await h.actAsync(flush);
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node).includes('prazo para alterar')));
    const field = h.nodes.find(node => node.type === 'TextInput' && node.props.testID === 'evaluation-edit-comment');
    assert.equal(field.props.editable, false); assert.equal(patches, 0);
  } finally { h.unmount(); }
});

test('P03 detalhes relêem histórico e experiências reais ao voltar ao primeiro plano', async () => {
  let name = 'Evento original';
  const item = { participationId: PID, event: { id: U(9), name }, status: 'finished',
    joinedAt: '2026-12-05T15:00:00.000000Z', arenaEnteredAt: '2026-12-05T15:01:00.000000Z',
    finishedAt: '2026-12-05T16:00:00.000000Z', finishReason: 'voluntary', completedServicesCount: 1,
    evaluation: { eligible: true, submitted: false, pending: true } };
  const h = createHarness('screens/participation/ParticipationRealDetailsScreen.js', {
    props: { route: { params: { participationId: PID, historyItem: item } } }, authContext: auth({
      get: async path => path.startsWith('/participations/history') ? { items: [{ ...item, event: { ...item.event, name } }], nextCursor: null }
        : { participationId: PID, items: [{ id: U(4), experienceId: U(5), stationId: U(6), experienceName: 'Simulador',
          stationLabel: 'Estação A', calledAt: '2026-12-05T15:10:00.000000Z', completedAt: '2026-12-05T15:20:00.000000Z' }] },
    }),
  });
  try {
    await h.actAsync(flush);
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node).includes('Simulador')));
    name = 'Evento atualizado'; h.setAppState('background'); h.setAppState('active'); await h.actAsync(flush);
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node) === name));
  } finally { h.unmount(); }
});

test('P03 Perfil relê estatísticas oficiais na retomada sem calcular valores locais', async () => {
  let count = 1;
  const h = createHarness('screens/profile/ProfileScreen.js', { authContext: auth({
    get: async path => path === '/profile/statistics' ? { participationCount: count, totalMinutes: 7 }
      : path === '/profile' ? { id: USER, name: 'Pessoa', email: 'person@example.test', emailVerified: true }
        : { hasCompleted: false },
  }) });
  try {
    await h.actAsync(flush); count = 3;
    h.setAppState('background'); h.setAppState('active'); await h.actAsync(flush);
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node) === '3'));
  } finally { h.unmount(); }
});

test('P03 saída da espera exige confirmação em Card e descarta confirmação de outra sessão', async () => {
  const { createExternalRig } = require('./helpers/externalQueueR01Harness.cjs');
  const { Renderer } = require('./helpers/visualR01Harness.cjs');
  let attempts = 0;
  const rig = await createExternalRig({
    cancellationService: { createParticipationActionCoordinator: () => ({ cancel: async () => { attempts++; } }) },
  });
  try {
    const press = () => rig.tree.root.findAllByType('Pressable').find(node => node.props.children === 'Sair da espera de entrada').props.onPress();
    await Renderer.act(async () => press()); assert.equal(attempts, 0);
    const confirm = () => rig.tree.root.findAllByType('Pressable').find(node => node.props.children === 'Confirmar saída da espera').props.onPress;
    await Renderer.act(async () => confirm()());
    assert.equal(attempts, 1); assert.equal(rig.refreshes, 1);
    await Renderer.act(async () => press());
    const oldConfirm = confirm();
    await rig.change({ session: 2 });
    await Renderer.act(async () => oldConfirm());
    assert.equal(attempts, 1);
  } finally { await rig.dispose(); }
});
