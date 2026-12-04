// PARTICIPANTE-02 — Bloco A: catálogo real (estações e atendimentos concluídos) e correção G1.
// Somente apresentação/parse: tudo o que é exibido vem do servidor; ausência de campo não vira zero.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule, createParticipantUiStubs, createParticipantThemeStub, nodes, textOf } = require('./helpers/questionnaireHarness.cjs');

const service = loadModule('services/arenaQueueService.js', () => ({})).exports;
const presentation = loadModule('utils/arenaQueuePresentation.js', require).exports;

const USER = '20000000-0000-4000-8000-000000000001';
const EVENT = 'e10da075-c6cb-4fd6-ba97-7b52403ebff8';
const PARTICIPATION = 'c79b25f1-b171-487f-9fee-a24d184054b5';
const EXP_A = '60000000-0000-4000-8000-00000000000a';
const EXP_B = '60000000-0000-4000-8000-00000000000b';
const ST_A = '70000000-0000-4000-8000-00000000000a';
const ST_B = '70000000-0000-4000-8000-00000000000b';
const ST_C = '70000000-0000-4000-8000-00000000000c';
const OBSERVED = '2026-12-03T18:30:00.000Z';
// Objetos do módulo vêm de outro realm (vm): normalizar antes de deepEqual estrito.
const plain = (value) => JSON.parse(JSON.stringify(value));

const catalogBody = (overrides = {}) => ({
  eventId: EVENT, observedAt: OBSERVED, acceptingNewQueueEntries: true,
  experiences: [
    { id: EXP_A, name: 'Just Dance', iconKey: null, waitingCount: 2, acceptingNewQueueEntries: true, completedCount: 8, personalCompletedCount: 2,
      stations: [{ id: ST_A, label: 'Estação A', available: true, completedCount: 5 },
        { id: ST_B, label: 'Estação B', available: false, completedCount: 3 }] },
    { id: EXP_B, name: 'VR', iconKey: null, waitingCount: 0, acceptingNewQueueEntries: false, completedCount: 0, personalCompletedCount: 0, stations: [] },
  ],
  ...overrides,
});
const withExperience = (index, patch) => {
  const body = catalogBody();
  body.experiences[index] = { ...body.experiences[index], ...patch };
  return body;
};

// ---------------------------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------------------------

test('P02-A parser preserva observedAt, estações, disponibilidade e totais reais', () => {
  const parsed = service.parseArenaExperiences(catalogBody(), EVENT);
  assert.equal(parsed.observedAt, OBSERVED);
  assert.equal(parsed.acceptingNewQueueEntries, true);
  assert.deepEqual(plain(parsed.experiences), [
    { id: EXP_A, name: 'Just Dance', iconKey: null, waitingCount: 2, acceptingNewQueueEntries: true, completedCount: 8, personalCompletedCount: 2,
      stations: [{ id: ST_A, label: 'Estação A', available: true, completedCount: 5 },
        { id: ST_B, label: 'Estação B', available: false, completedCount: 3 }] },
    { id: EXP_B, name: 'VR', iconKey: null, waitingCount: 0, acceptingNewQueueEntries: false, completedCount: 0, personalCompletedCount: 0, stations: [] },
  ]);
});

test('P02-A campo ausente (backend anterior) vira null, nunca zero', () => {
  const body = catalogBody();
  delete body.observedAt;
  for (const experience of body.experiences) {
    delete experience.completedCount;
    for (const station of experience.stations) delete station.completedCount;
  }
  delete body.experiences[1].stations;
  const parsed = service.parseArenaExperiences(body, EVENT);
  assert.equal(parsed.observedAt, null);
  assert.equal(parsed.experiences[0].completedCount, null);
  assert.deepEqual(plain(parsed.experiences[0].stations.map((s) => s.completedCount)), [null, null]);
  assert.equal(parsed.experiences[1].completedCount, null);
  assert.equal(parsed.experiences[1].stations, null, 'estações ausentes não viram lista vazia');
});

test('P02-A zero é legítimo e experiência sem estação com total zero é coerente', () => {
  const parsed = service.parseArenaExperiences(withExperience(0, { completedCount: 0,
    stations: [{ id: ST_A, label: 'Estação A', available: true, completedCount: 0 }] }), EVENT);
  assert.equal(parsed.experiences[0].completedCount, 0);
  assert.equal(parsed.experiences[0].stations[0].completedCount, 0);
  assert.equal(parsed.experiences[1].completedCount, 0);
  assert.deepEqual(plain(parsed.experiences[1].stations), []);
});

