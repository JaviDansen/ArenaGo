const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const test = require('node:test');
const { loadModule } = require('./helpers/questionnaireHarness.cjs');
const { verifiedAdminAuth } = require('./helpers/adminAuthFixture.cjs');

const qaRequire = createRequire(path.resolve(__dirname, '../../qa/regression/package.json'));
const React = qaRequire('react');
const Renderer = qaRequire('react-test-renderer');
const jsx = qaRequire('react/jsx-runtime');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const grantId = 'abcdef00-0000-4000-8000-000000000003';
const account = { name: 'Conta sintética', email: 'target@example.test', active: true, emailVerified: true, totpActive: false };
const row = { ...account, grantId, isSelf: false };
const page = (items = [], total = items.length, nextCursor = null) => ({ items, total, nextCursor });
const plain = value => JSON.parse(JSON.stringify(value));
const settle = () => Renderer.act(async () => {});
const text = (h, value) => h.nodes.some(node => node.type === 'Text' && node.children.join('').includes(value));
const hasButton = (h, label) => h.nodes.some(node => node.type === 'Pressable' && node.props.accessibilityLabel === label);
async function click(h, label) {
  const button = h.nodes.find(node => node.type === 'Pressable' && node.props.accessibilityLabel === label);
  assert.ok(button, label);
  assert.equal(Boolean(button.props.disabled), false, label);
  await Renderer.act(async () => { void button.props.onPress(); });
}
async function enter(h, value) {
  const input = h.nodes.find(node => node.type === 'TextInput' && node.props.accessibilityLabel === 'Buscar usuário por e-mail');
  assert.ok(input);
  await Renderer.act(async () => input.props.onChangeText(value));
}
async function mount(client, overrides = {}) {
  const native = Object.fromEntries(['ActivityIndicator', 'Image', 'KeyboardAvoidingView', 'Modal', 'Pressable',
    'ScrollView', 'Text', 'TextInput', 'View'].map(name => [name, name]));
  native.Platform = { OS: 'ios' };
  native.StyleSheet = { create: styles => styles };
  const cache = new Map(), navigationCalls = [], listeners = new Set(), generatedKeys = [];
  let auth = verifiedAdminAuth(overrides);
  const manager = {
    client,
    getSnapshot: () => auth,
    isIdentityVerified: () => auth.isIdentityVerified?.(),
    getSessionEpoch: () => auth.getSessionEpoch?.(),
    getIdentityRevision: () => auth.getIdentityRevision?.(),
    getAccessToken: () => null,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    refreshSession: () => auth.refreshSession?.(),
    fetchCurrentUser: options => auth.refreshUser?.(options),
  };
  function load(file) {
    if (!cache.has(file)) cache.set(file, loadModule(file, name => {
      if (name === 'react') return React;
      if (name === 'react/jsx-runtime') return jsx;
      if (name === 'react-native') return native;
      if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ bottom: 0 }) };
      if (name === 'expo-crypto') return { randomUUID: () => {
        const key = '00000000-0000-4000-8000-' + String(generatedKeys.length + 1).padStart(12, '0');
        generatedKeys.push(key);
        return key;
      } };
      assert.ok(name.startsWith('.'), name);
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), name));
      if (target.endsWith('.png')) return { uri: target };
      if (['services/authService', 'services/tokenStorage'].includes(target)) return {};
      return load(target + '.js');
    }).exports);
    return cache.get(file);
  }
  const { AuthProvider } = load('context/AuthContext.js');
  const Screen = load('screens/admin/AdminUsersPermissionsScreen.js').default;
  const navigation = { popTo: (name, params) => navigationCalls.push({ type: 'popTo', name, params }) };
  let showScreen = true;
  const renderTree = () => React.createElement(AuthProvider, { sessionManager: manager, autoRestore: false },
    showScreen ? React.createElement(Screen, { navigation }) : null);
  let renderer;
  await Renderer.act(async () => {
    renderer = Renderer.create(renderTree());
  });
  return {
    get nodes() { return renderer.root.findAll(node => typeof node.type === 'string'); },
    navigationCalls, generatedKeys,
    publish(nextAuth) { auth = nextAuth; listeners.forEach(listener => listener(nextAuth)); },
    async setAuthContext(nextAuth) { await Renderer.act(async () => this.publish(nextAuth)); },
    async show(value) { showScreen = value; await Renderer.act(async () => renderer.update(renderTree())); },
    async unmount() { await Renderer.act(async () => renderer.unmount()); },
  };
}

