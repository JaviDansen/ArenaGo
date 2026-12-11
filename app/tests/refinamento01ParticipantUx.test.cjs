const assert = require('node:assert/strict');
const test = require('node:test');
const { createHarness, loadModule, nodes, textOf, createParticipantUiStubs, createParticipantThemeStub } = require('./helpers/questionnaireHarness.cjs');

const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PID = '22222222-2222-4222-8222-222222222222';
const EVAL = '33333333-3333-4333-8333-333333333333';
const EVENT = '11111111-1111-4111-8111-111111111111';
const flush = () => new Promise(resolve => setImmediate(resolve));
const auth = client => ({ isAuthenticated: true, user: { id: USER }, httpClient: client, getSessionEpoch: () => 1 });
const history = {
  participationId: PID, event: { id: EVENT, name: 'Encontro ArenaGO' }, status: 'finished',
  joinedAt: '2026-12-05T10:00:00Z', arenaEnteredAt: '2026-12-05T10:05:00Z', finishedAt: '2026-12-05T12:00:00Z',
  finishReason: 'voluntary', completedServicesCount: 2, evaluation: { eligible: true, submitted: false, pending: true },
};

test('REF01 detalhes priorizam experiências/avaliação e preservam ocorrências repetidas', async () => {
  const services = ['44444444-4444-4444-8444-444444444444', '55555555-5555-4555-8555-555555555555'].map((id, index) => ({
    id, experienceId: EVENT, stationId: EVAL, experienceName: 'Simulador', stationLabel: `Estação ${index + 1}`,
    calledAt: '2026-12-05T10:10:00Z', completedAt: '2026-12-05T10:20:00Z',
  }));
  const h = createHarness('screens/participation/ParticipationRealDetailsScreen.js', {
    props: { route: { params: { participationId: PID, historyItem: history } } },
    authContext: auth({ get: async path => path.startsWith('/participations/history')
      ? { items: [history], nextCursor: null } : { participationId: PID, items: services } }),
  });
  try {
    await h.actAsync(flush);
    const texts = h.nodes.filter(n => n.type === 'Text').map(textOf);
    assert.ok(texts.indexOf(history.event.name) < texts.indexOf('Permanência'));
    assert.ok(texts.indexOf('Permanência') < texts.indexOf('Experiências concluídas'));
    assert.ok(texts.indexOf('Experiências concluídas') < texts.indexOf('Sua avaliação'));
    assert.ok(texts.indexOf('Sua avaliação') < texts.indexOf('Informações da participação'));
    for (const service of services) {
      const row = h.nodes.find(n => n.type === 'View' && n.props.testID === `completed-service-${service.id}`);
      assert.ok(row); assert.match(textOf(row), /Simulador/); assert.ok(textOf(row).includes(service.stationLabel));
    }
    const chronology = h.nodes.find(n => n.props.testID === 'participation-chronology' && n.type === 'View');
    assert.ok(chronology);
    const chronologyText = nodes(chronology).filter(n => n.type === 'Text').map(textOf).join('\n');
    for (const [label, value] of [['Ingresso', history.joinedAt], ['Entrada na Arena', history.arenaEnteredAt], ['Saída', history.finishedAt]]) {
      const row = nodes(chronology).find(n => typeof n.type === 'function' && n.props.label === label);
      assert.ok(row, `linha de cronologia: ${label}`);
      const renderedText = nodes(row).filter(n => n.type === 'Text').map(textOf);
      assert.ok(renderedText.includes(label));
      assert.ok(renderedText.includes(new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })));
    }
    assert.equal((chronologyText.match(/2026/g) ?? []).length, 1);
  } finally { h.unmount(); }
});

test('REF01 cronologia compacta mantém datas diferentes e registros ausentes/inválidos', () => {
  const { chronologyPresentation, dateText } = loadModule('screens/participation/ParticipationRealDetailsScreen.js', name => {
    if (name === 'react') return {};
    if (name === 'react-native') return { StyleSheet: { create: value => value } };
    if (name === 'expo-status-bar') return {};
    if (name === '../../components/ui') return {};
    if (name === '../../context/AuthContext') return {};
    if (name === '../../theme') return createParticipantThemeStub();
    if (name.startsWith('../../services/') || name === '../../utils/participation') return {};
    return require(name);
  }).exports;
  const differentDays = ['2026-12-04T12:00:00Z', '2026-12-05T12:00:00Z', null];
  const result = chronologyPresentation(differentDays);
  assert.equal(result.date, null);
  assert.deepEqual(Array.from(result.values), differentDays.map(dateText));
  assert.equal(chronologyPresentation([history.joinedAt, null]).values[1], 'Não registrado');
  assert.equal(chronologyPresentation(['inválido', history.joinedAt]).values[0], 'Registro inválido');
});