test('P02-A soma incoerente ou estação sem contagem oculta as métricas daquela experiência', () => {
  for (const patch of [
    { completedCount: 9 },
    { completedCount: 8, stations: [{ id: ST_A, label: 'Estação A', available: true, completedCount: 5 },
      { id: ST_B, label: 'Estação B', available: false }] },
    { completedCount: undefined },
    { completedCount: 1, stations: [] },
  ]) {
    const parsed = service.parseArenaExperiences(withExperience(0, patch), EVENT);
    assert.equal(parsed.experiences[0].completedCount, null, JSON.stringify(patch));
    assert.ok(parsed.experiences[0].stations.every((s) => s.completedCount === null));
    assert.equal(parsed.experiences[1].completedCount, 0, 'outra experiência coerente não é afetada');
  }
});

test('P02-A dados malformados são rejeitados sem fabricar resultado', () => {
  const invalidCases = [
    withExperience(0, { completedCount: -1 }),
    withExperience(0, { completedCount: 1.5 }),
    withExperience(0, { completedCount: '8' }),
    withExperience(0, { completedCount: null }),
    withExperience(0, { completedCount: Number.MAX_SAFE_INTEGER + 1 }),
    withExperience(0, { stations: 'Estação A' }),
    withExperience(0, { stations: [{ id: 'nao-uuid', label: 'Estação A', available: true, completedCount: 0 }] }),
    withExperience(0, { stations: [{ id: ST_A, label: '  ', available: true, completedCount: 0 }] }),
    withExperience(0, { stations: [{ id: ST_A, label: 'Estação A', available: 'sim', completedCount: 0 }] }),
    withExperience(0, { stations: [{ id: ST_A, label: 'Estação A', available: true, completedCount: -2 }] }),
    withExperience(0, { stations: [{ id: ST_A, label: 'A', available: true, completedCount: 1 },
      { id: ST_A, label: 'B', available: true, completedCount: 1 }] }),
    withExperience(1, { stations: [{ id: ST_A, label: 'Duplicada em outra experiência', available: true, completedCount: 0 }] }),
    catalogBody({ observedAt: 'ontem' }),
    catalogBody({ observedAt: 123 }),
  ];
  for (const body of invalidCases) {
    assert.throws(() => service.parseArenaExperiences(body, EVENT), /inválid/, JSON.stringify(body).slice(0, 120));
  }
});

test('P02-A chamada própria preserva o ID da estação, além do nome e da sessão', () => {
  const entry = service.parseArenaQueue({ participationId: PARTICIPATION, currentQueueEntry: {
    id: '50000000-0000-4000-8000-000000000004', experienceId: EXP_A, experienceName: 'Just Dance', status: 'called',
    serviceSession: { id: '80000000-0000-4000-8000-000000000001', status: 'pending', station: { id: ST_A, label: 'Estação A' } },
  } }, PARTICIPATION);
  assert.equal(entry.stationId, ST_A);
  assert.equal(entry.stationLabel, 'Estação A');
  assert.equal(entry.serviceSessionId, '80000000-0000-4000-8000-000000000001');
  const waiting = service.parseArenaQueue({ participationId: PARTICIPATION, currentQueueEntry: {
    id: '50000000-0000-4000-8000-000000000004', experienceId: EXP_A, experienceName: 'Just Dance', status: 'waiting', position: 3,
  } }, PARTICIPATION);
  assert.equal(waiting.stationId, null);
  assert.equal(waiting.position, 3);
});

// ---------------------------------------------------------------------------------------------
// Formatadores
// ---------------------------------------------------------------------------------------------

test('P02-A textos: concluídos do evento, disponibilidade configurada e resumo compacto', () => {
  assert.equal(presentation.formatCompletedCount(0), '0 atendimentos concluídos');
  assert.equal(presentation.formatCompletedCount(1), '1 atendimento concluído');
  assert.equal(presentation.formatCompletedCount(8), '8 atendimentos concluídos');
  for (const value of [null, undefined, -1, 1.5, '3']) assert.equal(presentation.formatCompletedCount(value), null);
  assert.equal(presentation.formatStationLine({ label: 'Estação A', available: true, completedCount: 5 }), 'Estação A · Disponível · 5 concluídos');
  assert.equal(presentation.formatStationLine({ label: 'Estação B', available: false, completedCount: 1 }), 'Estação B · Indisponível · 1 concluído');
  assert.equal(presentation.formatStationLine({ label: 'Estação C', available: true, completedCount: null }), 'Estação C · Disponível');
  assert.equal(presentation.formatStationSummary([{ available: true }, { available: false }]), '2 estações · 1 disponível');
  assert.equal(presentation.formatStationSummary([{ available: false }]), '1 estação · 0 disponíveis');
  assert.equal(presentation.formatStationSummary([]), null);
  for (const text of ['Disponível', 'Indisponível']) assert.doesNotMatch(text, /livre|ocupad/i);
});