test('ADMIN-12 lista com total e cursor autenticados e preserva a navegação das abas', async () => {
  const reads = [];
  const second = { ...row, name: 'Segunda conta', email: 'second@example.test',
    grantId: 'abcdef00-0000-4000-8000-000000000004', totpActive: true, isSelf: true };
  const h = await mount({ get: async (url, options) => {
    reads.push({ url, auth: options.auth });
    return reads.length === 1 ? page([row], 2, row.grantId) : page([second], 2);
  } });
  try {
    for (const label of ['2 administradores', 'Admin global', 'E-mail verificado', '2FA pendente', 'Fatores importantes',
      '• Mantenha pelo menos dois administradores ativos, verificados e com 2FA.',
      '• As permissões de Staff são gerenciadas em cada evento, na área Equipe Staff.']) {
      assert.ok(text(h, label), label);
    }
    assert.ok(text(h, account.name)); assert.ok(text(h, account.email)); assert.ok(text(h, 'Conta ativa'));
    assert.equal(text(h, 'Você'), false);
    assert.equal(text(h, 'ÁREA ADMINISTRATIVA'), false);
    await click(h, 'Carregar mais administradores');
    assert.ok(text(h, 'Segunda conta')); assert.ok(text(h, '2FA ativo'));
    assert.ok(text(h, second.email)); assert.ok(text(h, 'Você'));
    assert.ok(hasButton(h, 'Gerenciar ' + second.email));
    assert.deepEqual(reads, [{ url: '/admin/roles/admins', auth: true },
      { url: '/admin/roles/admins?cursor=' + grantId, auth: true }]);
    await click(h, 'Voltar à Home');
    assert.deepEqual(plain(h.navigationCalls.at(-1)), { type: 'popTo', name: 'AdminTabs', params: { screen: 'Home' } });
  } finally { await h.unmount(); }
});

test('ADMIN-12 confirma concessão e revogação e relê a lista após cada escrita', async () => {
  let roster = page();
  const calls = [];
  const h = await mount({
    get: async () => roster,
    post: async (url, body, options) => {
      calls.push(plain({ url, body, options }));
      if (url.endsWith('/lookup')) return { account: { ...account, isAdmin: false } };
      const granting = url.endsWith('/grant');
      roster = granting ? page([row]) : page();
      return { grant: { id: grantId, role: 'admin', eventId: null, revokedAt: granting ? null : '2026-12-04T00:00:00Z' } };
    },
  });
  try {
    await enter(h, '  TARGET@Example.Test  ');
    await click(h, 'Adicionar administrador');
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].body, { email: account.email });
    assert.equal(calls[0].url, '/admin/roles/admins/lookup');
    assert.ok(text(h, 'pode interromper os acessos autenticados existentes, incluindo Staff e Participante'));
    await click(h, 'Revisar concessão'); assert.equal(calls.length, 1);
    assert.ok(text(h, 'O acesso administrativo ficará pendente'));
    await click(h, 'Confirmar concessão');
    assert.equal(calls[1].url, '/admin/roles/grant');
    assert.deepEqual(calls[1].body, { role: 'admin', email: account.email });
    assert.ok(calls[1].options.headers['Idempotency-Key']);
    assert.ok(text(h, '1 administrador'));
    await click(h, 'Gerenciar ' + account.email);
    await click(h, 'Revogar acesso administrativo'); assert.equal(calls.length, 2);
    await click(h, 'CANCELAR'); assert.equal(calls.length, 2);
    await click(h, 'Revogar acesso administrativo');
    await click(h, 'Confirmar revogação');
    assert.equal(calls[2].url, '/admin/roles/revoke');
    assert.deepEqual(calls[2].body, { grantId });
    assert.ok(text(h, 'Acesso administrativo revogado.'));
    assert.ok(text(h, '0 administradores'));
  } finally { await h.unmount(); }
});

