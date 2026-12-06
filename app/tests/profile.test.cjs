const assert = require('node:assert/strict');
const test = require('node:test');
const { createHarness, loadModule, textOf } = require('./helpers/questionnaireHarness.cjs');

const birthDate = loadModule('utils/birthDate.js', require).exports;
const { getProfileViewData } = loadModule('utils/profile.js', name =>
  name === './birthDate' ? birthDate : require(name)).exports;

test('Profile loads real identity, questionnaire and statistics', async () => {
  const requests = [];
  const user = { id: 'A', name: 'Ana Souza', email: 'ana@example.test', hasCompletedQuestionnaire: true };
  const questionnaire = {
    hasCompleted: true,
    aboutYou: { birthDate: '1992-03-04', gender: 'Feminino', education: 'Superior' },
    yourGames: ['Roblox'],
    gamesMarket: { marketKnowledge: 'Não conheço.', marketInterest: 'Não tenho interesse.' },
  };
  const h = createHarness('screens/profile/ProfileScreen.js', {
    authContext: {
      isAuthenticated: true,
      user: { ...user, name: 'Nome antigo no contexto' },
      httpClient: {
        async get(path, options) {
          requests.push({ path, options });
          return path === '/profile' ? user : path === '/profile/statistics'
            ? { participationCount: 2, totalMinutes: 135 } : questionnaire;
        },
        put() { assert.fail('Profile must not save questionnaire data'); },
      },
    },
  });
  const loadingText = h.nodes.find(node => node.type === 'Text'
    && textOf(node) === 'Carregando perfil...');
  assert.ok(loadingText);
  assert.equal(loadingText.props.accessibilityLiveRegion, 'polite');
  assert.ok(!h.nodes.some(node => node.type === 'View'
    && node.props.accessibilityLiveRegion === 'polite'));
  assert.ok(!h.nodes.some(node => node.type === 'Text' && textOf(node) === user.name));
  await h.actAsync(() => new Promise(resolve => setImmediate(resolve)));
  const texts = h.nodes.filter(node => node.type === 'Text').map(textOf);
  for (const text of [
    'Meu perfil', 'Ana Souza', 'ana@example.test', '2', 'Participações', '2h 15min', 'Tempo total',
    'Dados do questionário',
    getProfileViewData({ questionnaire }).questionnaireRows[0].value,
    'Feminino', 'Ensino Superior', 'Roblox', 'Não conheço.', 'Não tenho interesse.',
  ]) assert.ok(texts.includes(text), text);

  const edit = h.nodes.find(node => node.type === 'Pressable'
    && textOf(node).includes('Editar questionário'));
  assert.equal(edit.props.disabled, false);
  assert.equal(requests.length, 3);
  assert.deepEqual(new Set(requests.map(request => request.path)), new Set(['/profile', '/profile/questionnaire', '/profile/statistics']));
  assert.ok(requests.every(request => request.options.auth === true));
  assert.ok(!texts.includes('Em breve'));
  assert.ok(!texts.some(text => text.includes('não são respostas da sua conta')));
  assert.ok(h.nodes.some(node => node.type === 'ScrollView'));
  assert.ok(h.nodes.some(node => node.type === 'SafeAreaView'));
  assert.deepEqual(h.navigationCalls, []);
  h.act(() => h.press('Editar questionário'));
  assert.equal(h.navigationCalls[0].name, 'ProfileQuestionnaire');
  assert.equal(h.navigationCalls[0].params.mode, 'edit');
});