// ---------------------------------------------------------------------------------------------
// Renderização (mesmo harness dos testes 02A; ordem dos useState preservada)
// ---------------------------------------------------------------------------------------------

function render(arenaState, { notice = null } = {}) {
  const values = [arenaState, false, false, null, notice, false, false, null, { key: `${USER}:1:${PARTICIPATION}:${EVENT}`, name: 'Evento oficial', error: false }];
  let index = 0;
  const screen = loadModule('screens/arena/RealArenaScreen.js', (name) => {
    if (name === 'react') return {
      useRef: (value) => ({ current: value }), useEffect: (effect) => effect(), useMemo: (factory) => factory(),
      useCallback: (fn) => fn,
      useState(initial) { const i = index++; return [i < values.length ? values[i] : initial, () => {}]; },
    };
    if (name === '@react-navigation/native') return { useFocusEffect: () => {} };
    if (name === 'expo-crypto') return { randomUUID: () => '33333333-3333-4333-8333-333333333333' };
    if (name === 'react-native') return { ActivityIndicator: 'ActivityIndicator', Image: 'Image', Alert: { alert() {} },
      AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
      ScrollView: 'ScrollView', StyleSheet: { create: (s) => s }, Text: 'Text', View: 'View', Vibration: { vibrate() {} } };
    if (name === 'expo-status-bar') return { StatusBar: 'StatusBar' };
    if (name === '../../components/ui') return createParticipantUiStubs();
    if (name === '../../theme') return createParticipantThemeStub();
    if (name === '../../context/AuthContext') return { useAuth: () => ({ isAuthenticated: true, user: { id: USER }, httpClient: {}, getSessionEpoch: () => 1 }) };
    if (name === '../../services/arenaQueueService') return { createArenaQueueCoordinator: () => ({ read: async () => arenaState, join: async () => ({}) }), describeArenaError: () => 'erro' };
    if (name === '../../services/arenaQueueIntentStorage') return { defaultArenaQueueIntentStorage: {} };
    if (name === '../../services/participationActionService') return { createParticipationActionCoordinator: () => ({ finish: async () => {} }), describeParticipationActionError: () => 'erro' };
    if (name === '../../services/participationHistoryService') return { fetchCurrentArenaEventName: async () => 'Evento oficial', fetchPendingEvaluationHistoryItem: async () => null };
    if (name === '../../services/queueAlertService') return { createQueueAlertManager: () => ({ checkAndAlert: () => false, reset() {} }) };
    if (name === '../../utils/arenaQueuePresentation') return presentation;
    return require(name);
  }).exports.default;
  const tree = screen({ participation: { id: PARTICIPATION, eventId: EVENT }, refreshParticipation: async () => {} });
  const all = nodes(tree);
  return {
    all,
    texts: all.filter((n) => n.type === 'Text').map(textOf),
    byTestID: (id) => all.find((n) => n.props?.testID === id),
    buttons: (title) => all.filter((n) => n.props?.title === title && typeof n.props?.onPress === 'function'),
  };
}
const arenaState = (body = catalogBody(), extra = {}) => ({
  ...service.parseArenaExperiences(body, EVENT), currentQueueEntry: null, pendingIntent: null, ...extra,
});

test('P02-B retirada pendente bloqueia Sair da Arena e mantém ação contextual de recuperação', () => {
  const state = arenaState(catalogBody(), { currentQueueEntry: {
    id: ST_A, experienceId: EXP_A, experienceName: 'Experiência A', status: 'waiting', position: 1,
  }, pendingWithdrawal: { userId: USER, participationId: PARTICIPATION, queueEntryId: ST_A, key: ST_B } });
  const h = render(state);
  assert.equal(h.buttons('Sair da Arena')[0].props.disabled, true);
  assert.equal(h.buttons('Conferir saída desta fila').length, 1);
});