test('ADMIN-12 informa ausência, inelegibilidade e negação sem liberar mutação', async () => {
  let reply = null, error;
  const h = await mount({ get: async () => page([row]), post: async (url) => {
    assert.equal(url, '/admin/roles/admins/lookup');
    if (error) throw error;
    return { account: reply };
  } });
  try {
    await enter(h, account.email);
    await click(h, 'Adicionar administrador');
    assert.ok(text(h, 'Nenhuma conta encontrada'));
    for (const [flags, message] of [
      [{ active: false }, 'Esta conta está inativa.'],
      [{ emailVerified: false }, 'O e-mail da conta ainda não foi verificado.'],
      [{ isAdmin: true }, 'Esta conta já possui acesso administrativo.'],
    ]) {
      reply = { ...account, isAdmin: false, ...flags };
      await click(h, 'Adicionar administrador');
      assert.ok(text(h, message));
      assert.ok(!h.nodes.some(node => node.props.accessibilityLabel === 'Revisar concessão'));
    }
    error = new Error('network'); await click(h, 'Adicionar administrador');
    assert.ok(text(h, 'Não foi possível buscar a conta'));
    error = { status: 403 }; await click(h, 'Adicionar administrador');
    assert.ok(text(h, 'A sessão não permite consultar permissões'));
    assert.ok(!text(h, account.email));
  } finally { await h.unmount(); }
});

test('ADMIN-12 descarta busca atrasada após perda da sessão', async () => {
  let resolve;
  const answer = new Promise(done => { resolve = done; });
  const h = await mount({ get: async () => page([row]), post: () => answer });
  try {
    await enter(h, account.email);
    await click(h, 'Adicionar administrador');
    await h.setAuthContext({ isAuthenticated: false });
    resolve({ account: { ...account, isAdmin: false } });
    await settle();
    assert.ok(!text(h, account.email));
    assert.equal(hasButton(h, 'Revisar concessão'), false);
  } finally { await h.unmount(); }
});

test('ADMIN-12 repete operação incerta com o mesmo corpo e a mesma chave', async () => {
  const requests = [];
  const h = await mount({
    get: async () => page([row]),
    post: async (path, body, options) => {
      requests.push(plain({ path, body, key: options.headers['Idempotency-Key'] }));
      if (requests.length === 1) throw { outcomeUnknown: true };
      throw { status: 409, code: 'LAST_ADMIN_REQUIRED' };
    },
  });
  try {
    await click(h, 'Gerenciar ' + account.email);
    await click(h, 'Revogar acesso administrativo');
    await click(h, 'Confirmar revogação');
    assert.ok(text(h, 'O resultado ainda é incerto'));
    assert.equal(requests.length, 1);
    await click(h, 'Revisar nova tentativa');
    assert.equal(requests.length, 1);
    await click(h, 'Confirmar revogação');
    assert.equal(requests.length, 2);
    assert.ok(requests[0].key);
    assert.deepEqual(requests[0], requests[1]);
    assert.deepEqual(h.generatedKeys, [requests[0].key]);
    assert.ok(text(h, 'O último administrador apto'));
    await click(h, 'Gerenciar ' + account.email);
    await click(h, 'Revogar acesso administrativo');
    await click(h, 'Confirmar revogação');
    assert.equal(requests.length, 3);
    assert.equal(requests[2].key, h.generatedKeys[1]);
    assert.notEqual(requests[2].key, requests[0].key);
    assert.deepEqual(requests[2].body, requests[0].body);
  } finally { await h.unmount(); }
});

