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
    await h.update(null);
    assert.equal(h.control().props.enabled, false);
    assert.equal(h.control().props.refreshing, false);
    await h.act(async () => { assert.equal(await h.control().props.onRefresh(), false); });
    assert.equal(h.reads(), 1, 'sem escopo, controle presente recusa o gesto');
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

// R4: follows RN 0.88.1 ScrollView.js 1927–1964. Android adds a parent;
// iOS keeps NativeScrollView and inserts the control before its content.
// A host-string ScrollView alone cannot exercise descendant reconciliation.
for (const platform of ['android', 'ios']) test(`REF02 R4 ${platform}: registro descendente preserva montagem, store e estado`, { skip }, async () => {
  const { React, Renderer, jsx } = deps;
  const { loadModule } = require('./helpers/questionnaireHarness.cjs');
  const { useStaffPullToRefresh } = loadModule('screens/staff/components/StaffLiveScreen.js', name => {
    if (name === 'react') return React;
    if (name === 'react/jsx-runtime') return jsx;
    throw new Error(`Dependência inesperada: ${name}`);
  }, [], "export { useStaffPullToRefresh } from './StaffRefreshContext';").exports;
  const observations = [], counts = { mounts: 0, unmounts: 0, stores: 0, initialReads: 0, renders: 0, refreshReads: 0 };
  function ScrollView({ refreshControl, children }) {
    observations.push(refreshControl?.props.enabled ?? null);
    const content = React.createElement('NativeScrollContentView', null, children);
    if (refreshControl != null) {
      if (platform === 'android') return React.cloneElement(refreshControl, {},
        React.createElement('NativeScrollView', null, content));
      return React.createElement('NativeScrollView', null, refreshControl, content);
    }
    return React.createElement('NativeScrollView', null, content);
  }
  const native = { StyleSheet: { create: value => value }, View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView };
  const Shell = loadStaffLiveScreen(React, jsx, native, { AdminIcon: 'Icon', liveColors: { background: '#090412', accent: '#b960f5', text: '#fff' } });
  let pane, tree, focused = true, section = 'panel', identity = 'A', busy = false;
  let work = async () => {}, oldOperation, nextOperation;
  const old = deferred(), next = deferred();
  function Panel() {
    if (++counts.renders > 80) throw new Error('R4 safety cap: repeated descendant renders');
    const store = React.useRef(null);
    if (!store.current) { counts.stores++; store.current = {}; }
    const [context, setContext] = React.useState(null);
    const [marker, setMarker] = React.useState(0);
    React.useEffect(() => {
      counts.mounts++;
      // Same lifecycle as the dashboard: initially no context, then install it
      // and initiate the three initial reads. No refresh props on the shell.
      counts.initialReads += 3;
      setContext('ready');
      return () => { counts.unmounts++; };
    }, []);
    useStaffPullToRefresh(() => { counts.refreshReads++; return work(); },
      focused && section === 'panel' && context ? identity : null, () => !busy);
    pane = { store: store.current, marker, setMarker };
    return React.createElement('Text', null, `marker:${marker}`);
  }
  const element = () => React.createElement(Shell, { actionLabel: 'Voltar', onAction() {} }, React.createElement(Panel));
  const control = () => tree.root.findByType(ScrollView).props.refreshControl;
  const update = async () => { await Renderer.act(async () => { tree.update(element()); }); };
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    await Renderer.act(async () => { tree = Renderer.create(element()); });
    assert.equal(observations[0], false, 'controle existe antes da instalação do contexto');
    assert.equal(control().props.enabled, true);
    const firstStore = pane.store;
    await Renderer.act(async () => { pane.setMarker(7); });
    assert.equal(pane.marker, 7);
    section = 'entry'; await update();
    assert.equal(control().props.enabled, false);
    await Renderer.act(async () => { assert.equal(await control().props.onRefresh(), false); });
    section = 'panel'; focused = false; await update();
    assert.equal(control().props.enabled, false);
    await Renderer.act(async () => { assert.equal(await control().props.onRefresh(), false); });
    focused = true; await update();
    const captured = control().props.onRefresh;
    busy = true; await update();
    await Renderer.act(async () => { assert.equal(await captured(), false); });
    assert.equal(counts.refreshReads, 0, 'POST crítico não aceita leitura nem gesto capturado');
    busy = false; work = () => old.promise; await update();
    await Renderer.act(async () => { oldOperation = control().props.onRefresh(); });
    assert.equal(control().props.refreshing, true);
    await Renderer.act(async () => { assert.equal(await control().props.onRefresh(), false); });
    assert.equal(counts.refreshReads, 1);
    identity = 'B'; work = () => next.promise; await update();
    assert.equal(control().props.refreshing, false);
    await Renderer.act(async () => { nextOperation = control().props.onRefresh(); });
    await Renderer.act(async () => { old.resolve(); await oldOperation; });
    assert.equal(control().props.refreshing, true, 'resposta antiga não encerra o indicador atual');
    await Renderer.act(async () => { next.reject(new Error('network')); await nextOperation; });
    assert.equal(control().props.refreshing, false);
    work = async () => {}; await update();
    await Renderer.act(async () => { assert.equal(await control().props.onRefresh(), true); });
    assert.equal(control().props.refreshing, false);
    assert.equal(counts.refreshReads, 3, 'duas tentativas isoladas e uma recuperação; nenhum gesto duplicado');
    assert.equal(pane.store, firstStore);
    assert.equal(pane.marker, 7);
    assert.equal(counts.mounts, 1);
    assert.equal(counts.unmounts, 0);
    assert.equal(counts.stores, 1);
    assert.equal(counts.initialReads, 3);
    assert.ok(observations.includes(false) && observations.includes(true));
    assert.equal(observations.includes(null), false, 'controle nunca é removido fisicamente');
  } finally {
    await Renderer.act(async () => { old.resolve(); next.resolve(); await oldOperation; await nextOperation; });
    if (tree) await Renderer.act(async () => { tree.unmount(); });
  }
  assert.equal(counts.unmounts, 1, 'único cleanup é o encerramento da árvore');
});