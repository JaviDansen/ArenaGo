const assert = require('node:assert/strict');
const test = require('node:test');
const { createHarness, textOf } = require('./helpers/questionnaireHarness.cjs');

const id = n => 'abcdef00-0000-4000-8000-' + String(n).padStart(12, '0');
const instant = '2090-12-01T12:00:00.123456Z';
const row = n => ({ id: id(n), name: 'Modelo ' + n, iconKey: 'gamepad', description: 'Descrição ' + n,
  archivedAt: null, createdAt: instant, updatedAt: instant, linkedEventCount: 0 });
const page = (items, nextCursor = null) => ({ items, nextCursor, counts: { active: 3, archived: 2 } });
const pump = h => h.actAsync(() => new Promise(resolve => setImmediate(resolve)));
const has = (h, text) => h.nodes.some(node => textOf(node).includes(text));
const button = (h, label) => h.nodes.find(node => node.type === 'Pressable' && node.props.accessibilityLabel === label);
function search(h, value) {
  const input = h.nodes.find(node => node.type === 'TextInput' && node.props.accessibilityLabel === 'Buscar modelos ativos');
  h.act(() => input.props.onChangeText(value));
}

test('ADMIN-08.D seletor lista ativos, pagina busca literal e marca modelo vinculado pelo UUID', async () => {
  const requests = [], selections = [];
  let returned = false, finishInitial;
  const initial = new Promise(resolve => { finishInitial = resolve; });
  const client = { get(path, options) {
    const params = new URL(path, 'http://test.local').searchParams;
    requests.push(Object.fromEntries(params));
    assert.equal(options.auth, true);
    if (requests.length === 1) return initial;
    return params.has('cursor') ? page([row(1), row(2)]) : page([row(1)], 'next');
  } };
  const h = createHarness('screens/admin/components/AdminEventTemplatePicker.js', {
    props: { client, items: [{ templateId: id(1) }], onSelect: model => selections.push(model.id),
      onCancel: () => { returned = true; }, onDenied: assert.fail },
  });
  try {
    search(h, '  Dança %_  ');
    await pump(h);
    finishInitial(page([row(3)]));
    await pump(h);
    assert.ok(!has(h, 'Modelo 3'));
    assert.ok(has(h, 'Descrição 1') && has(h, 'Já utilizado neste evento'));
    assert.equal(button(h, 'Usar modelo Modelo 1').props.disabled, true);
    h.act(() => h.press('Carregar mais modelos'));
    await pump(h);
    assert.deepEqual(requests, [
      { status:'active', limit:'20' },
      { status:'active', limit:'20', search:'Dança %_' },
      { status:'active', limit:'20', search:'Dança %_', cursor:'next' },
    ]);
    h.act(() => h.press('Usar modelo Modelo 2'));
    h.act(() => h.press('Voltar da seleção de modelos'));
    assert.deepEqual(selections, [id(2)]);
    assert.equal(returned, true);
  } finally { finishInitial(page([])); h.unmount(); }
});

test('ADMIN-08.D seletor remove resultados ao perder acesso e ignora a resposta atrasada', async () => {
  let finish, requests = 0;
  const previous = new Promise(resolve => { finish = resolve; });
  const codes = [];
  const client = { async get() {
    if (++requests === 1) return page([row(1)]);
    if (requests === 2) return previous;
    throw { status: 403, code: 'ADMIN_REQUIRED' };
  } };
  const h = createHarness('screens/admin/components/AdminEventTemplatePicker.js', {
    props: { client, items: [], onSelect: assert.fail, onCancel() {}, onDenied: error => codes.push(error.code) },
  });
  try {
    await pump(h);
    assert.ok(has(h, 'Modelo 1'));
    search(h, 'anterior');
    search(h, 'atual');
    await pump(h);
    finish(page([row(2)]));
    await pump(h);
    assert.deepEqual(codes, ['ADMIN_REQUIRED']);
    assert.equal(button(h, 'Usar modelo Modelo 2'), undefined);
    assert.ok(!has(h, 'Modelo 1'));
  } finally { finish(page([])); h.unmount(); }
});

test('REF03 catálogo apresenta carregamento, erro, nova tentativa e estado vazio', async () => {
  let rejectInitial, resolveRetry, calls = 0;
  const initial = new Promise((_, reject) => { rejectInitial = reject; });
  const retry = new Promise(resolve => { resolveRetry = resolve; });
  const client = { get() { calls++; return calls === 1 ? initial : retry; } };
  const h = createHarness('screens/admin/components/AdminEventTemplatePicker.js', {
    props: { client, items: [], onSelect: assert.fail, onCancel() {}, onDenied: assert.fail },
  });
  try {
    assert.ok(has(h, 'Consultando modelos ativos'));
    rejectInitial({ status: 503 });
    await pump(h);
    assert.ok(button(h, 'Atualizar modelos'));
    assert.equal(button(h, 'Usar modelo Modelo 1'), undefined);
    h.act(() => h.press('Atualizar modelos'));
    assert.ok(has(h, 'Consultando modelos ativos'));
    resolveRetry(page([]));
    await pump(h);
    assert.ok(has(h, 'Nenhum modelo ativo encontrado'));
    assert.equal(calls, 2);
  } finally { resolveRetry(page([])); h.unmount(); }
});