test('ADMIN-12 trata 403 da sessão atual mesmo após editar o e-mail e descartar a busca', async () => {
  let reject, reconciliations = 0;
  const answer = new Promise((_, fail) => { reject = fail; });
  const h = await mount({ get: async () => page([row]), post: () => answer },
    { refreshUser: async () => { reconciliations++; } });
  try {
    await enter(h, account.email);
    await click(h, 'Adicionar administrador');
    await enter(h, 'outro@example.test');
    await click(h, 'Gerenciar ' + account.email);
    await click(h, 'Revogar acesso administrativo');
    assert.ok(hasButton(h, 'Confirmar revogação'));
    reject({ status: 403, code: 'ADMIN_REQUIRED' });
    await settle();
    assert.equal(reconciliations, 1);
    assert.ok(text(h, 'O acesso administrativo foi revogado.'));
    assert.equal(text(h, account.email), false);
    assert.equal(hasButton(h, 'Confirmar revogação'), false);
    assert.equal(hasButton(h, 'Adicionar administrador'), false);
  } finally { await h.unmount(); }
});

test('ADMIN-12 renova access token expirado e preserva o comando após remontagem sem reenvio automático', async () => {
  const requests = [];
  let h, revision = 1, renewals = 0, finishRenewal;
  const renewal = new Promise(done => { finishRenewal = done; });
  const identity = {
    getIdentityRevision: () => revision,
    refreshSession: async () => {
      renewals++;
      revision++;
      h.publish(verifiedAdminAuth({ ...identity, identityStatus: 'checking' }));
      await renewal;
      h.publish(verifiedAdminAuth(identity));
      return { user: verifiedAdminAuth().user };
    },
  };
  h = await mount({
    get: async () => page([row]),
    post: async (url, body, options) => {
      requests.push(plain({ url, body, key: options.headers['Idempotency-Key'], autoRetry: options.retryOnUnauthorized }));
      if (requests.length === 1) throw { status: 401, code: 'ACCESS_TOKEN_EXPIRED' };
      return { grant: { id: grantId, role: 'admin', eventId: null, revokedAt: '2026-12-04T00:00:00Z' } };
    },
  }, identity);
  try {
    await click(h, 'Gerenciar ' + account.email);
    await click(h, 'Revogar acesso administrativo');
    await click(h, 'Confirmar revogação');
    assert.equal(renewals, 1);
    assert.equal(requests.length, 1);
    assert.equal(text(h, account.email), false);
    finishRenewal();
    await settle();
    assert.ok(text(h, account.email));
    assert.equal(requests.length, 1);
    await click(h, 'Revisar nova tentativa');
    assert.equal(requests.length, 1);
    await click(h, 'Confirmar revogação');
    assert.deepEqual(requests, [requests[0], requests[0]]);
    assert.equal(requests[0].autoRetry, false);
    assert.deepEqual(h.generatedKeys, [requests[0].key]);
  } finally { finishRenewal(); await h.unmount(); }
});

test('ADMIN-12 reconcilia autorrevogação incerta quando a releitura perde o papel', async () => {
  let reads = 0, writes = 0, reconciliations = 0;
  const h = await mount({
    get: async () => {
      if (++reads === 1) return page([{ ...row, isSelf: true }]);
      throw { status: 403, code: 'ADMIN_REQUIRED' };
    },
    post: async () => { writes++; throw { outcomeUnknown: true }; },
  }, { refreshUser: async () => { reconciliations++; } });
  try {
    await click(h, 'Gerenciar ' + account.email);
    await click(h, 'Revogar acesso administrativo');
    await click(h, 'Confirmar revogação');
    assert.equal(writes, 1);
    assert.equal(reads, 2);
    assert.equal(reconciliations, 1);
    assert.ok(text(h, 'O acesso administrativo foi revogado.'));
    assert.equal(text(h, account.email), false);
    assert.equal(hasButton(h, 'Revisar nova tentativa'), false);
  } finally { await h.unmount(); }
});

