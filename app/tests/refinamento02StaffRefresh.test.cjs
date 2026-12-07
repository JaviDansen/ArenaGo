const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { createRequire } = require('node:module');
const { loadStaffLiveScreen } = require('./helpers/staffLiveHarness.cjs');
const qaRequire = createRequire(path.resolve(__dirname, '../../qa/regression/package.json'));
let deps;
try { deps = { React: qaRequire('react'), Renderer: qaRequire('react-test-renderer'), jsx: qaRequire('react/jsx-runtime') }; }
catch { deps = null; }
const skip = deps ? false : 'Dependências QA ausentes';
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };

function rig() {
  const { React, Renderer, jsx } = deps;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const native = { StyleSheet: { create: value => value }, View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView' };
  const Shell = loadStaffLiveScreen(React, jsx, native, { AdminIcon: 'Icon', liveColors: { background: '#090412', accent: '#b960f5', text: '#fff' } });
  let tree, reads = 0, work = async () => {}, scope = 'user-A:event-A', enabled = true;
  const element = () => React.createElement(Shell, { actionLabel: 'Voltar', onAction() {}, refreshScope: scope,
    refreshEnabled: enabled, onRefresh() { reads++; return work(); } }, React.createElement('Text', null, 'Conteúdo curto'));
  return {
    async mount() { await Renderer.act(async () => { tree = Renderer.create(element()); }); },
    control: () => tree.root.findByType('ScrollView').props.refreshControl,
    async pull() { await Renderer.act(async () => { await tree.root.findByType('ScrollView').props.refreshControl.props.onRefresh(); }); },
    async update(nextScope, nextEnabled = true) { scope = nextScope; enabled = nextEnabled; await Renderer.act(async () => { tree.update(element()); }); },
    async act(fn) { await Renderer.act(fn); },
    work(fn) { work = fn; }, reads: () => reads,
    assertShortContent() {
      const scroll = tree.root.findByType('ScrollView');
      assert.equal(scroll.props.alwaysBounceVertical, true);
      assert.equal(scroll.props.contentContainerStyle.flexGrow, 1);
    },
    dispose() { Renderer.act(() => tree.unmount()); },
  };
}

for (const fail of [false, true]) test(`REF02 refresh nativo deduplica gesto e termina após sucesso/erro: ${fail}`, { skip }, async () => {
  const h = rig(), gate = deferred(); let operation;
  h.work(() => gate.promise);
  await h.mount(); h.assertShortContent();
  try {
    await h.act(async () => { operation = h.control().props.onRefresh(); });
    assert.equal(h.control().props.refreshing, true);
    await h.act(async () => { await h.control().props.onRefresh(); });
    assert.equal(h.reads(), 1);
    await h.act(async () => { if (fail) gate.reject(new Error('network')); else gate.resolve(); await operation; });
    assert.equal(h.control().props.refreshing, false);
  } finally { h.dispose(); }
});

test('REF02 blur/conta/seção invalida indicador antigo e permite nova leitura isolada', { skip }, async () => {
  const h = rig(), old = deferred(), next = deferred(); let first, second;
  h.work(() => old.promise); await h.mount();
  try {
    await h.act(async () => { first = h.control().props.onRefresh(); });
    await h.update(null); assert.equal(h.control(), undefined);
    h.work(() => next.promise); await h.update('user-B:station-B');
    await h.act(async () => { second = h.control().props.onRefresh(); });
    await h.act(async () => { old.resolve(); await first; });
    assert.equal(h.control().props.refreshing, true);
    await h.act(async () => { next.resolve(); await second; });
    assert.equal(h.control().props.refreshing, false);
    await h.update('user-B:station-B', false); await h.pull();
    assert.equal(h.reads(), 2, 'ação bloqueada não inicia leitura');
  } finally { h.dispose(); }
});

test('REF02 R1 gesto capturado consulta bloqueio atual antes de iniciar indicador e volta após liberação', { skip }, async () => {
  const h = rig(), gate = deferred(); let operation;
  h.work(() => gate.promise); await h.mount();
  const captured = h.control().props.onRefresh;
  try {
    await h.update('user-A:event-A', false);
    await h.act(async () => { assert.equal(await captured(), false); });
    assert.equal(h.reads(), 0);
    assert.equal(h.control().props.refreshing, false);
    await h.update('user-A:event-A', true);
    await h.act(async () => { operation = captured(); });
    assert.equal(h.reads(), 1);
    assert.equal(h.control().props.refreshing, true);
    await h.act(async () => { assert.equal(await captured(), false); });
    assert.equal(h.reads(), 1);
    await h.act(async () => { gate.resolve(); assert.equal(await operation, true); });
    assert.equal(h.control().props.refreshing, false);
  } finally { await h.act(async () => { gate.resolve(); await operation; }); h.dispose(); }
});