test('Profile never invents identity or questionnaire data when there is no authenticated session', () => {
  const h = createHarness('screens/profile/ProfileScreen.js', { authContext: null });
  const texts = () => h.nodes.filter(node => node.type === 'Text').map(textOf);
  assert.equal(texts().filter(text => text === '—').length, 2);
  assert.ok(!texts().includes('22 anos'));
  const logout = h.nodes.find(node => node.props.accessibilityLabel === 'Sair da conta');
  assert.equal(logout.props.disabled, true);
  h.setAuthContext({ user: { name: 'Bruno', email: 'bruno@example.test' } });
  assert.ok(!texts().includes('Bruno'));
  assert.ok(!texts().includes('bruno@example.test'));
  h.setAuthContext({ user: { name: '  ', email: '  ' } });
  assert.ok(!texts().includes('Participante'));
  assert.ok(!texts().includes('E-mail não disponível'));
});

test('Profile data transformation accepts questionnaire response shape and preserves its inputs', () => {
  const source = {
    user: { name: '  Ana  ', email: ' ana@example.test ' },
    referenceDate: '2026-10-28',
    statistics: { participationCount: 0, totalMinutes: 0 },
    questionnaire: {
      aboutYou: { birthDate: '2004-10-29', gender: 'Outro', otherGender: 'Não binário', education: 'Médio' },
      yourGames: [{ id: 'valorant', name: 'Valorant' }, 'Minecraft', null, {}],
      gamesMarket: { marketKnowledge: 'Conheço um pouco.', marketInterest: 'Sim, tenho interesse.' },
    },
  };
  const original = JSON.stringify(source);
  const profile = getProfileViewData(source);
  const value = label => profile.questionnaireRows.find(row => row.label === label).value;
  assert.equal(profile.name, 'Ana');
  assert.equal(profile.email, 'ana@example.test');
  assert.equal(profile.participationCount, '0');
  assert.equal(profile.totalTime, '0min');
  for (const [minutes, expected] of [[45, '45min'], [120, '2h'], [135, '2h 15min']]) {
    assert.equal(getProfileViewData({ statistics: { participationCount: 1, totalMinutes: minutes } }).totalTime, expected);
  }
  assert.equal(value('Idade'), '21 anos');
  assert.equal(value('Gênero'), 'Não binário');
  assert.equal(value('Escolaridade'), 'Médio');
  assert.equal(value('Jogos'), 'Valorant, Minecraft');
  assert.equal(JSON.stringify(source), original);
  source.referenceDate = '2026-10-29';
  assert.equal(getProfileViewData(source).questionnaireRows[0].value, '22 anos');
  for (const invalidDate of ['2004-02-30', '2027-01-01', '', null]) {
    source.questionnaire.aboutYou.birthDate = invalidDate;
    assert.equal(getProfileViewData(source).questionnaireRows[0].value, 'Não informada');
  }
  const empty = getProfileViewData();
  assert.equal(empty.participationCount, '—');
  assert.equal(empty.totalTime, '—');
  assert.equal(empty.questionnaireRows.length, 6);
  assert.ok(empty.questionnaireRows.every(row => /^Não informad/.test(row.value)));
});

test('Profile allows logout retry after failure and never navigates manually', async () => {
  let calls = 0;
  const h = createHarness('screens/profile/ProfileScreen.js', {
    authContext: { logout: async () => { calls += 1; throw new Error('logout failed'); } },
  });
  await h.actAsync(() => h.press('Sair da conta'));
  assert.equal(calls, 1);
  assert.ok(h.nodes.some(node => node.props.accessibilityRole === 'alert'
    && textOf(node).includes('Não foi possível sair da conta')));
  assert.equal(h.nodes.find(node => node.props.accessibilityLabel === 'Sair da conta').props.disabled, false);
  await h.actAsync(() => h.press('Sair da conta'));
  assert.equal(calls, 2);
  assert.deepEqual(h.navigationCalls, []);
});