test('ADMIN-12 distingue sessão encerrada de token renovável', async () => {
  const reconciliations = [];
  let renewals = 0;
  const h = await mount({
    get: async () => page([row]),
    post: async () => { throw { kind: 'http', status: 401, code: 'SESSION_REVOKED' }; },
  }, {
    refreshSession: async () => { renewals++; },
    refreshUser: async options => { reconciliations.push(plain(options)); },
  });
  try {
    await enter(h, account.email);
    await click(h, 'Adicionar administrador');
    assert.equal(renewals, 0);
    assert.deepEqual(reconciliations, [{ retryOnUnauthorized: false }]);
    assert.ok(text(h, 'A sessão foi encerrada. Entre novamente.'));
    assert.equal(text(h, account.email), false);
  } finally { await h.unmount(); }
});

test('ADMIN-12.B confirma envio e reenvio do convite sem exibir dados de configuração', async () => {
  const writes = [];
  let reads = 0, available = true;
  const h = await mount({
    get: async () => {
      reads++;
      return page(available ? [{ ...row, name: 'Nome atualizado ' + reads }] : []);
    },
    post: async (url, body) => {
      writes.push(plain({ url, body }));
      if (writes.length === 1) throw { status: 503, code: 'TOTP_INVITATION_DELIVERY_UNCONFIRMED' };
      return { accepted: true, expiresAt: '2026-12-04T00:30:00Z' };
    },
  });
  try {
    await click(h, 'Gerenciar ' + account.email);
    await click(h, 'Enviar convite de configuração');
    assert.equal(writes.length, 0);
    await click(h, 'Confirmar envio');
    assert.ok(text(h, 'O envio não foi confirmado.'));
    assert.equal(text(h, 'Envio aceito pelo serviço de e-mail.'), false);
    assert.ok(reads >= 2);
    assert.ok(text(h, 'Nome atualizado ' + reads));
    assert.ok(hasButton(h, 'Fechar detalhes'));
    await click(h, 'Reenviar convite');
    assert.equal(writes.length, 1);
    await click(h, 'Confirmar reenvio');
    assert.deepEqual(writes, [false, true].map(reissue => ({
      url: '/admin/roles/totp-invitation', body: { grantId, reissue },
    })));
    assert.ok(text(h, 'A autorização vale 30 minutos.'));
    assert.ok(reads >= 3);
    assert.ok(text(h, 'Nome atualizado ' + reads));
    assert.ok(hasButton(h, 'Fechar detalhes'));
    assert.ok(hasButton(h, 'Reenviar convite'));
    assert.equal(hasButton(h, 'Configurar TOTP'), false);
    available = false;
    await click(h, 'Reenviar convite');
    assert.equal(writes.length, 2);
    await click(h, 'Confirmar reenvio');
    assert.equal(writes.length, 3);
    assert.equal(hasButton(h, 'Fechar detalhes'), false);
    assert.equal(hasButton(h, 'Reenviar convite'), false);
  } finally { await h.unmount(); }
});

for (const kind of ['sucesso', '403']) {
  test('ADMIN-12 preserva a lista do novo Admin após resposta antiga: ' + kind, async () => {
    let resolve, reject, reads = 0, reconciliations = 0;
    const answer = new Promise((done, fail) => { resolve = done; reject = fail; });
    const newAdmin = { ...row, email: 'novo-admin@example.test', isSelf: true };
    const h = await mount({
      get: async () => page([++reads === 1 ? row : newAdmin]),
      post: () => answer,
    }, { refreshUser: async () => { reconciliations++; } });
    try {
      await enter(h, account.email);
      await click(h, 'Adicionar administrador');
      await h.setAuthContext(verifiedAdminAuth({
        user: { id: 'u-2', sessionId: '10000000-0000-4000-8000-000000000002' },
        getSessionEpoch: () => 2,
        refreshUser: async () => { reconciliations++; },
      }));
      assert.ok(text(h, newAdmin.email));
      assert.equal(text(h, account.email), false);
      if (kind === '403') reject({ status: 403, code: 'ADMIN_REQUIRED' });
      else resolve({ account: { ...account, isAdmin: false } });
      await settle();
      assert.equal(reconciliations, 0);
      assert.ok(text(h, newAdmin.email));
      assert.equal(text(h, account.email), false);
      assert.equal(hasButton(h, 'Revisar concessão'), false);
    } finally { await h.unmount(); }
  });
}

