const assert = require('node:assert/strict');
const test = require('node:test');
const { createHarness, loadModule, textOf, nodes } = require('./helpers/questionnaireHarness.cjs');
const { verifiedAdminAuth } = require('./helpers/adminAuthFixture.cjs');
const admin = loadModule('services/adminEventsService.js', require).exports;
const api = loadModule('services/adminExperienceCatalogService.js', name => {
  assert.equal(name, './adminEventsService');
  return admin;
}).exports;

const id = n => 'abcdef00-0000-4000-8000-' + String(n).padStart(12, '0');
const instant = '2026-12-01T12:00:00.123456Z';
const row = (n, overrides = {}) => ({ id: id(n), name: 'Modelo ' + n, description: null, iconKey: 'arcade',
  archivedAt: null, createdAt: instant, updatedAt: instant, linkedEventCount: 2, ...overrides });
const page = (items = [], nextCursor = null, counts = { active: 64, archived: 7 }) => ({ items, nextCursor, counts });
const plain = value => JSON.parse(JSON.stringify(value));
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const pump = h => h.actAsync(() => new Promise(resolve => setImmediate(resolve)));
const press = (h, label) => h.act(() => h.press(label));
const hasText = (h, text) => h.nodes.some(node => textOf(node).includes(text));
function screen(client, user) {
  return createHarness('screens/admin/AdminExperienceCatalogScreen.js', { authContext: verifiedAdminAuth({ httpClient: client, user }) });
}
function input(h, label, value) {
  const field = h.nodes.find(node => node.type === 'TextInput' && node.props.accessibilityLabel === label);
  assert.ok(field);
  h.act(() => field.props.onChangeText(value));
}
function valueOf(h, label) {
  return h.nodes.find(node => node.type === 'TextInput' && node.props.accessibilityLabel === label)?.props.value;
}

test('CatalogIcon preserva o glifo de gamepad e VR e mantém fallback para identificadores desconhecidos', () => {
  for (const [iconKey, glyph] of [['gamepad', '🎮'], ['vr', '🥽']]) {
    const h = createHarness('components/ui/CatalogIcon.js', { props: { iconKey } });
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node) === glyph), iconKey);
    h.unmount();
  }
  const unknown = createHarness('components/ui/CatalogIcon.js', { props: { iconKey: 'unknown-icon' } });
  assert.ok(unknown.nodes.some(node => typeof node.type === 'function' && node.type.name === 'LineIcon' && node.props.name === 'gamepad'));
  unknown.unmount();
});

test('Admin usa as cores efetivas da tela Eventos Staff', () => {
  const base = loadModule('screens/admin/components/adminTheme.js', require).exports;
  const staffVisual = loadModule('screens/admin/components/AdminLiveUI.js', dependency => {
    if (dependency === './adminTheme') return base;
    if (dependency === 'react-native') return { Pressable: 'Pressable', Text: 'Text', View: 'View', StyleSheet: { create: value => value } };
    return require(dependency);
  }).exports;
  const theme = loadModule('screens/admin/components/AdminAccentTheme.js', dependency => {
    if (dependency === './adminTheme') return base;
    if (dependency === './AdminLiveUI') return staffVisual;
    throw new Error(`Dependência inesperada: ${dependency}`);
  }).exports.adminColors;
  for (const key of ['accent', 'accentStrong', 'border', 'surface', 'background', 'iconFill', 'onAccent']) {
    assert.equal(theme[key], staffVisual.liveColors[key], key);
  }
  assert.equal(theme.accent, '#b960f5');
  assert.equal(theme.border, '#c476ed');
  assert.equal(theme.accentStrong, '#7c3aed');
});
test('consulta serializa busca literal, situação e cursor e preserva totais do servidor', async () => {
  let url, options;
  const result = await api.listCatalog({ get: async (route, opts) => {
    url = new URL(route, 'http://test.local'); options = opts;
    return page([row(1, { archivedAt: instant })], 'next');
  } }, { search: '  Dança  B%_ ', status: 'archived', cursor: 'abc&=def' });
  assert.equal(url.pathname, '/admin/experience-templates');
  assert.deepEqual(Object.fromEntries(url.searchParams), { status: 'archived', limit: '20', search: 'Dança  B%_', cursor: 'abc&=def' });
  assert.equal(options.auth, true);
  assert.deepEqual(plain(result.counts), { active: 64, archived: 7 });
  await assert.rejects(api.readCatalogTemplate({ get: async () => ({ template: row(2) }) }, id(1)));
  await assert.rejects(api.listCatalog({ get: async () => page([row(1, { archivedAt: instant })]) }));
});

