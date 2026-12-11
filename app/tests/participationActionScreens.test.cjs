const assert = require('node:assert/strict');
const test = require('node:test');
const {
  loadModule, nodes, textOf, createParticipantUiStubs, createParticipantThemeStub,
} = require('./helpers/questionnaireHarness.cjs');

const ID = '22222222-2222-4222-8222-222222222222';
const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const EVENT = '11111111-1111-4111-8111-111111111111';
const item = { participationId: ID, event: { id: EVENT, name: 'Arena' }, status: 'finished',
  joinedAt: '2026-11-08T10:00:00.000000Z', arenaEnteredAt: '2026-11-08T10:01:00.000000Z',
  finishedAt: '2026-11-08T11:00:00.000000Z', finishReason: 'voluntary', completedServicesCount: 1,
  evaluation: { eligible: true, submitted: false, pending: true } };
const native = { Pressable: 'Pressable', FlatList: 'FlatList', ScrollView: 'ScrollView',
  Text: 'Text', View: 'View', ActivityIndicator: 'ActivityIndicator',
  StyleSheet: { create: value => value } };
const nav = calls => ({ navigate: (...args) => calls.push(args) });
const button = (tree, label) => nodes(tree).find(node => node.type === 'Pressable' && textOf(node) === label);

test('histórico agrupa pelo mês da entrada na Arena com fallback para ingresso e preserva avaliação/navegação', () => {
  const calls = [];
  const later = { ...item, participationId: '33333333-3333-4333-8333-333333333333',
    joinedAt: '2026-11-30T23:50:00.000000Z', arenaEnteredAt: '2026-12-01T00:10:00.000000Z' };
  const earlier = { ...item, participationId: '44444444-4444-4444-8444-444444444444',
    joinedAt: '2026-11-01T10:00:00.000000Z', arenaEnteredAt: null };
  const screen = loadModule('screens/participation/ParticipationsRealScreen.js', name => {
    if (name === 'react') return {
      useContext: () => ({ isAuthenticated: true, user: { id: USER }, httpClient: {}, getSessionEpoch: () => 1 }),
      useRef: value => ({ current: value }), useState: () => [{ items: [later, item, earlier], nextCursor: 'page-2',
        status: 'ready', loadingMore: false, error: null }, () => {}], useCallback: fn => fn,
    };
    if (name === '@react-navigation/native') return { useFocusEffect: () => {} };
    if (name === 'react-native') return native;
    if (name === 'expo-status-bar') return { StatusBar: 'StatusBar' };
    if (name === '../../components/ui') return createParticipantUiStubs();
    if (name === '../../theme') return createParticipantThemeStub();
    if (name === '../../components/ParticipationCard') return { __esModule: true, default: 'ParticipationCard' };
    if (name === '../../components/ScreenContainer') return { __esModule: true, default: 'ScreenContainer' };
    if (name === '../../context/AuthContext') return { AuthContext: {} };
    if (name === '../../utils/evaluation') return {
      EVALUATION_SITUATIONS: { PENDING: 'pending' },
      getEvaluationSituation: value => value.evaluation.pending ? 'pending' : 'evaluated',
      getPendingEvaluationParticipations: values => values.filter(value => value.evaluation.pending),
    };
    if (name === '../../services/participationHistoryService') return {
      toParticipationCardItem: value => ({ ...value, id: value.participationId }),
    };
    return require(name);
  }).exports.default;
  const tree = screen({ navigation: nav(calls) });
  const list = nodes(tree).find(node => node.type === 'FlatList');
  assert.deepEqual(Array.from(list.props.data, row => list.props.keyExtractor(row)), [later.participationId, ID, earlier.participationId]);
  const [decemberRow, pendingRow, sameMonthRow] = Array.from(list.props.data, (item, index) => list.props.renderItem({ item, index }));
  assert.match(textOf(decemberRow), /Dezembro de 2026/);
  assert.doesNotMatch(textOf(decemberRow), /Novembro de 2026/);
  assert.match(textOf(pendingRow), /Novembro de 2026/);
  assert.doesNotMatch(textOf(sameMonthRow), /Novembro de 2026/);
  const decemberCard = nodes(decemberRow).find(node => node.type === 'ParticipationCard');
  assert.equal(decemberCard.props.participation.arenaEnteredAt, later.arenaEnteredAt);
  assert.equal(decemberCard.props.participation.joinedAt, later.joinedAt);
  assert.ok(button(list.props.ListFooterComponent, 'Carregar mais'));
  button(pendingRow, 'Avaliar evento').props.onPress();
  assert.equal(calls[0][0], 'RealEvaluation');
  assert.equal(calls[0][1].participationId, ID);
  assert.equal(calls[0][1].historyItem, item);
  const evaluatedRow = list.props.renderItem({ item: { ...item, id: ID,
    evaluation: { eligible: true, submitted: true, pending: false } }, index: 1 });
  assert.equal(button(evaluatedRow, 'Avaliar evento'), undefined);
});

