const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness, textOf } = require('./helpers/questionnaireHarness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));
const user = { id: 'A', name: 'Participante', email: 'endereco.muito.extenso.para.conferencia@example.test' };
const auth = (account, epoch = 1, getProfile = () => account) => ({
  isAuthenticated: true, user: account, getSessionEpoch: () => epoch,
  httpClient: { get: async url => url === '/profile' ? getProfile() : url === '/profile/statistics'
    ? { participationCount: 0, totalMinutes: 0 } : { hasCompleted: false } },
});

test('email verification opens the real flow without sending email from the profile', async () => {
  for (const verified of [true, false, undefined]) {
    const alerts = [];
    const h = createHarness('screens/profile/ProfileScreen.js', {
      authContext: auth({ ...user, emailVerified: verified }), onAlert: (...args) => alerts.push(args),
    });
    try {
      await h.actAsync(flush);
      assert.ok(h.nodes.some(n => n.type === 'Text' && textOf(n) === user.email));
      const action = h.nodes.find(n => n.type === 'Pressable' && n.props.accessibilityLabel === 'Confirmar e-mail');
      if (verified === true) {
        assert.equal(action, undefined);
        assert.ok(h.nodes.some(n => n.type === 'Text' && textOf(n) === 'E-mail confirmado'));
      } else {
        assert.ok(Object.assign({}, ...action.props.style).minHeight >= 48);
        h.act(() => h.press('Confirmar e-mail'));
        assert.equal(alerts.length, 0);
        assert.ok(h.navigationCalls.some(call => call.type === 'navigate' && call.name === 'EmailVerification'));
      }
    } finally { h.unmount(); }
  }
});

test('late profile verification cannot cross account or session boundaries', async () => {
  let resolveOld;
  const h = createHarness('screens/profile/ProfileScreen.js', {
    authContext: auth(user, 1, () => new Promise(resolve => { resolveOld = resolve; })),
  });
  try {
    await h.actAsync(flush);
    h.setAuthContext(auth({ ...user, id: 'B', emailVerified: false }, 2));
    await h.actAsync(flush);
    await h.actAsync(() => { resolveOld({ ...user, emailVerified: true }); return flush(); });
    assert.ok(!h.nodes.some(n => n.type === 'Text' && textOf(n) === 'E-mail confirmado'));
    h.setAuthContext(auth({ ...user, id: 'B', emailVerified: true }, 3));
    await h.actAsync(flush);
    assert.ok(h.nodes.some(n => n.type === 'Text' && textOf(n) === 'E-mail confirmado'));
    h.setAuthContext({ isAuthenticated: false, user: null });
    assert.ok(!h.nodes.some(n => n.type === 'Text' && textOf(n) === 'E-mail confirmado'));
  } finally { h.unmount(); }
});