test('formulário valida pontos de código, mantém descrição literal e remove descrição com null na edição', () => {
  const valid = { name: '🎮'.repeat(160), description: '🕹'.repeat(200), iconKey: 'vr' };
  assert.deepEqual(plain(api.catalogForm(valid).errors), {});
  const invalid = api.catalogForm({ name: valid.name + 'x', description: valid.description + 'x', iconKey: 'constructor' });
  assert.deepEqual(Object.keys(invalid.errors), ['name', 'description', 'iconKey']);
  assert.deepEqual(plain(api.catalogForm({ name: '  Arena  Livre ', description: '', iconKey: 'music' }).body),
    { name: 'Arena  Livre', iconKey: 'music' });
  assert.deepEqual(plain(api.catalogForm({ ...valid, description: '' }, valid).body), { description: null });
  assert.deepEqual(plain(api.catalogForm({ ...valid, description: '' }, { ...valid, description: null }).body), {});
  assert.throws(() => api.catalogSearch('a\nb'));
  assert.equal(Object.keys(api.catalogIcons).length, 12);
});

test('mutações usam os quatro contratos HTTP e confirmam identidade e situação', async () => {
  const calls = [];
  const response = (method, path, body, opts) => {
    calls.push({ method, path, body, opts });
    return { template: row(1, { name: body.name ?? 'Modelo 1', iconKey: body.iconKey ?? 'arcade',
      archivedAt: path.endsWith('/archive') ? instant : null }) };
  };
  const client = { post: (...args) => response('POST', ...args), patch: (...args) => response('PATCH', ...args) };
  for (const action of ['create', 'edit', 'archive', 'reactivate']) {
    const body = ['create', 'edit'].includes(action) ? { name: 'Modelo 1', iconKey: 'arcade' } : {};
    await api.mutateCatalog(client, { action, id: id(1), body }, id(15));
  }
  const root = '/admin/experience-templates';
  assert.deepEqual(calls.map(({ method, path }) => [method, path]), [
    ['POST', root], ['PATCH', root + '/' + id(1)], ['POST', root + '/' + id(1) + '/archive'], ['POST', root + '/' + id(1) + '/reactivate'],
  ]);
  assert.deepEqual(calls.map(x => x.opts.expectedStatus), [201, 200, 200, 200]);
  assert.ok(calls.every(x => x.opts.auth && x.opts.headers['Idempotency-Key'] === id(15) &&
    x.opts.retryOnUnauthorized === false && x.opts.outcomeUnknownOnNetworkError));
  await assert.rejects(api.mutateCatalog({ post: async () => ({ template: row(1) }) }, { action: 'archive', id: id(1), body: {} }, id(15)));
  await assert.rejects(api.mutateCatalog({ patch: async () => ({ template: row(1) }) },
    { action: 'edit', id: id(1), body: { iconKey: 'vr' } }, id(15)));
});

test('intenção incerta impede duplicata e reutiliza corpo e chave mesmo após recusa do retry', async () => {
  const first = deferred(), calls = [];
  let keys = 0;
  const mutation = api.createCatalogMutation({ post: (_url, body, opts) => {
    calls.push([body, opts.headers['Idempotency-Key']]);
    if (calls.length === 1) return first.promise;
    if (calls.length === 2) throw { status: 409, code: 'EXPERIENCE_TEMPLATE_NAME_ALREADY_USED' };
    return { template: row(1) };
  } }, () => id(++keys));
  const intent = { action: 'create', body: { name: 'Modelo 1', iconKey: 'arcade' } };
  const running = mutation.send(intent);
  assert.equal(await mutation.send(intent), null);
  const failure = assert.rejects(running);
  first.reject({ outcomeUnknown: true });
  await failure;
  assert.equal(mutation.pending(), intent);
  assert.equal(await mutation.send({ ...intent }), null);
  await assert.rejects(mutation.send(intent));
  assert.equal(mutation.pending(), intent);
  await mutation.send(intent);
  assert.equal(mutation.pending(), null);
  await mutation.send({ ...intent });
  assert.deepEqual(calls.map(call => call[1]), [id(1), id(1), id(1), id(2)]);
  assert.ok(calls.every(call => call[0] === intent.body));
});