test('detalhes reais oferecem avaliação pendente e bloqueiam a já enviada', () => {
  const calls = [];
  const screen = loadModule('screens/participation/ParticipationRealDetailsScreen.js', name => {
    if (name === '../../services/participationActionService') return { defaultParticipationActionStorage: { get: async () => null } };
    if (name === 'react') return {
      useContext: () => ({ isAuthenticated: true, user: { id: USER }, httpClient: {}, getSessionEpoch: () => 1 }),
      useEffect: () => {}, useState: initial => [initial, () => {}],
    };
    if (name === 'react-native') return native;
    if (name === 'expo-status-bar') return { StatusBar: 'StatusBar' };
    if (name === '../../components/ui') return createParticipantUiStubs();
    if (name === '../../theme') return createParticipantThemeStub();
    if (name === '../../components/ScreenContainer') return { __esModule: true, default: 'ScreenContainer' };
    if (name === '../../context/AuthContext') return { AuthContext: {} };
    if (name === '../../services/participationHistoryService') return { validateHistoryItem: () => true };
    if (name === '../../utils/participation') return { formatStayDuration: () => '59 minutos' };
    return require(name);
  }).exports.default;
  const pending = screen({ route: { params: { historyItem: item, participationId: ID } }, navigation: nav(calls) });
  button(pending, 'Avaliar evento').props.onPress();
  assert.equal(calls[0][0], 'RealEvaluation');
  const submitted = screen({ route: { params: { historyItem: { ...item,
    evaluation: { eligible: true, submitted: true, pending: false } }, participationId: ID } }, navigation: nav(calls) });
  assert.equal(button(submitted, 'Avaliar evento'), undefined);
});

test('Arena real exige confirmação e bloqueia duas finalizações simultâneas', async t => {
  let releaseFinish;
  const h = await realArenaExitHarness(t, async () => null, () => new Promise(resolve => { releaseFinish = resolve; }));
  try {
    assert.deepEqual(h.events, []);
    assert.ok(h.modal());
    assert.deepEqual(h.modal().findAllByType('Pressable').map(n => n.props.children), ['Continuar na Arena', 'Sair da Arena']);
    const first = h.confirm(), second = h.repeatConfirm();
    assert.deepEqual(h.events, ['finish']);
    releaseFinish();
    await Promise.all([first, second]);
    assert.deepEqual(h.events, ['finish', 'lookup', 'refresh']);
  } finally { await h.dispose(); }
});

async function realArenaExitHarness(t, lookup, waitForFinish = async () => {}) {
  const { React, Renderer } = require('./helpers/visualR01Harness.cjs');
  const events = [];
  const arena = { experiences: [], currentQueueEntry: null, pendingIntent: null };
  let epoch = 1, blur = () => {}, tree;
  const auth = { isAuthenticated: true, user: { id: USER }, httpClient: {}, getSessionEpoch: () => epoch };
  const ui = Object.fromEntries(['AuthBackground', 'Card', 'LineIcon', 'Badge'].map(name => [name,
    ({ children, ...props }) => React.createElement(name, props, children)]));
  ui.Button = ({ title, onPress, disabled }) => React.createElement('Pressable', { onPress: disabled ? undefined : onPress, disabled }, title);
  const loaded = loadModule('screens/arena/RealArenaScreen.js', name => {
    if (name === 'react') return React;
    if (name === '@react-navigation/native') return { useFocusEffect: callback => React.useEffect(() => {
      const cleanup = callback(); blur = cleanup; return cleanup;
    }, [callback]) };
    if (name === 'expo-crypto') return { randomUUID: () => '33333333-3333-4333-8333-333333333333' };
    if (name === 'react-native') return { ...native, Modal: 'Modal', Image: 'Image' };
    if (name === 'expo-status-bar') return { StatusBar: 'StatusBar' };
    if (name === '../../components/ui') return ui;
    if (name === '../../theme') return createParticipantThemeStub();
    if (name === '../../context/AuthContext') return { useAuth: () => auth };
    if (name === '../../services/arenaQueueService') return {
      createArenaQueueCoordinator: () => ({ read: async () => arena }), describeArenaError: () => 'erro',
    };
    if (name === '../../services/arenaQueueIntentStorage') return { defaultArenaQueueIntentStorage: {} };
    if (name === '../../services/participationActionService') return {
      createParticipationActionCoordinator: ({ isCurrent }) => ({ finish: async () => {
        events.push('finish');
        await waitForFinish();
        if (!isCurrent()) throw new Error('sessão alterada');
      } }),
      describeParticipationActionError: () => 'erro',
    };
    if (name === '../../services/participationHistoryService') return {
      fetchCurrentArenaEventName: async () => 'Arena',
      fetchPendingEvaluationHistoryItem: async (...args) => { events.push('lookup'); return lookup(...args); },
    };
    return require(name);
  });
  loaded.context.setInterval = () => 1;
  loaded.context.clearInterval = () => {};
  await Renderer.act(async () => { tree = Renderer.create(React.createElement(loaded.exports.default, {
    participation: { id: ID, eventId: EVENT }, refreshParticipation: async () => { events.push('refresh'); },
    onOpenEvaluation: value => { events.push(value); },
  })); });
  await Renderer.act(async () => tree.root.findAllByType('Pressable').find(n => n.props.children === 'Sair da Arena').props.onPress());
  let disposed = false;
  const dispose = async () => { if (!disposed) { disposed = true; await Renderer.act(async () => tree.unmount()); } };
  t.after(dispose);
  const modal = () => tree.root.findByType('Modal');
  const confirm = modal().findAllByType('Pressable').find(n => n.props.children === 'Sair da Arena').props.onPress;
  return { events, modal, repeatConfirm: confirm, confirm: () => Renderer.act(async () => confirm()),
    blur: () => { blur(); }, changeSession: () => { epoch += 1; },
    dispose };
}