test('statistics failure keeps profile visible and retry recovers zero values', async () => {
  let fail = true;
  const user = { id: 'A', name: 'Ana', email: 'ana@example.test', hasCompletedQuestionnaire: true };
  const h = createHarness('screens/profile/ProfileScreen.js', { authContext: {
    isAuthenticated: true, user, httpClient: { async get(path) {
      if (path === '/profile') return user;
      if (path === '/profile/questionnaire') return { hasCompleted: true, yourGames: [] };
      if (fail) throw new Error('offline');
      return { participationCount: 0, totalMinutes: 0 };
    } },
  } });
  await h.actAsync(() => new Promise(resolve => setImmediate(resolve)));
  let texts = h.nodes.filter(node => node.type === 'Text').map(textOf);
  assert.ok(texts.includes('Ana'));
  assert.ok(texts.includes('Estatísticas indisponíveis.'));
  assert.ok(!texts.includes('0min'));
  fail = false;
  await h.actAsync(() => h.press('Tentar carregar estatísticas novamente'));
  texts = h.nodes.filter(node => node.type === 'Text').map(textOf);
  assert.ok(texts.includes('0min'));
  assert.ok(!texts.includes('Estatísticas indisponíveis.'));
});

test('late statistics cannot cross account, epoch or logout; focus reloads', async () => {
  let resolveOld;
  const oldResult = new Promise(resolve => { resolveOld = resolve; });
  const makeAuth = (id, epoch, stats) => {
    const user = { id, name: id, email: `${id}@example.test`, hasCompletedQuestionnaire: true };
    return { isAuthenticated: true, user, getSessionEpoch: () => epoch,
      httpClient: { async get(path) {
        if (path === '/profile') return user;
        if (path === '/profile/questionnaire') return { hasCompleted: true };
        return stats;
      } } };
  };
  const a = makeAuth('A', 1, oldResult);
  const b = makeAuth('B', 2, { participationCount: 4, totalMinutes: 45 });
  const h = createHarness('screens/profile/ProfileScreen.js', { authContext: a });
  await h.actAsync(() => new Promise(resolve => setImmediate(resolve)));
  h.setAuthContext(b);
  await h.actAsync(() => new Promise(resolve => setImmediate(resolve)));
  await h.actAsync(() => { resolveOld({ participationCount: 99, totalMinutes: 999 }); });
  let texts = h.nodes.filter(node => node.type === 'Text').map(textOf);
  assert.ok(texts.includes('45min'));
  assert.ok(!texts.includes('99'));
  h.setFocused(false);
  h.setFocused(true);
  await h.actAsync(() => new Promise(resolve => setImmediate(resolve)));
  texts = h.nodes.filter(node => node.type === 'Text').map(textOf);
  assert.ok(texts.includes('45min'));
  h.setAuthContext({ isAuthenticated: false });
  texts = h.nodes.filter(node => node.type === 'Text').map(textOf);
  assert.ok(!texts.includes('45min'));
});

test('late statistics from an earlier session of the same user are discarded', async () => {
  let epoch = 1;
  const pending = [];
  const user = { id: 'A', name: 'Ana', hasCompletedQuestionnaire: true };
  const auth = { isAuthenticated: true, user, getSessionEpoch: () => epoch,
    httpClient: { get(path) {
      if (path === '/profile') return Promise.resolve(user);
      if (path === '/profile/questionnaire') return Promise.resolve({ hasCompleted: true });
      return new Promise(resolve => pending.push(resolve));
    } } };
  const h = createHarness('screens/profile/ProfileScreen.js', { authContext: auth });
  await h.actAsync(() => new Promise(resolve => setImmediate(resolve)));
  epoch = 2;
  h.setAuthContext({ ...auth });
  await h.actAsync(() => new Promise(resolve => setImmediate(resolve)));
  await h.actAsync(() => pending[1]({ participationCount: 1, totalMinutes: 120 }));
  await h.actAsync(() => pending[0]({ participationCount: 99, totalMinutes: 999 }));
  const texts = h.nodes.filter(node => node.type === 'Text').map(textOf);
  assert.ok(texts.includes('2h'));
  assert.ok(!texts.includes('99'));
});