for (const outcome of ['sucesso', 'incerto']) {
  for (const transition of ['navegação', 'renovação']) {
    test('ADMIN-12 R2 preserva POST pendente após ' + transition + ': ' + outcome, async () => {
      let resolve, reject, h;
      const response = new Promise((done, fail) => { resolve = done; reject = fail; });
      const requests = [];
      h = await mount({
        get: async () => page([row]),
        post: async (url, body, options) => {
          requests.push(plain({ url, body, key: options.headers['Idempotency-Key'] }));
          if (requests.length === 1) return response;
          return { grant: { id: grantId, role: 'admin', eventId: null, revokedAt: '2026-12-04T00:00:00Z' } };
        },
      });
      try {
        await click(h, 'Gerenciar ' + account.email);
        await click(h, 'Revogar acesso administrativo');
        await click(h, 'Confirmar revogação');
        assert.equal(requests.length, 1);
        if (transition === 'navegação') await h.show(false);
        else await h.setAuthContext(verifiedAdminAuth({ identityStatus: 'checking', getIdentityRevision: () => 2 }));
        // Remonta antes da resposta. A operação ainda em trânsito impede outra escrita.
        if (transition === 'navegação') await h.show(true);
        else await h.setAuthContext(verifiedAdminAuth({ getIdentityRevision: () => 2 }));
        const manage = h.nodes.find(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Gerenciar ' + account.email);
        assert.equal(manage.props.disabled, true);
        await h.show(false);
        if (outcome === 'sucesso') resolve({ grant: { id: grantId, role: 'admin', eventId: null, revokedAt: '2026-12-04T00:00:00Z' } });
        else reject({ outcomeUnknown: true });
        await settle();
        await h.show(true);
        assert.equal(requests.length, 1);
        if (outcome === 'incerto') {
          await click(h, 'Revisar nova tentativa');
          assert.equal(requests.length, 1);
          await click(h, 'Confirmar revogação');
          assert.deepEqual(requests[1], requests[0]);
          assert.equal(h.generatedKeys.length, 1);
        } else assert.equal(hasButton(h, 'Revisar nova tentativa'), false);
      } finally { resolve({}); await h.unmount(); }
    });
  }
}

test('ADMIN-12 R2 conclusão de POST antigo não altera a operação da nova conta', async () => {
  let reject;
  const response = new Promise((_, fail) => { reject = fail; });
  let writes = 0;
  const h = await mount({
    get: async () => page([row]),
    post: async () => { if (++writes === 1) return response; throw { status: 409, code: 'LAST_ADMIN_REQUIRED' }; },
  });
  try {
    await click(h, 'Gerenciar ' + account.email);
    await click(h, 'Revogar acesso administrativo');
    await click(h, 'Confirmar revogação');
    await h.setAuthContext(verifiedAdminAuth({ user: { id: 'new-admin', sessionId: '10000000-0000-4000-8000-000000000002' },
      getSessionEpoch: () => 2 }));
    await click(h, 'Gerenciar ' + account.email);
    await click(h, 'Revogar acesso administrativo');
    await click(h, 'Confirmar revogação');
    reject({ outcomeUnknown: true });
    await settle();
    assert.equal(writes, 2);
    assert.ok(text(h, 'O último administrador apto'));
    assert.equal(hasButton(h, 'Revisar nova tentativa'), false);
  } finally { await h.unmount(); }
});