test('P02 contador individual e espera aparecem sem listar estações', () => {
  const h = render(arenaState());
  assert.ok(h.texts.includes('2 pessoas aguardando'));
  assert.equal(textOf(h.byTestID('arena-experience-completed-' + EXP_A).props.children), 'Você jogou 2 vezes');
  assert.equal(textOf(h.byTestID('arena-experience-completed-' + EXP_B).props.children), 'Você jogou 0 vezes');
  assert.equal(h.byTestID('arena-station-' + ST_A), undefined);
  assert.equal(h.byTestID('arena-experience-stations-' + EXP_A), undefined);
  const one = render(arenaState(withExperience(0, { personalCompletedCount: 1 })));
  assert.equal(textOf(one.byTestID('arena-experience-completed-' + EXP_A).props.children), 'Você jogou 1 vez');
});
test('P02 campo individual ausente é oculto e valores inválidos são rejeitados', () => {
  const body = catalogBody(); delete body.experiences[0].personalCompletedCount;
  assert.equal(service.parseArenaExperiences(body, EVENT).experiences[0].personalCompletedCount, null);
  assert.equal(render(arenaState(body)).byTestID('arena-experience-completed-' + EXP_A), undefined);
  for (const value of [-1, 1.5, null, '2', Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => service.parseArenaExperiences(withExperience(0, { personalCompletedCount: value }), EVENT));
});
test('P02 card compacto não lista estações', () => {
  const h = render(arenaState(catalogBody(), { currentQueueEntry: {
    id: '50000000-0000-4000-8000-000000000004', experienceId: EXP_A, experienceName: 'Just Dance',
    status: 'waiting', position: 2, stationLabel: null, stationId: null, serviceSessionId: null } }));
  assert.equal(h.byTestID('arena-experience-stations-' + EXP_A), undefined);
  assert.ok(h.texts.includes('Você jogou 2 vezes'));
});

// ---------------------------------------------------------------------------------------------
// G1 — aviso obsoleto de sucesso (comportamental, com polling real da tela)
// ---------------------------------------------------------------------------------------------

test('P02-G1 após conclusão pelo Staff (fila some pelo polling) o aviso de ingresso não reaparece', async () => {
  let timerFn = null;
  const originalSetInterval = global.setInterval;
  const originalClearInterval = global.clearInterval;
  global.setInterval = (fn) => { timerFn = fn; return 77; };
  global.clearInterval = () => {};
  try {
    const ENTRY = '50000000-0000-4000-8000-000000000004';
    const base = arenaState();
    const waiting = { ...base, currentQueueEntry: { id: ENTRY, experienceId: EXP_A, experienceName: 'Just Dance',
      status: 'waiting', position: 1, stationLabel: null, stationId: null, serviceSessionId: null } };
    const called = { ...base, currentQueueEntry: { id: ENTRY, experienceId: EXP_A, experienceName: 'Just Dance', status: 'called',
      position: null, stationLabel: 'Estação A', stationId: ST_A, serviceSessionId: '80000000-0000-4000-8000-000000000001' } };
    const reads = [base, called, base];
    let readCount = 0;
    let focusCallback;
    const refs = []; const memos = []; const states = [];
    let cursor = { ref: 0, memo: 0, state: 0 };
    const auth = { isAuthenticated: true, user: { id: USER }, httpClient: {}, getSessionEpoch: () => 1 };
    const screen = loadModule('screens/arena/RealArenaScreen.js', (name) => {
      if (name === 'react') return {
        useRef(initial) { const i = cursor.ref++; if (i >= refs.length) refs.push({ current: initial }); return refs[i]; },
        useEffect: (effect) => effect(),
        useMemo(factory) { const i = cursor.memo++; if (i >= memos.length) memos.push(factory()); return memos[i]; },
        useCallback: (fn) => fn,
        useState(initial) { const i = cursor.state++; if (i >= states.length) states.push(initial);
          return [states[i], (v) => { states[i] = typeof v === 'function' ? v(states[i]) : v; }]; },
      };
      if (name === '@react-navigation/native') return { useFocusEffect: (cb) => { focusCallback = cb; } };
      if (name === 'expo-crypto') return { randomUUID: () => '33333333-3333-4333-8333-333333333333' };
      if (name === 'react-native') return { ActivityIndicator: 'ActivityIndicator', Alert: { alert() {} },
        AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
        ScrollView: 'ScrollView', StyleSheet: { create: (s) => s }, Text: 'Text', View: 'View', Image: 'Image' };
      if (name === 'expo-status-bar') return { StatusBar: 'StatusBar' };
      if (name === '../../components/ui') return createParticipantUiStubs();
      if (name === '../../theme') return createParticipantThemeStub();
      if (name === '../../context/AuthContext') return { useAuth: () => auth };
      if (name === '../../services/arenaQueueService') return {
        createArenaQueueCoordinator: () => ({
          read: async () => reads[Math.min(readCount++, reads.length - 1)],
          join: async () => ({ kind: 'confirmed', state: waiting }),
        }),
        describeArenaError: () => 'erro',
      };
      if (name === '../../services/arenaQueueIntentStorage') return { defaultArenaQueueIntentStorage: {} };
      if (name === '../../services/participationActionService') return {
        createParticipationActionCoordinator: () => ({ finish: async () => {} }), describeParticipationActionError: () => 'erro' };
      if (name === '../../services/participationHistoryService') return {
        fetchCurrentArenaEventName: async () => 'Evento oficial', fetchPendingEvaluationHistoryItem: async () => null };
      if (name === '../../services/queueAlertService') return { createQueueAlertManager: () => ({ checkAndAlert: () => false, reset() {} }) };
      if (name === '../../utils/arenaQueuePresentation') return presentation;
      return require(name);
    }).exports.default;
    const draw = () => { cursor = { ref: 0, memo: 0, state: 0 };
      return screen({ participation: { id: PARTICIPATION, eventId: EVENT }, refreshParticipation: async () => {} }); };
    const notice = (tree) => nodes(tree).find((n) => n.props?.testID === 'arena-queue-notice');

    draw(); focusCallback(); await new Promise((r) => setTimeout(r, 10));
    const ready = draw();
    const joinBtn = nodes(ready).find((n) => n.props?.title === 'Entrar na fila' && typeof n.props?.onPress === 'function');
    assert.ok(joinBtn);
    await joinBtn.props.onPress();
    assert.equal(states[4], 'Entrada na fila confirmada pelo servidor.', 'aviso registrado pelo join');
    assert.equal(notice(draw()), undefined, 'oculto enquanto a entrada existe');

    timerFn(); await new Promise((r) => setTimeout(r, 10));
    assert.ok(textOf(draw()).includes('Chegou sua vez!'));

    timerFn(); await new Promise((r) => setTimeout(r, 10));
    const after = draw();
    assert.equal(states[0].currentQueueEntry, null, 'fila corrente encerrada pelo servidor');
    assert.equal(notice(after), undefined, 'nenhum aviso de sucesso obsoleto após a conclusão');
    assert.equal(textOf(after).includes('Entrada na fila confirmada pelo servidor.'), false);
    assert.equal(textOf(after).includes('concluída'), false, 'nenhuma conclusão fictícia é anunciada');
  } finally {
    global.setInterval = originalSetInterval;
    global.clearInterval = originalClearInterval;
  }
});

test('P02 parser preserva icone e aceita ausencia ou valor desconhecido', () => {
  assert.equal(service.parseArenaExperiences(withExperience(0, { iconKey: 'music' }), EVENT).experiences[0].iconKey, 'music');
  assert.equal(service.parseArenaExperiences(withExperience(0, { iconKey: 'futuro' }), EVENT).experiences[0].iconKey, 'futuro');
  assert.equal(service.parseArenaExperiences(withExperience(0, { iconKey: null }), EVENT).experiences[0].iconKey, null);
});

test('P02 icone real do catalogo aparece na Arena e no atendimento da mesma experiencia', () => {
  const body = withExperience(0, { iconKey: 'music' });
  const h = render(arenaState(body, { currentQueueEntry: { id: ST_C, experienceId: EXP_A, experienceName: 'Just Dance', status: 'called', position: null, stationLabel: 'Estacao B', stationId: ST_B, serviceSessionId: ST_C } }));
  assert.equal(h.all.filter(n => n.type === 'Text' && textOf(n) === '\u266b').length, 2);
  assert.ok(h.texts.includes('Voc\u00ea jogou 2 vezes'));
  assert.ok(h.byTestID('arena-queue-station'));
});

test('P02 fallback real para icone ausente, desconhecido e chave herdada', () => {
  for (const iconKey of [undefined, null, 'desconhecido', 'constructor']) {
    const h = render(arenaState(withExperience(0, { iconKey })));
    assert.ok(h.all.some(n => n.props?.iconName === 'gamepad' && n.props?.size === 24));
    assert.ok(h.texts.includes('Voc\u00ea jogou 0 vezes'));
  }
});