test('busca descarta página atrasada e paginação usa cursor e mantém totais da consulta', async () => {
  const first = deferred(), calls = [];
  const h = screen({ get: url => {
    const params = new URL(url, 'http://test.local').searchParams;
    calls.push(params);
    if (calls.length === 1) return first.promise;
    return params.has('cursor') ? page([row(2), row(3)]) : page([row(2)], 'more');
  } });
  try {
    input(h, 'Buscar modelos', 'Modelo');
    await pump(h);
    first.resolve(page([row(1)]));
    await pump(h);
    assert.equal(hasText(h, 'Modelo 1'), false);
    assert.ok(hasText(h, 'Ativos (64)') && hasText(h, 'Arquivados (7)'));
    press(h, 'Carregar mais');
    await pump(h);
    assert.equal(calls.at(-1).get('cursor'), 'more');
    assert.ok(hasText(h, 'Modelo 2') && hasText(h, 'Modelo 3'));
    const modelCard = h.nodes.find(n => n.props.accessibilityLabel === 'Ver detalhes de Modelo 2');
    const labels = nodes(modelCard).filter(node => node.type === 'Text').map(textOf);
    assert.deepEqual(labels.filter(value => value.includes('Modelo 2') || value.includes('eventos vinculados') || value.includes('Estações padrão')),
      ['Modelo 2', '2 eventos vinculados', 'Estações padrão: 0']);
    assert.equal(h.nodes.filter(n => n.props.accessibilityLabel === 'Ver detalhes de Modelo 2').length, 1);
  } finally { h.unmount(); }
});

test('cadastro valida campos, conserva dados no conflito e só mostra sucesso após confirmação', async () => {
  const response = deferred(), calls = [];
  const h = screen({ get: async () => page(), post: async (_path, body) => {
    calls.push(body);
    if (calls.length === 1) throw { status: 409, code: 'EXPERIENCE_TEMPLATE_NAME_ALREADY_USED' };
    return response.promise;
  } });
  try {
    await pump(h);
    press(h, 'Novo modelo'); press(h, 'Cadastrar modelo');
    assert.ok(hasText(h, 'Informe um nome válido'));
    assert.equal(calls.length, 0);
    input(h, 'Nome do modelo', 'Modelo 1'); input(h, 'Descrição do modelo', 'Descrição mantida');
    press(h, 'Arcade'); press(h, 'Cadastrar modelo'); await pump(h);
    assert.ok(hasText(h, 'Esse nome já é usado'));
    assert.equal(valueOf(h, 'Descrição do modelo'), 'Descrição mantida');
    press(h, 'Cadastrar modelo'); await pump(h);
    assert.equal(hasText(h, 'Modelo cadastrado.'), false);
    response.resolve({ template: row(1, { description: 'Descrição mantida' }) });
    await pump(h);
    assert.ok(hasText(h, 'Modelo cadastrado.'));
  } finally { h.unmount(); }
});