test('Home has no logout and preserves event entry and pending questionnaire navigation', () => {
  const h = createHarness('screens/home/HomeScreen.js', {
    authContext: {
      user: { id: 'user-1', hasCompletedQuestionnaire: false },
      logout() { assert.fail('Home must not log out'); },
    },
  });
  assert.ok(!h.nodes.some(node => node.type === 'Pressable' && /sair da conta/i.test(textOf(node))));
  h.press('Entrar em um evento');
  assert.equal(h.navigationCalls[0].name, 'EventEntry');
  h.press('Completar questionário de perfil');
  assert.equal(h.navigationCalls[1].name, 'ProfileQuestionnaire');
  assert.equal(h.navigationCalls[1].params.user.id, 'user-1');
});
test('UI-11/12: ProfileScreen renders modernized dark Design System, structured cards and TagChips for games', async () => {
  const user = { id: 'usr-modern', name: 'Lucas Gamer', email: 'lucas@gamer.test', hasCompletedQuestionnaire: true };
  const questionnaire = {
    hasCompleted: true,
    aboutYou: { birthDate: '1995-05-15', gender: 'Masculino', education: 'Pós-graduação' },
    yourGames: ['Valorant', 'Minecraft', 'League of Legends'],
    gamesMarket: { marketKnowledge: 'Conheço e acompanho o mercado.', marketInterest: 'Sim, muito interesse.' },
  };

  const h = createHarness('screens/profile/ProfileScreen.js', {
    authContext: {
      isAuthenticated: true,
      user,
      logout: async () => {},
      httpClient: {
        async get(path) {
          if (path === '/profile') return user;
          if (path === '/profile/questionnaire') return questionnaire;
          return {};
        },
      },
    },
  });

  await h.actAsync(() => new Promise((resolve) => setImmediate(resolve)));

  assert.ok(h.nodes.some((n) => n.props?.testID === 'profile-background'));
  const statusBar = h.nodes.find((n) => n.type === 'StatusBar');
  assert.equal(statusBar?.props?.style, 'light');

  const texts = h.nodes.filter((n) => n.type === 'Text').map(textOf);
  assert.ok(!texts.includes('PARTICIPANTE'));
  assert.ok(h.nodes.some(n => n.type === 'Image' && n.props.accessibilityLabel === 'ArenaGO'));
  assert.ok(!texts.includes('DEMO'));
  assert.ok(texts.includes('Meu perfil'));
  assert.ok(texts.includes('Informações Pessoais'));
  assert.ok(texts.includes('Jogos de Interesse'));
  assert.ok(texts.includes('Mercado de Games'));

  const colors = loadModule('theme/colors.js', require).exports.default;
  const participantColors = loadModule('theme/participantColors.js', require).exports.default;
  const flatStyle = style => Array.isArray(style) ? Object.assign({}, ...style.map(flatStyle)) : (style || {});
  assert.equal(colors.text.primary, '#FFFFFF');
  for (const game of questionnaire.yourGames) {
    assert.ok(texts.includes(game), 'Missing TagChip/game text: ' + game);
    const label = h.nodes.find(n => n.type === 'Text' && textOf(n) === game);
    assert.equal(flatStyle(label.props.style).color, colors.text.primary, `nome do jogo branco: ${game}`);
  }
  const gamesTitle = h.nodes.find(n => n.type === 'Text' && textOf(n) === 'Jogos de Interesse');
  assert.equal(flatStyle(gamesTitle.props.style).color, participantColors.accent);

  const editBtn = h.nodes.find((n) => n.props?.accessibilityLabel === 'Editar questionário');
  assert.ok(editBtn);
  assert.equal(editBtn.props?.disabled, false);

  const logoutBtn = h.nodes.find((n) => n.props?.accessibilityLabel === 'Sair da conta');
  assert.ok(logoutBtn);
  assert.equal(logoutBtn.props?.disabled, false);
});
