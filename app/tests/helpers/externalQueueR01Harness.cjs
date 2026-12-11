const { React, Renderer, createClock, loadWithClock } = require('./visualR01Harness.cjs');
const { createParticipantThemeStub, loadModule } = require('./questionnaireHarness.cjs');
const PARTICIPATION = '10000000-0000-4000-8000-000000000001';
const EVENT = '20000000-0000-4000-8000-000000000001';
const waiting = { id: PARTICIPATION, eventId: EVENT, source: 'server', status: 'waiting', externalQueue: { position: 7 } };
const historyItem = (participation = waiting, name = 'Evento real') => ({
  participationId: participation.id, event: { id: participation.eventId, name }, status: participation.status,
  joinedAt: '2026-11-01T10:00:00Z', arenaEnteredAt: null, finishedAt: null, completedServicesCount: 0,
  evaluation: { eligible: false, submitted: false, pending: false },
});

async function createExternalRig({ syncStale = false, clock = createClock(), httpClient, cancellationService, onAlert,
  getPage = async () => ({ items: [historyItem()], nextCursor: null }) } = {}) {
  const requests = [], navigation = [], contexts = React.createContext(null);
  let epoch = 1, focused = true, refreshes = 0, syncs = 0;
  const client = httpClient ?? { get: (...args) => { requests.push(args); return getPage(...args); } };
  let auth = { user: { id: 'A' }, httpClient: client, isAuthenticated: true,
    isIdentityVerified: () => true, getSessionEpoch: () => epoch };
  let state = { participation: waiting, status: 'ready', syncStale, returnState: null,
    refreshParticipation: () => { refreshes += 1; }, syncCurrentParticipation: () => { syncs += 1; } };
  const service = loadModule('services/participationHistoryService.js', require).exports;
  const nameReader = loadWithClock('utils/waitingEventName.js', name => {
    if (name === '../services/participationHistoryService') return service;
    return require(name);
  }, clock);
  const ui = {
    AuthBackground: ({ children }) => React.createElement('Background', null, children),
    Card: ({ children }) => React.createElement('Card', null, children),
    Badge: ({ label }) => React.createElement('Text', null, label),
    LineIcon: ({ name }) => React.createElement('Icon', { name }),
    ScreenHeader: ({ title }) => React.createElement('Text', null, title),
    Button: ({ title, onPress, disabled }) => React.createElement('Pressable', { onPress: disabled ? undefined : onPress, disabled }, title),
  };
  const { default: Screen } = loadWithClock('screens/home/HomeFlowScreen.js', name => {
    if (name === 'react') return React;
    if (name === 'react-native') return { Alert: { alert: (...args) => onAlert?.(...args) }, AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
      ScrollView: 'ScrollView', Text: 'Text', View: 'View', StyleSheet: { create: x => x } };
    if (name === '@react-navigation/native') return { useIsFocused: () => focused };
    if (name === 'expo-status-bar') return { StatusBar: () => null };
    if (name === '../../components/ui') return ui;
    if (name === '../../theme') return createParticipantThemeStub();
    if (name === '../../context/ParticipationContext') return { ParticipationContext: contexts };
    if (name === '../../context/AuthContext') return { useAuth: () => auth };
    if (name === '../../services/participationActionService') return cancellationService ?? { createParticipationActionCoordinator: () => ({}) };
    if (name === '../../services/participationHistoryService') return service;
    if (name === '../../utils/waitingEventName') return nameReader;
    if (name === './useHomeOverview') return { useHomeOverview: () => ({}) };
    if (name === '../arena/RealArenaScreen') return { __esModule: true, default: 'RealArena' };
    if (name === '../arena/ActiveArenaScreen') return { __esModule: true, default: 'DemoArena' };
    if (name === '../arena/ArenaQueueScreen') return { __esModule: true, default: 'DemoQueue' };
    if (name === './HomeScreen') return { __esModule: true, default: 'Home' };
    return require(name);
  }, clock);
  let tree;
  const render = () => React.createElement(contexts.Provider, { value: state }, React.createElement(Screen, {
    navigation: { getParent: () => ({ navigate: (...args) => navigation.push(args) }) },
  }));
  await Renderer.act(async () => { tree = Renderer.create(render()); });
  return { tree, requests, clock, client, navigation,
    get syncs() { return syncs; }, get refreshes() { return refreshes; },
    text: () => JSON.stringify(tree.toJSON()),
    async change({ account, session, focus, participation, authenticated, stale, nextClient } = {}) {
      if (session !== undefined) epoch = session;
      if (account !== undefined) auth = { ...auth, user: { id: account } };
      if (nextClient !== undefined) auth = { ...auth, httpClient: nextClient };
      if (authenticated !== undefined) auth = { ...auth, isAuthenticated: authenticated, isIdentityVerified: () => authenticated };
      if (focus !== undefined) focused = focus;
      if (participation !== undefined) state = { ...state, participation };
      if (stale !== undefined) state = { ...state, syncStale: stale };
      await Renderer.act(async () => tree.update(render()));
    },
    async retry() { const button = tree.root.findAllByType('Pressable').find(n => n.props.children === 'Tentar novamente');
      if (!button) throw new Error('Retry ausente'); await Renderer.act(async () => button.props.onPress()); },
    async dispose() { await Renderer.act(async () => tree.unmount()); },
  };
}
module.exports = { createExternalRig, waiting, historyItem };