test('detalhe arquiva e reativa só após confirmação, e edição volta para ativos', async () => {
  let model = row(1), posts = 0, lists = 0;
  const h = screen({
    get: async path => {
      if (path.includes('?')) { lists++; return page(model.archivedAt ? [] : [model]); }
      return { template: model };
    },
    post: async path => { posts++; model = { ...model, archivedAt: path.endsWith('/archive') ? instant : null }; return { template: model }; },
    patch: async (_path, body) => { model = { ...model, ...body }; return { template: model }; },
  });
  try {
    await pump(h); press(h, 'Ver detalhes de Modelo 1'); await pump(h);
    press(h, 'Arquivar modelo'); assert.equal(posts, 0);
    assert.ok(hasText(h, 'vínculos históricos'));
    press(h, 'CANCELAR'); assert.equal(posts, 0);
    press(h, 'Arquivar modelo');
    h.act(() => h.nodes.filter(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Arquivar modelo').at(-1).props.onPress());
    await pump(h);
    assert.ok(h.nodes.some(node => node.props.accessibilityLabel === 'Situação: Arquivado'));
    assert.ok(!h.nodes.some(node => node.props.accessibilityLabel === 'Editar modelo'));
    press(h, 'Reativar modelo');
    h.act(() => h.nodes.filter(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Reativar modelo').at(-1).props.onPress());
    await pump(h);
    press(h, 'Editar modelo'); input(h, 'Nome do modelo', 'Renomeado'); press(h, 'Salvar alterações'); await pump(h);
    assert.ok(hasText(h, 'Modelo atualizado.') && hasText(h, 'Renomeado'));
    assert.equal(posts, 2);
    assert.equal(lists, 4);
  } finally { h.unmount(); }
});

test('R1.2 cria, renomeia e remove estações padrão no formulário renderizado', async () => {
  let model;
  const writes = [];
  const h = screen({
    get: async path => path.includes('?') ? page(model ? [model] : []) : { template: model },
    post: async (_path, body) => {
      writes.push(plain(body));
      model = row(1, body);
      return { template: model };
    },
    patch: async (_path, body) => {
      writes.push(plain(body));
      model = { ...model, ...body };
      return { template: model };
    },
  });
  try {
    await pump(h);
    press(h, 'Novo modelo');
    assert.ok(hasText(h, 'Estações padrão (0)'));
    assert.ok(hasText(h, 'Adicionadas automaticamente às novas experiências deste modelo.'));
    const icons = h.nodes.filter(node => node.type === 'Pressable' && node.props.accessibilityRole === 'radio' &&
      Object.values(api.catalogIcons).some(([label]) => label === node.props.accessibilityLabel));
    assert.equal(icons.length, 12);
    assert.ok(icons.every(icon => icon.props.style({ pressed: false })[0].width === '32%'));
    input(h, 'Nome do modelo', 'Modelo 1');
    press(h, 'Arcade');
    press(h, 'Adicionar estação padrão');
    input(h, 'Nome da estação padrão 1', ' Mesa 1 ');
    press(h, 'Adicionar estação padrão');
    input(h, 'Nome da estação padrão 2', 'Mesa 1');
    press(h, 'Cadastrar modelo');
    assert.equal(writes.length, 0);
    assert.ok(hasText(h, 'nomes distintos'));
    input(h, 'Nome da estação padrão 2', 'Mesa 2');
    press(h, 'Cadastrar modelo');
    await pump(h);
    assert.deepEqual(writes[0], { name:'Modelo 1', iconKey:'arcade', defaultStations:['Mesa 1','Mesa 2'] });
    assert.ok(hasText(h, 'Estações padrão: 2'));
    assert.ok(hasText(h, 'Mesa 1') && hasText(h, 'Mesa 2'));
    press(h, 'Editar modelo');
    input(h, 'Nome da estação padrão 1', 'Mesa nova');
    press(h, 'Remover estação padrão 2');
    press(h, 'Salvar alterações');
    await pump(h);
    assert.deepEqual(writes[1], { defaultStations:['Mesa nova'] });
    assert.ok(hasText(h, 'Estações padrão: 1'));
  } finally { h.unmount(); }
});

test('dois Admins salvam campos distintos e retry preserva o PATCH parcial e a chave', async () => {
  const calls = [];
  let model = row(1), secondResponse;
  const client = actor => ({
    get: async path => path.includes('?') ? page([model]) : { template: model },
    patch: async (path, body, options) => {
      assert.equal(path, '/admin/experience-templates/' + id(1));
      const key = options.headers['Idempotency-Key'];
      calls.push({ actor, body: plain(body), key });
      if (actor === 'second' && secondResponse) return secondResponse;
      model = { ...model, ...body };
      if (actor === 'second') {
        secondResponse = { template: model };
        throw { outcomeUnknown: true };
      }
      return { template: model };
    },
  });
  const first = screen(client('first'), { id: 'admin-1', sessionId: id(11) });
  const second = screen(client('second'), { id: 'admin-2', sessionId: id(12) });
  try {
    for (const h of [first, second]) {
      await pump(h); press(h, 'Ver detalhes de Modelo 1'); await pump(h); press(h, 'Editar modelo');
    }
    input(first, 'Descrição do modelo', 'Descrição do primeiro Admin');
    press(first, 'Salvar alterações'); await pump(first);
    assert.ok(hasText(first, 'Modelo atualizado.'));
    press(second, 'Realidade virtual'); press(second, 'Salvar alterações'); await pump(second);
    assert.ok(hasText(second, 'Resultado ainda não confirmado'));
    assert.ok(!hasText(second, 'Modelo atualizado.'));
    assert.equal(calls.length, 2);
    press(second, 'Repetir mesma operação'); await pump(second);
    assert.deepEqual(calls.map(call => call.body), [
      { description: 'Descrição do primeiro Admin' }, { iconKey: 'vr' }, { iconKey: 'vr' },
    ]);
    assert.equal(calls[0].actor, 'first');
    assert.equal(calls[1].actor, 'second');
    assert.ok(calls[1].key);
    assert.deepEqual(calls[2], calls[1]);
    assert.deepEqual(model, row(1, { description: 'Descrição do primeiro Admin', iconKey: 'vr' }));
    assert.ok(hasText(second, 'Modelo atualizado.') && hasText(second, model.description));
  } finally { first.unmount(); second.unmount(); }
});

test('formulário sem mudanças não envia PATCH e remoção explícita envia só descrição nula', async () => {
  const calls = [];
  let model = row(1, { description: 'Descrição atual' });
  const h = screen({
    get: async path => path.includes('?') ? page([model]) : { template: model },
    patch: async (_path, body) => {
      calls.push(plain(body));
      model = { ...model, ...body };
      return { template: model };
    },
  });
  try {
    await pump(h); press(h, 'Ver detalhes de Modelo 1'); await pump(h); press(h, 'Editar modelo');
    input(h, 'Nome do modelo', '  Modelo 1  ');
    press(h, 'Salvar alterações'); await pump(h);
    assert.deepEqual(calls, []);
    assert.ok(hasText(h, 'Nenhuma alteração para salvar.'));
    input(h, 'Descrição do modelo', '');
    press(h, 'Salvar alterações'); await pump(h);
    assert.deepEqual(calls, [{ description: null }]);
    assert.ok(!hasText(h, 'Sem descrição.'));
    press(h, 'Editar modelo'); press(h, 'Salvar alterações'); await pump(h);
    assert.equal(calls.length, 1);
  } finally { h.unmount(); }
});

test('sessão expirada oculta catálogo e impede publicação de atualização obsoleta', async () => {
  let count = 0;
  const stale = deferred();
  const h = screen({ get: async () => {
    if (++count === 1) return page([row(1)]);
    if (count === 2) return stale.promise;
    throw { status: 401, code: 'SESSION_EXPIRED' };
  } });
  try {
    await pump(h);
    input(h, 'Buscar modelos', 'antigo'); input(h, 'Buscar modelos', 'atual');
    await pump(h);
    stale.resolve(page([row(2)])); await pump(h);
    assert.ok(hasText(h, 'Acesso ao catálogo interrompido'));
    assert.ok(!hasText(h, 'Modelo 2'));
    assert.ok(!h.nodes.some(node => node.props.accessibilityLabel === 'Novo modelo'));
  } finally { h.unmount(); }
});


test('erro de rede permite atualizar e lista vazia distingue busca sem resultados', async () => {
  let requests = 0;
  const h = screen({ get: async () => {
    if (++requests === 1) throw new Error('offline');
    return page([], null, { active: 0, archived: 0 });
  } });
  try {
    await pump(h);
    assert.ok(hasText(h, 'Não foi possível consultar o catálogo.'));
    assert.ok(!h.nodes.some(node => node.props.accessibilityLabel === 'Atualizar catálogo'));
    const scroll = h.nodes.find(node => node.type === 'ScrollView' && node.props.refreshControl);
    assert.ok(scroll);
    h.act(() => scroll.props.refreshControl.props.onRefresh()); await pump(h);
    assert.ok(hasText(h, 'Não há modelos nesta situação.'));
    input(h, 'Buscar modelos', 'inexistente'); await pump(h);
    assert.ok(hasText(h, 'Nenhum modelo encontrado para esta busca.'));
    press(h, 'Arquivados (0)'); await pump(h);
    assert.ok(hasText(h, 'Nenhum modelo encontrado para esta busca.'));
  } finally { h.unmount(); }
});

test('desmontagem durante cadastro não dispara nova leitura após a resposta', async () => {
  let reads = 0;
  const response = deferred();
  const h = screen({ get: async () => { reads++; return page(); }, post: () => response.promise });
  try {
    await pump(h); press(h, 'Novo modelo');
    input(h, 'Nome do modelo', 'Modelo 1'); press(h, 'Arcade'); press(h, 'Cadastrar modelo');
    h.unmount();
    response.resolve({ template: row(1) });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(reads, 1);
  } finally { h.unmount(); }
});

test('catalogo administrativo renderiza o simbolo compartilhado do modelo', async () => {
  const h = screen({ get: async () => page([row(1, { iconKey: 'music' })]) });
  try {
    await pump(h);
    assert.ok(h.nodes.some(n => n.type === 'Text' && textOf(n) === '\u266b'));
  } finally { h.unmount(); }
});