test('saída real abre uma vez o item pendente e atualiza a participação', async t => {
  const h = await realArenaExitHarness(t, async () => item);
  await h.confirm();
  await h.confirm();
  assert.deepEqual(h.events, ['finish', 'lookup', item, 'refresh']);
});

test('falha ou ausência de avaliação após saída atualiza sem repetir finish', async t => {
  for (const lookup of [async () => null, async t => { throw new Error('rede'); }]) {
    const h = await realArenaExitHarness(t, lookup);
    await h.confirm();
    await h.confirm();
    assert.deepEqual(h.events, ['finish', 'lookup', 'refresh']);
  }
});

test('item de histórico de outro evento não abre avaliação', async t => {
  const h = await realArenaExitHarness(t, async () => ({ ...item, event: { ...item.event, id: USER } }));
  await h.confirm();
  assert.deepEqual(h.events, ['finish', 'lookup', 'refresh']);
});

test('avaliar mais tarde na rota real retorna à tela anterior', () => {
  let backs = 0;
  const screen = loadModule('screens/participation/RealEvaluationScreen.js', name => {
    if (name === 'react') return {
      useCallback: fn => fn, useContext: () => ({ refreshParticipation: async () => {} }),
      useEffect: () => {}, useMemo: factory => factory(), useRef: value => ({ current: value }),
      useState: initial => [initial, () => {}],
    };
    if (name === 'react-native') return native;
    if (name === 'expo-status-bar') return { StatusBar: 'StatusBar' };
    if (name === 'expo-crypto') return { randomUUID: () => '33333333-3333-4333-8333-333333333333' };
    if (name === '../../components/ui') return createParticipantUiStubs();
    if (name === '../../theme') return createParticipantThemeStub();
    if (name === '../../context/AuthContext') return { useAuth: () => ({
      isAuthenticated: true, user: { id: USER }, httpClient: {}, getSessionEpoch: () => 1,
    }) };
    if (name === '../../context/ParticipationContext') return { ParticipationContext: {} };
    if (name === '../../services/participationActionService') return {
      createParticipationActionCoordinator: () => ({}), describeParticipationActionError: () => 'erro',
    };
    if (name === '../../services/participationHistoryService') return { validateHistoryItem: () => true };
    if (name === './EvaluationScreen') return { __esModule: true, default: 'EvaluationScreen' };
    return require(name);
  }).exports.default;
  const tree = screen({ navigation: { goBack: () => { backs += 1; } }, route: { params: { participationId: ID, historyItem: item } } });
  assert.equal(tree.type, 'EvaluationScreen');
  tree.props.onLater();
  assert.equal(backs, 1);
});

test('perda de foco durante consulta impede navegação e ainda atualiza a sessão original', async t => {
  let release;
  const h = await realArenaExitHarness(t, () => new Promise(resolve => { release = resolve; }));
  const result = h.confirm();
  await new Promise(resolve => setImmediate(resolve));
  h.blur();
  release(item);
  await result;
  assert.deepEqual(h.events, ['finish', 'lookup', 'refresh']);
});

test('troca de sessão durante consulta descarta navegação e atualização tardia', async t => {
  let release;
  const h = await realArenaExitHarness(t, () => new Promise(resolve => { release = resolve; }));
  const result = h.confirm();
  await new Promise(resolve => setImmediate(resolve));
  h.changeSession();
  release(item);
  await result;
  assert.deepEqual(h.events, ['finish', 'lookup']);
});

test('saída confirmada após perder foco atualiza participação sem abrir avaliação', async t => {
  let releaseFinish;
  const h = await realArenaExitHarness(t, async () => item, () => new Promise(resolve => { releaseFinish = resolve; }));
  const result = h.confirm();
  h.blur();
  releaseFinish();
  await result;
  assert.deepEqual(h.events, ['finish', 'refresh']);
});

test('troca de sessão durante finish descarta o resultado tardio', async t => {
  let releaseFinish;
  const h = await realArenaExitHarness(t, async () => item, () => new Promise(resolve => { releaseFinish = resolve; }));
  const result = h.confirm();
  h.changeSession();
  releaseFinish();
  await result;
  assert.deepEqual(h.events, ['finish']);
});