for (const full of [true, false]) {
  test(`REF01 editor reutiliza cinco estrelas horizontais e respeita janela oficial: edição completa=${full}`, async () => {
    const comment = full ? '  Excelente\nexperiência  ' : null;
    const h = createHarness('screens/participation/RealEvaluationEditScreen.js', {
      props: { route: { params: { participationId: PID } } }, authContext: auth({ get: async () => ({ evaluation: {
        id: EVAL, participationId: PID, rating: 4, comment, editableUntilAt: '2026-12-08T12:00:00Z',
        commentAddUntilAt: '2026-12-10T12:00:00Z', permissions: { canEditRating: full, canEditComment: true, canAddFirstComment: !full },
      } }) }),
    });
    try {
      await h.actAsync(flush);
      const group = h.nodes.find(n => n.type === 'View' && n.props.accessibilityRole === 'radiogroup');
      assert.equal(group.props.style.flexDirection, 'row'); assert.equal(group.props.style.flexWrap, undefined);
      const stars = nodes(group).filter(n => n.type === 'Pressable');
      assert.equal(stars.length, 5);
      assert.deepEqual(stars.map(n => n.props.accessibilityState.selected), [false, false, false, true, false]);
      assert.ok(stars.every(n => n.props.disabled === !full));
      const field = h.nodes.find(n => n.type === 'TextInput' && n.props.testID === 'evaluation-edit-comment');
      assert.equal(field.props.value, comment ?? ''); assert.equal(field.props.multiline, true);
      assert.ok(h.nodes.some(n => n.type === 'Text' && textOf(n) === `${Array.from(comment ?? '').length}/2000 caracteres`));
      const deadline = full ? '08/12/2026' : '10/12/2026';
      assert.ok(h.nodes.some(n => n.type === 'Text' && textOf(n).includes(deadline)));
      assert.ok(h.nodes.some(n => n.type === 'Pressable' && n.props.accessibilityLabel === 'Salvar alterações'));
      assert.ok(!h.nodes.some(n => n.type === 'Pressable' && n.props.accessibilityLabel === 'Atualizar avaliação'));
    } finally { h.unmount(); }
  });
}

test('REF01 modal compartilhado apresenta ação segura primeiro e voltar não confirma', () => {
  const ui = createParticipantUiStubs(); let accepted = 0, canceled = 0;
  const Dialog = loadModule('components/ui/ParticipantDialog.js', name => {
    if (name === 'react-native') return { Modal: 'Modal', ScrollView: 'ScrollView', Text: 'Text', View: 'View', StyleSheet: { create: value => value } };
    if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
    if (name === '../../theme') return createParticipantThemeStub();
    if (['./Button', './Card', './LineIcon'].includes(name)) return { __esModule: true, default: ui[name.slice(2)] };
    return require(name);
  }).exports.default;
  const tree = Dialog({ title: 'Sair?', message: 'Consequência explícita', icon: 'door', action: 'Confirmar saída',
    cancelLabel: 'Continuar', onConfirm: () => accepted++, onCancel: () => canceled++ });
  assert.equal(tree.type, 'Modal');
  assert.equal(nodes(tree).find(n => n.type === 'SafeAreaView').props.style.flex, 1);
  const buttons = nodes(tree).filter(n => n.type === 'Pressable');
  assert.deepEqual(buttons.map(textOf), ['Continuar', 'Confirmar saída']);
  assert.equal(buttons[1].props.variant, 'dangerOutline');
  tree.props.onRequestClose(); buttons[0].props.onPress();
  assert.equal(accepted, 0); assert.equal(canceled, 2);
  buttons[1].props.onPress(); assert.equal(accepted, 1);
});

test('REF01 espera externa confirma em Modal e permite continuar sem POST', async () => {
  const { createExternalRig } = require('./helpers/externalQueueR01Harness.cjs');
  const { Renderer } = require('./helpers/visualR01Harness.cjs'); let posts = 0;
  const rig = await createExternalRig({ cancellationService: {
    createParticipationActionCoordinator: () => ({ cancel: async () => { posts++; } }),
  } });
  const button = title => rig.tree.root.findAllByType('Pressable').find(n => n.props.children === title);
  try {
    await Renderer.act(async () => button('Sair da espera de entrada').props.onPress());
    assert.equal(rig.tree.root.findAllByType('Modal').length, 1); assert.equal(posts, 0);
    await Renderer.act(async () => button('Continuar aguardando').props.onPress());
    assert.equal(rig.tree.root.findAllByType('Modal').length, 0); assert.equal(posts, 0);
  } finally { await rig.dispose(); }
});
