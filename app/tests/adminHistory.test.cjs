const assert = require('node:assert/strict');
const test = require('node:test');
const { createHarness, nodes, textOf } = require('./helpers/questionnaireHarness.cjs');
const { verifiedAdminAuth } = require('./helpers/adminAuthFixture.cjs');

const id = n => `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const closedAt = '2026-11-26T12:00:00.000000Z';
const card = (n, name) => ({ id: id(n), name, timezone: 'America/Sao_Paulo', effectivePhase: 'closed',
  startsAt: '2026-11-26T10:00:00.000000Z', officialEndsAt: closedAt, closedAt,
  participations: 0, evaluationCount: 0, evaluationMean: null });
const page = (items, nextCursor = null) => ({ items, nextCursor });
const summary = (n, name) => ({ event: { ...card(n, name), scheduledDurationSeconds: 7200, closedEarly: false },
  overview: { participations: 0, completed: 0 }, observedAt: closedAt, ranking: [],
  ratings: { count: 0, mean: null, distribution: [1,2,3,4,5].map(stars => ({ stars, count: 0, percent: 0 })) },
  audience:{ age: { available: false, reason: 'NO_HISTORY' }, gender: { available: false, reason: 'NO_HISTORY' }, games: { available: false, reason: 'NO_HISTORY' } }, comments: [], durationA: { population: 0, meanSeconds: null } });
const visible = (h, label) => h.nodes.some(node => textOf(node).includes(label));
const flush = h => h.actAsync(() => new Promise(resolve => setImmediate(resolve)));
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('ADMIN-10 lista real tem datas no fuso do evento, paginação sem duplicatas e retorno por foco', async () => {
  const more = deferred(), calls = [];
  const h = createHarness('screens/admin/AdminRealHistoryScreen.js', { authContext: verifiedAdminAuth({
    httpClient: { get: (path, options) => {
      const url = new URL(path, 'http://localhost');
      assert.equal(url.pathname, '/admin/events/history');
      assert.equal(options.auth, true);
      calls.push(url.searchParams.get('cursor'));
      if (!url.searchParams.has('cursor')) return Promise.resolve(page([card(1, 'Arena Norte')], 'next'));
      assert.equal(url.searchParams.get('cursor'), 'next');
      return more.promise;
    } },
  }) });
  try {
    await flush(h);
    assert.ok(h.nodes.some(node => /26\/11\/(20)?26/.test(textOf(node))) && visible(h, '09:00'));
    assert.ok(!visible(h, closedAt));
    assert.ok(h.nodes.some(node => /0\s+Participações/.test(textOf(node))) && visible(h, 'Nota média'));
    assert.ok(!visible(h, 'Sem nota média'));
    assert.ok(h.nodes.some(node => node.props.accessibilityLabel === 'Nota média indisponível: sem avaliações'));
    const loadMore = h.nodes.find(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Carregar mais');
    assert.ok(loadMore);
    h.act(() => { loadMore.props.onPress(); loadMore.props.onPress(); });
    assert.deepEqual(calls, [null, 'next']);
    more.resolve(page([card(1, 'Arena Norte'), card(2, 'Arena Sul')]));
    await flush(h);
    assert.equal(h.nodes.filter(node => node.type === 'Text' && textOf(node) === 'Arena Norte').length, 1);
    h.press('Ver resumo');
    assert.equal(h.navigationCalls.at(-1).name, 'AdminHistorySummary');
    assert.equal(h.navigationCalls.at(-1).params.eventId, id(1));
    h.setFocused(false); h.setFocused(true);
    assert.ok(visible(h, 'Arena Sul'));
    await flush(h);
    assert.deepEqual(calls, [null, 'next', null, 'next']);
    assert.ok(visible(h, 'Arena Sul'));
  } finally {
    try { h.unmount(); } finally { more.resolve(page([])); }
  }
});

test('ADMIN-11.G-R2 histórico atualiza por foco e gesto sem botão de atualizar', async () => {
  let calls = 0;
  let name = 'Primeira leitura';
  const h = createHarness('screens/admin/AdminRealHistoryScreen.js', { authContext: verifiedAdminAuth({
    httpClient: { get: async () => { calls++; return page([card(1, name)]); } },
  }) });
  const noRefreshButton = () => assert.equal(h.nodes.some(node => node.type === 'Pressable' &&
    ['Atualizar histórico', 'Atualizando histórico...'].includes(node.props.accessibilityLabel)), false);
  try {
    await flush(h);
    assert.ok(visible(h, 'Primeira leitura'));
    noRefreshButton();
    h.setFocused(false);
    name = 'Leitura ao voltar';
    h.setFocused(true);
    noRefreshButton();
    await flush(h);
    assert.ok(visible(h, 'Leitura ao voltar'));
    assert.equal(calls, 2);
    const scroll = h.nodes.find(node => node.type === 'ScrollView');
    assert.ok(scroll.props.refreshControl?.props.onRefresh);
    name = 'Leitura por gesto';
    h.act(() => scroll.props.refreshControl.props.onRefresh());
    await flush(h);
    assert.ok(visible(h, 'Leitura por gesto'));
    assert.equal(calls, 3);
    noRefreshButton();
  } finally { h.unmount(); }
});

test('ADMIN-10 debounce, filtro e busca invalidam respostas antigas e reiniciam o cursor', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const olderPage = deferred(), filteredPage = deferred(), calls = [];
  const responses = new Map([
    [JSON.stringify(['all', null, null]), page([card(1, 'Todos os períodos')], 'all-page')],
    [JSON.stringify(['all', null, 'all-page']), olderPage.promise],
    [JSON.stringify(['7', null, null]), page([card(2, 'Período selecionado')], 'seven-page')],
    [JSON.stringify(['7', null, 'seven-page']), filteredPage.promise],
    [JSON.stringify(['7', 'arena %_', null]), page([])],
  ]);
  let h;
  try {
    h = createHarness('screens/admin/AdminRealHistoryScreen.js', { authContext: verifiedAdminAuth({
      httpClient: { get: path => {
        const params = new URL(path, 'http://localhost').searchParams;
        const query = [params.get('period'), params.get('search'), params.get('cursor')];
        calls.push(query);
        const key = JSON.stringify(query);
        assert.ok(responses.has(key), `Consulta inesperada: ${key}`);
        return Promise.resolve(responses.get(key));
      } },
    }) });
    await flush(h);
    assert.ok(visible(h, 'Todos os períodos'));
    h.act(() => h.press('Carregar mais'));
    h.act(() => h.press('Últimos 7 dias'));
    await flush(h);
    assert.ok(visible(h, 'Período selecionado') && !visible(h, 'Todos os períodos'));
    olderPage.resolve(page([card(3, 'Resposta antiga')], 'old'));
    await flush(h);
    assert.ok(!visible(h, 'Resposta antiga'));
    h.act(() => h.press('Carregar mais'));
    const input = h.nodes.find(node => node.type === 'TextInput' && node.props.accessibilityLabel === 'Pesquisar por nome ou código');
    assert.ok(input);
    h.act(() => input.props.onChangeText(' arena %_ '));
    // press() só invoca o handler. Cada act() aplica o estado antes da próxima interação.
    const beforeSearch = [['all', null, null], ['all', null, 'all-page'], ['7', null, null], ['7', null, 'seven-page']];
    h.act(() => t.mock.timers.tick(299));
    await flush(h);
    assert.deepEqual(calls, beforeSearch);
    assert.ok(visible(h, 'Carregando histórico...'));
    h.act(() => t.mock.timers.tick(1));
    await flush(h);
    assert.deepEqual(calls, [...beforeSearch, ['7', 'arena %_', null]]);
    assert.ok(visible(h, 'Nenhum resultado para a pesquisa'));
    filteredPage.resolve(page([card(4, 'Filtro antigo')], 'old'));
    await flush(h);
    assert.ok(!visible(h, 'Filtro antigo') && !visible(h, 'Carregar mais'));
    assert.ok(visible(h, 'Nenhum resultado para a pesquisa'));
  } finally {
    try { h?.unmount(); } finally {
      olderPage.resolve(page([]));
      filteredPage.resolve(page([]));
      t.mock.timers.reset();
    }
  }
});

test('ADMIN-10 resumo usa somente o evento real, mostra ausência de dados e preserva privacidade', async () => {
  const h = createHarness('screens/admin/AdminHistorySummaryScreen.js', { props: { route: { params: { eventId: id(1) } } },
    authContext: verifiedAdminAuth({ httpClient: { get: async (path, options) => {
      assert.equal(path, `/admin/events/${id(1)}/summary`);
      assert.equal(options.auth, true);
      return { ...summary(1, 'Evento encerrado real'), unrelated: ['Texto privado', 'Dado privado'] };
    } } }),
  });
  try {
    await flush(h);
    for (const label of ['Evento encerrado real', 'Duração programada', '2 h 0 min', 'Evento sem participações',
      'Sem atendimentos concluídos.', 'Sem avaliações', 'Sem dados', 'Sem comentários.', 'Faixa etária', 'Gênero',
      '1 estrela', '2 estrelas', '3 estrelas', '4 estrelas', '5 estrelas']) assert.ok(visible(h, label), label);
    for (const label of ['Texto privado', 'Dado privado', 'Exportar', 'Abrir BI completo', closedAt]) assert.ok(!visible(h, label), label);
    assert.ok(visible(h, 'Tempo médio entre a entrada na arena e a última experiência concluída'));
    assert.ok(visible(h, 'considerando 0 participações.'));
    const metricLabels = ['Participações registradas', 'Participações únicas', 'Avaliações enviadas',
      'Nota média', 'Atendimentos concluídos', 'Tempo médio'];
    const metricNodes = h.nodes.filter(node => node.props.accessible &&
      metricLabels.some(label => node.props.accessibilityLabel?.startsWith(label + ':') ||
        (label === 'Tempo médio' && node.props.accessibilityLabel?.includes('Tempo médio entre a entrada na arena'))));
    assert.equal(metricNodes.length, 6);
    h.act(() => {
      metricNodes.forEach((node, index) => node.props.onLayout({ nativeEvent: { layout: { height: 100 + index * 5 } } }));
    });
    const resized = h.nodes.filter(node => node.props.accessible && metricLabels.some(label =>
      node.props.accessibilityLabel?.startsWith(label + ':') ||
      (label === 'Tempo médio' && node.props.accessibilityLabel?.includes('Tempo médio entre a entrada na arena'))));
    assert.equal(resized.length, 6);
    for (const node of resized) assert.equal(node.props.style.at(-1).at(-1).minHeight, 125);
    assert.ok(metricNodes.at(-1).props.accessibilityLabel.includes('considerando 0 participações.'));
    assert.ok(!h.nodes.some(node => node.type === 'Pressable' &&
      ['Atualizar resumo', 'Atualizando resumo...'].includes(node.props.accessibilityLabel)));
    assert.ok(!h.nodes.some(node => node.type === 'Text' && textOf(node) === 'ADMIN'));
    assert.ok(h.nodes.some(node => node.type === 'Image' && node.props.accessibilityLabel === 'ArenaGO'));
    assert.equal(h.exports.scheduledDuration(14 * 86400), '14 dias');
    assert.equal(h.exports.scheduledDuration(86400 + 2 * 3600 + 3 * 60 + 4), '1 dia 2 h 3 min 4 s');
    assert.equal(h.exports.scheduledDuration(7200), '2 h 0 min');
    const tab = h.nodes.find(node => node.props.accessibilityRole === 'tab' && node.props.accessibilityLabel === 'Histórico');
    assert.equal(tab.props.accessibilityState.selected, true);
    h.press('Voltar ao Histórico');
    assert.equal(h.navigationCalls.at(-1).type, 'back');
  } finally { h.unmount(); }
});

test('ADMIN-10.1 ocultar indicador no resumo preserva o padrão do cabeçalho compartilhado', () => {
  const h = createHarness('screens/admin/components/AdminLiveScreen.js', {
    props: { title: 'Cabeçalho', historyHeader: true }, authContext: verifiedAdminAuth(),
  });
  try {
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node) === 'ADMIN'));
    h.setProps({ title: 'Cabeçalho', historyHeader: true, hideAdminBadge: true });
    assert.ok(!h.nodes.some(node => node.type === 'Text' && textOf(node) === 'ADMIN'));
    assert.ok(h.nodes.some(node => node.type === 'Image' && node.props.accessibilityLabel === 'ArenaGO'));
  } finally { h.unmount(); }
});

test('ADMIN-10 atualização mantém dados na falha de rede e limpa após 403 ou evento indisponível', async () => {
  let outcome = null;
  const h = createHarness('screens/admin/AdminHistorySummaryScreen.js', { props: { route: { params: { eventId: id(1) } } },
    authContext: verifiedAdminAuth({ httpClient: { get: async () => {
      if (outcome) throw outcome;
      return summary(1, 'Arena presente');
    } } }),
  });
  try {
    await flush(h);
    outcome = new Error('rede');
    const scroll = h.nodes.find(node => node.type === 'ScrollView');
    assert.ok(scroll.props.refreshControl?.props.onRefresh);
    h.act(() => scroll.props.refreshControl.props.onRefresh()); await flush(h);
    assert.ok(visible(h, 'Dados desatualizados') && visible(h, 'Arena presente'));
    outcome = { status: 403 };
    h.press('Tentar novamente'); await flush(h);
    assert.ok(visible(h, 'Sua sessão não permite') && !visible(h, 'Arena presente'));
    outcome = { status: 404 };
    h.setFocused(false); h.setFocused(true); await flush(h);
    assert.ok(visible(h, 'Evento não encontrado ou indisponível'));
  } finally { h.unmount(); }
});

for (const change of ['conta', 'evento', 'desmontagem']) test(`ADMIN-10 resumo ignora resposta após troca de ${change}`, async () => {
  const old = deferred();
  let accountChanged = false;
  const client = { get: (path) => {
    if (path === `/admin/events/${id(2)}/summary`) return Promise.resolve(summary(2, 'Novo resumo'));
    assert.equal(path, `/admin/events/${id(1)}/summary`);
    return accountChanged ? Promise.resolve(summary(1, 'Novo resumo')) : old.promise;
  } };
  const h = createHarness('screens/admin/AdminHistorySummaryScreen.js', { props: { route: { params: { eventId: id(1) } } },
    authContext: verifiedAdminAuth({ httpClient: client }) });
  try {
    if (change === 'conta') {
      accountChanged = true;
      h.setAuthContext(verifiedAdminAuth({ httpClient: client, user: { id: id(99), sessionId: 'nova' } }));
    }
    if (change === 'evento') h.setProps({ route: { params: { eventId: id(2) } } });
    if (change === 'desmontagem') h.unmount();
    old.resolve(summary(1, 'Resumo antigo'));
    await flush(h);
    assert.ok(!visible(h, 'Resumo antigo'));
    if (change !== 'desmontagem') assert.ok(visible(h, 'Novo resumo'));
    else assert.equal(h.nodes.length, 0);
  } finally {
    try { h.unmount(); } finally { old.resolve(summary(1, 'Resumo antigo')); }
  }
});

test('ADMIN-10.1 resumo mostra comentário como texto, primeiro envio e dimensões independentes', async () => {
  const comment = '<script>texto simples</script> ' + 'Comentário longo. '.repeat(80);
  const data = summary(1, 'Evento com comentários');
  data.comments = [{ comment, rating: 4, submittedAt: closedAt }];
  data.audience.age = { available: false, reason: 'NO_HISTORY' };
  data.audience.gender = { available: true, items: [{ category: 'Outro', label: 'Outro', count: 1, percent: 100 },
    { category: 'Feminino', label: 'Feminino', count: 0, percent: 0 }] };
  const h = createHarness('screens/admin/AdminHistorySummaryScreen.js', { props: { route: { params: { eventId: id(1) } } },
    authContext: verifiedAdminAuth({ httpClient: { get: async () => data } }) });
  try {
    await flush(h);
    const text = h.nodes.find(node => node.type === 'Text' && textOf(node) === comment);
    assert.ok(text);assert.equal(text.props.selectable, true);
    assert.ok(visible(h, 'Primeiro envio:') && visible(h, '4 / 5'));
    assert.ok(visible(h, 'Indisponível por falta de histórico adequado.') && visible(h, 'Outro: 1') && visible(h, '100.0%') && visible(h, 'Feminino: 0'));
    assert.ok(!visible(h, 'Ver tudo') && !visible(h, 'Jogos selecionados'));
    assert.ok(!h.nodes.some(node => node.props.accessibilityLabel === 'Ver mais comentários'));
  } finally { h.unmount(); }
});

const historyRoute = (n, section) => ({ params: { eventId: id(n), section, timezone: 'UTC' } });
const comment = (value, submittedAt = closedAt) => ({ comment: value, rating: 4, submittedAt });
const detailPath = (n, section) => `/admin/events/${id(n)}/${section}`;
const titles = ['Faixa etária', 'Gênero', 'Escolaridade', 'Jogos contemplados pelo questionário',
  'Conhecimento do mercado de jogos', 'Interesse no mercado de jogos'];
const dimensionKeys = ['age', 'gender', 'education', 'games', 'marketKnowledge', 'marketInterest'];
const noHistory = { available: false, denominator: null, reason: 'NO_HISTORY' };
const fullAudience = (n, audience = {}) => ({ eventId: id(n),
  audience: { ...Object.fromEntries(dimensionKeys.map(key => [key, noHistory])), ...audience } });
const fullComments = (n, items = [], nextCursor = null) => ({ eventId: id(n), items, nextCursor });
const exactText = (h, label) => h.nodes.filter(node => node.type === 'Text' && textOf(node) === label);
function details(n, section, get) {
  return createHarness('screens/admin/AdminHistoryDetailsScreen.js', {
    props: { route: historyRoute(n, section) }, authContext: verifiedAdminAuth({ httpClient: { get } }),
  });
}

test('REF03 T05.1 cards têm duas linhas de indicadores e distinguem total, únicos, zero e ausência', async () => {
  const cards = [
    { ...card(1, 'Reentradas'), participations: 9, uniqueParticipants: 5, evaluationCount: 2, evaluationMean: 4.5 },
    { ...card(2, 'Zerado'), uniqueParticipants: 0 },
    card(3, 'API anterior'),
  ];
  const h = createHarness('screens/admin/AdminRealHistoryScreen.js', {
    authContext: verifiedAdminAuth({ httpClient: { get: async () => page(cards) } }),
  });
  try {
    await flush(h);
    const rows = h.nodes.filter(node => node.type === 'View' && node.props.style?.flexDirection === 'row' &&
      Array.isArray(node.props.children) && node.props.children.length === 2 &&
      node.props.children.every(child => child?.type?.name === 'HistoryMetric'));
    assert.equal(rows.length, 6);
    const expected = [
      ['Participações: 9', 'Participações únicas: 5'], ['Avaliações: 2', 'Nota média: 4,5'],
      ['Participações: 0', 'Participações únicas: 0'], ['Avaliações: 0', 'Nota média indisponível: sem avaliações'],
      ['Participações: 0', 'Participações únicas: Indisponível'], ['Avaliações: 0', 'Nota média indisponível: sem avaliações'],
    ];
    rows.forEach((row, i) => {
      const rendered = nodes(row).filter(node => node.type === 'View' && node.props.accessible);
      assert.deepEqual(rendered.map(node => node.props.accessibilityLabel), expected[i]);
      assert.ok(rendered.every(node => node.props.style.at(-1).minWidth === 0));
    });
  } finally { h.unmount(); }
});

test('REF03 T05.1 resumo mostra únicos oficiais, duas prévias em ordem e abre os destinos do evento', async () => {
  const data = summary(1, 'Evento do resumo');
  data.overview = { participations: 9, uniqueParticipants: 5, completed: 0 };
  data.comments = ['Primeiro do contrato', 'Segundo do contrato', 'Terceiro do contrato'].map(value => comment(value));
  const h = createHarness('screens/admin/AdminHistorySummaryScreen.js', {
    props: { route: historyRoute(1) }, authContext: verifiedAdminAuth({ httpClient: {
      get: async path => { assert.equal(path, detailPath(1, 'summary')); return data; },
    } }),
  });
  try {
    await flush(h);
    assert.ok(h.nodes.some(node => node.props.accessibilityLabel === 'Participações únicas: 5'));
    assert.ok(h.nodes.some(node => node.props.accessibilityLabel === 'Participações registradas: 9'));
    assert.deepEqual(h.nodes.filter(node => node.type === 'Text' && node.props.selectable).map(textOf),
      ['Primeiro do contrato', 'Segundo do contrato']);
    for (const label of titles.slice(0, 2)) assert.equal(exactText(h, label).length, 1);
    for (const label of titles.slice(2)) assert.equal(exactText(h, label).length, 0);
    for (const [button, section] of [['Ver mais comentários', 'comments'], ['Ver mais sobre o perfil do público', 'audience']]) {
      h.press(button);
      assert.equal(h.navigationCalls.at(-1).name, 'AdminHistoryDetails');
      const params = h.navigationCalls.at(-1).params;
      assert.equal(params.eventId, id(1));
      assert.equal(params.section, section);
      assert.equal(params.timezone, data.event.timezone);
    }
  } finally { h.unmount(); }
});

test('REF03 T05.1 perfil completo exibe seis dimensões, base, incompatibilidade e recuperação', async () => {
  const first = deferred(), retry = deferred(), calls = [];
  const h = details(1, 'audience', (path, options) => {
    assert.equal(path, detailPath(1, 'audience'));
    assert.equal(options.auth, true);
    calls.push(path);
    return calls.length === 1 ? first.promise : retry.promise;
  });
  try {
    assert.ok(visible(h, 'Carregando perfil do público...'));
    first.resolve(fullAudience(2));
    await flush(h);
    assert.ok(visible(h, 'Detalhes indisponíveis'));
    const action = h.nodes.find(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Tentar novamente');
    h.act(() => { action.props.onPress(); action.props.onPress(); });
    assert.equal(calls.length, 2);
    assert.ok(visible(h, 'Carregando perfil do público...'));
    retry.resolve(fullAudience(1, {
      age: { available: true, denominator: 4, items: [
        { category: 'adult', label: 'Categoria oficial', count: 1, percent: 25 },
        { category: 'other', label: 'Outra categoria', count: 3, percent: 75 },
      ] },
      education: { available: false, denominator: null, reason: 'INCOMPATIBLE_VERSION' },
    }));
    await flush(h);
    for (const label of titles) assert.equal(exactText(h, label).length, 1);
    for (const label of ['Base: 4 pessoas com respostas válidas.', 'Categoria oficial: 1 · 25.0%',
      'Versões de questionário incompatíveis.', 'Sem respostas com histórico válido.']) assert.ok(visible(h, label), label);
    assert.ok(!visible(h, 'Detalhes indisponíveis'));
  } finally { h.unmount(); }
});

test('REF03 T05.1 comentários usam cursor, mantêm a página em erro e bloqueiam concorrência e ciclos', async () => {
  const first = deferred(), more = deferred(), repeated = deferred(), retry = deferred(), calls = [];
  const initial = Array.from({ length: 20 }, (_, i) => comment(`Comentário ${i}`));
  const h = details(1, 'comments', (path, options) => {
    const url = new URL(path, 'http://localhost');
    assert.equal(url.pathname, detailPath(1, 'comments'));
    assert.equal(url.searchParams.get('limit'), '20');
    assert.equal(options.auth, true);
    calls.push(url.searchParams.get('cursor'));
    return [first, more, repeated, retry][calls.length - 1].promise;
  });
  const renderedComments = () => h.nodes.filter(node => node.type === 'Text' && node.props.selectable).map(textOf);
  try {
    assert.ok(visible(h, 'Carregando comentários...'));
    first.resolve(fullComments(1, initial, 'pagina_2'));
    await flush(h);
    assert.deepEqual(renderedComments(), initial.map(row => row.comment));
    const next = h.nodes.find(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Carregar mais comentários');
    h.act(() => { next.props.onPress(); next.props.onPress(); });
    assert.deepEqual(calls, [null, 'pagina_2']);
    assert.ok(visible(h, 'Carregando mais comentários...'));
    more.resolve(Promise.reject({ status: 503 }));
    await flush(h);
    assert.ok(visible(h, 'Não foi possível carregar mais comentários'));
    assert.deepEqual(renderedComments(), initial.map(row => row.comment));
    h.act(() => h.press('Tentar novamente'));
    assert.deepEqual(calls, [null, 'pagina_2', 'pagina_2']);
    repeated.resolve(fullComments(1, initial, 'pagina_2'));
    await flush(h);
    assert.ok(visible(h, 'Não foi possível carregar mais comentários'));
    assert.deepEqual(renderedComments(), initial.map(row => row.comment));
    h.act(() => h.press('Tentar novamente'));
    assert.deepEqual(calls, [null, 'pagina_2', 'pagina_2', 'pagina_2']);
    const sameFields = initial.at(-1);
    retry.resolve(fullComments(1, [sameFields, comment('Último comentário', '2026-11-25T09:00:00Z')]));
    await flush(h);
    assert.deepEqual(renderedComments(), [...initial.map(row => row.comment), sameFields.comment, 'Último comentário']);
    assert.equal(exactText(h, 'Último comentário').length, 1);
    assert.equal(exactText(h, 'Carregar mais comentários').length, 0);
  } finally { h.unmount(); }
});

test('REF03 T05.1 detalhes distinguem vazio e removem comentários após recusa de autorização', async () => {
  const initial = Array.from({ length: 20 }, (_, i) => comment(`Protegido ${i}`));
  let count = 0;
  const h = details(1, 'comments', async () => {
    count++;
    if (count === 1) return fullComments(1, initial, 'proxima');
    if (count === 2) throw { status: 403 };
    return fullComments(1);
  });
  try {
    await flush(h);
    assert.equal(exactText(h, 'Protegido 0').length, 1);
    h.act(() => h.press('Carregar mais comentários'));
    await flush(h);
    assert.ok(visible(h, 'Sua sessão não permite esta consulta'));
    assert.equal(h.nodes.filter(node => node.type === 'Text' && node.props.selectable).length, 0);
    h.act(() => h.press('Tentar novamente'));
    await flush(h);
    assert.equal(exactText(h, 'Sem comentários.').length, 1);
  } finally { h.unmount(); }
});

for (const section of ['audience', 'comments']) test(`REF03 T05.1 ${section} descarta resposta após trocar evento e perder foco`, async () => {
  const old = deferred(), current = deferred(), refocus = deferred(), calls = [];
  const h = details(1, section, path => {
    calls.push(path);
    return [old, current, refocus][calls.length - 1].promise;
  });
  const response = (n, label) => section === 'comments' ? fullComments(n, [comment(label)]) : fullAudience(n, {
    gender: { available: true, denominator: 1, items: [{ category: 'oficial', label, count: 1, percent: 100 }] },
  });
  try {
    h.setProps({ route: historyRoute(2, section) });
    assert.deepEqual(calls.map(path => path.split('?')[0]), [detailPath(1, section), detailPath(2, section)]);
    h.setFocused(false);
    h.setFocused(true);
    assert.equal(calls.length, 3);
    refocus.resolve(response(2, 'Contexto atual'));
    await flush(h);
    assert.ok(visible(h, 'Contexto atual'));
    old.resolve(response(1, 'Evento anterior'));
    current.resolve(response(2, 'Foco anterior'));
    await flush(h);
    assert.ok(visible(h, 'Contexto atual') && !visible(h, 'Evento anterior') && !visible(h, 'Foco anterior'));
    h.setFocused(false);
    assert.ok(!visible(h, 'Contexto atual'));
  } finally { h.unmount(); }
});

test('REF03 T05.1 tempo médio do resumo distingue ausência, zero, segundos, minutos e horas', async () => {
  const values = [[null, 'Sem dados'], [0, '0 s'], [0.3, 'Menos de 1 s'], [38, '38 s'], [120, '2 min'], [3960, '1 h 6 min']];
  let index = 0;
  const h = createHarness('screens/admin/AdminHistorySummaryScreen.js', {
    props: { route: historyRoute(1) }, authContext: verifiedAdminAuth({ httpClient: { get: async () => {
      const data = summary(1, 'Evento do indicador');
      const [meanSeconds] = values[index];
      data.durationA = { population: meanSeconds === null ? 0 : 1, meanSeconds };
      return data;
    } } }),
  });
  try {
    for (const [i, [seconds, formatted]] of values.entries()) {
      index = i;
      if (i) {
        const scroll = h.nodes.find(node => node.type === 'ScrollView');
        h.act(() => scroll.props.refreshControl.props.onRefresh());
      }
      await flush(h);
      const label = `${formatted}. Tempo médio entre a entrada na arena e a última experiência concluída, considerando ${seconds === null ? "0 participações" : "1 participação"}.`;
      assert.ok(h.nodes.some(node => node.props.accessibilityLabel === label), label);
      assert.equal(exactText(h, formatted).length, 1);
    }
  } finally { h.unmount(); }
});
