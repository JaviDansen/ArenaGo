const assert=require('node:assert/strict');
const test=require('node:test');
const path=require('node:path').posix;
const {loadModule,createHarness,nodes,textOf}=require('./helpers/questionnaireHarness.cjs');
const {verifiedAdminAuth}=require('./helpers/adminAuthFixture.cjs');
const modules=new Map();
function load(file){if(!modules.has(file))modules.set(file,loadModule(file,name=>name.startsWith('.')?load(path.join(path.dirname(file),name+'.js')):require(name)).exports);return modules.get(file);}
const {getAdminBi,parseAdminBi}=load('services/adminBiService.js');
const {getAdminEventAudience}=load('services/adminAudienceService.js');
const {formatAdminDuration}=load('screens/admin/formatAdminDuration.js');
const id='abcdef00-0000-4000-8000-000000000001';
const view=()=>({event:{id,name:'Arena teste',timezone:'UTC',effectivePhase:'open'},observedAt:'2026-11-26T12:00:00.000Z',
  overview:{participations:0,arenaEntries:0,completed:0,absent:0},ranking:[],ratings:{count:0,mean:null,distribution:[1,2,3,4,5].map(stars=>({stars,count:0,percent:0}))},
  durationA:{population:0,meanSeconds:null},durationB:{population:0,meanSeconds:null},audience:{ age: { available: false, reason: 'NO_HISTORY' }, gender: { available: false, reason: 'NO_HISTORY' }, games: { available: false, reason: 'NO_HISTORY' } }});
test('ADMIN-10.1 AdminAudience mantém jogos selecionados e disponibilidade no modo padrão',async()=>{
  const data=view();data.audience.games={available:true,items:[{category:id,label:'Jogo canônico',count:1,percent:100}]};
  data.audience.gender={available:false,reason:'INCOMPATIBLE_VERSION'};
  const h=createHarness('screens/admin/components/AdminAudience.js',{props:{audience:data.audience}});
  try {
    for(let i=0;i<15;i++)await h.actAsync(()=>new Promise(done=>setImmediate(done)));
    assert.ok(h.nodes.some(n=>textOf(n).includes('Selecionaram Jogo canônico: 1')));
    assert.ok(h.nodes.some(n=>textOf(n).includes('Versões de questionário incompatíveis.')));
    assert.ok(h.nodes.some(n=>textOf(n).includes('Indisponível por falta de histórico adequado.')));
    assert.ok(h.nodes.some(n=>textOf(n).includes('100.0%')));
    assert.throws(()=>parseAdminBi({...view(),audience:{available:false}},id));
  }finally{h.unmount();}
});
test('ADMIN-09 consulta UUID autenticado e rejeita dados divergentes ou ausentes',async()=>{
  await getAdminBi({get:async(url,options)=>{assert.equal(url,`/admin/events/${id}/bi`);assert.equal(options.auth,true);return view();}},id);
  assert.throws(()=>parseAdminBi({...view(),event:{...view().event,id:'outro'}},id));
  assert.throws(()=>parseAdminBi({...view(),overview:{}},id));
  assert.throws(()=>parseAdminBi({...view(),durationA:{population:0,meanSeconds:0}},id));
});
test('ADMIN-09 tela real apresenta zeros, médias ausentes, perfil bloqueado e retorno ao UUID',async()=>{
  const h=createHarness('screens/admin/AdminRealEventBiScreen.js',{props:{route:{params:{eventId:id}}},
    authContext:verifiedAdminAuth({httpClient:{get:async()=>view()}})});
  try{
    for(let n=0;n<20&&!h.nodes.some(node=>textOf(node).includes('Evento sem participações'));n++)await h.actAsync(()=>new Promise(resolve=>setImmediate(resolve)));
    for(const text of ['Evento sem participações','Sem atendimentos concluídos.','Sem avaliações','Sem população elegível','Perfil do público'])
      assert.ok(h.nodes.some(node=>textOf(node).includes(text)),text);
    assert.ok(!h.nodes.some(node=>textOf(node).includes('Exportar')));
    h.press('Voltar ao evento');
    assert.equal(h.navigationCalls.at(-1).name,'AdminRealEvent');
    assert.equal(h.navigationCalls.at(-1).params.eventId,id);
  }finally{h.unmount();}
});
test('ADMIN-09 foco e foreground invalidam resposta antiga e leitura não sobrepõe',async()=>{
  let resolve, calls=0;
  const waiting=new Promise(done=>{resolve=done;});
  const h=createHarness('screens/admin/AdminRealEventBiScreen.js',{props:{route:{params:{eventId:id}}},authContext:verifiedAdminAuth({httpClient:{get:()=>{calls++;return calls===1?waiting:Promise.resolve(view());}}})});
  const settle=()=>h.actAsync(()=>new Promise(done=>setImmediate(done)));
  try{
    h.setFocused(false);h.setFocused(true);assert.equal(calls,1);
    resolve({...view(),event:{...view().event,name:'Resposta antiga'}});
    for(let n=0;n<10;n++)await settle();
    assert.equal(calls,2);assert.ok(!h.nodes.some(node=>textOf(node).includes('Resposta antiga')));
    h.setAppState('background');h.setAppState('active');
    for(let n=0;n<10;n++)await settle();assert.equal(calls,3);
  }finally{h.unmount();}
});
test('ADMIN-09 atualiza a cada 30 segundos somente com foco e encerra timer ao desmontar',async t=>{
  t.mock.timers.enable({apis:['setInterval']});let calls=0;
  const h=createHarness('screens/admin/AdminRealEventBiScreen.js',{props:{route:{params:{eventId:id}}},authContext:verifiedAdminAuth({httpClient:{get:async()=>{calls++;return view();}}})});
  const settle=()=>h.actAsync(()=>new Promise(done=>setImmediate(done)));
  try{
    for(let n=0;n<10;n++)await settle();assert.equal(calls,1);
    t.mock.timers.tick(30000);for(let n=0;n<10;n++)await settle();assert.equal(calls,2);
    h.setFocused(false);t.mock.timers.tick(60000);assert.equal(calls,2);
  }finally{h.unmount();t.mock.timers.reset();}
});
test('ADMIN-09 atualização manual conserva dados em falha de rede e apaga em negação',async()=>{
  let failure=null;
  const h=createHarness('screens/admin/AdminRealEventBiScreen.js',{props:{route:{params:{eventId:id}}},authContext:verifiedAdminAuth({httpClient:{get:async()=>{if(failure)throw failure;return view();}}})});
  const settle=async()=>{for(let n=0;n<12;n++)await h.actAsync(()=>new Promise(done=>setImmediate(done)));};
  try{
    await settle();failure=new Error('rede indisponível');h.nodes.find(node => node.type === 'ScrollView' && node.props.refreshControl).props.refreshControl.props.onRefresh();await settle();
    assert.ok(h.nodes.some(node=>textOf(node).includes('Dados desatualizados')));
    assert.ok(h.nodes.some(node=>textOf(node).includes('Arena teste')));
    failure={status:403};h.nodes.find(node => node.type === 'ScrollView' && node.props.refreshControl).props.refreshControl.props.onRefresh();await settle();
    assert.ok(!h.nodes.some(node=>textOf(node).includes('Arena teste')));
  }finally{h.unmount();}
});
for(const change of ['event','account','unmount'])test(`ADMIN-09 resposta pendente não vaza após ${change}`,async()=>{
  let resolve;const pending=new Promise(done=>{resolve=done;});
  let calls=0;const client={get:()=>++calls===1?pending:new Promise(()=>{})};
  const h=createHarness('screens/admin/AdminRealEventBiScreen.js',{props:{route:{params:{eventId:id}}},authContext:verifiedAdminAuth({httpClient:client})});
  try{
    if(change==='event')h.setProps({route:{params:{eventId:'abcdef00-0000-4000-8000-000000000002'}}});
    if(change==='account')h.setAuthContext(verifiedAdminAuth({httpClient:client,user:{id:'abcdef00-0000-4000-8000-000000000099',sessionId:'another'}}));
    if(change==='unmount')h.unmount();
    resolve(view());for(let n=0;n<12;n++)await h.actAsync(()=>new Promise(done=>setImmediate(done)));
    assert.ok(!h.nodes.some(node=>textOf(node).includes('Arena teste')));
  }finally{h.unmount();}
});

const secondId = 'abcdef00-0000-4000-8000-000000000002';
const routeFor = eventId => ({ route: { params: { eventId } } });
const flush = h => h.actAsync(() => new Promise(resolve => setImmediate(resolve)));
const has = (h, text) => h.nodes.some(node => node.type === 'Text' && textOf(node) === text);
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const cardTexts = (h, key) => {
  const card = h.nodes.find(node => node.type === 'View' && node.props.testID === `admin-bi-${key}`);
  assert.ok(card, key);
  return nodes(card).filter(node => node.type === 'Text').map(textOf);
};
const audienceKeys = ['age', 'gender', 'education', 'games', 'marketKnowledge', 'marketInterest'];
const audienceTitles = ['Faixa etária', 'Gênero', 'Escolaridade', 'Jogos contemplados pelo questionário',
  'Conhecimento do mercado de jogos', 'Interesse no mercado de jogos'];
const unavailable = (reason = 'NO_HISTORY') => ({ available: false, denominator: null, reason });
const available = label => ({ available: true, denominator: 8, items: [{ category: 'official', label, count: 2, percent: 24.9 }] });
const fullAudience = (eventId, overrides = {}) => ({ eventId,
  audience: { ...Object.fromEntries(audienceKeys.map(key => [key, unavailable()])), ...overrides } });
const bi = (get, eventId = id, focused = true) => createHarness('screens/admin/AdminRealEventBiScreen.js', {
  focused, props: routeFor(eventId), authContext: verifiedAdminAuth({ httpClient: { get } }),
});
const details = (get, eventId = id) => createHarness('screens/admin/AdminEventBiAudienceScreen.js', {
  props: routeFor(eventId), authContext: verifiedAdminAuth({ httpClient: { get } }),
});

test('REF03 T06-R2 foco repetido preserva leitura inicial pendente e concluída', async () => {
  const pending = deferred();
  let calls = 0;
  const h = bi(() => { calls++; return pending.promise; });
  try {
    assert.equal(calls, 1);
    assert.ok(!has(h, 'Arena teste'));
    h.setFocused(true);
    assert.equal(calls, 1);
    pending.resolve(view());
    await flush(h);
    assert.equal(calls, 1);
    assert.ok(has(h, 'Arena teste'));
    h.setFocused(true);
    await flush(h);
    assert.equal(calls, 1);
    assert.ok(has(h, 'Arena teste'));
  } finally { h.unmount(); }
});

test('REF03 T06-R2 montagem sem foco consulta no primeiro foco e após retorno legítimo', async () => {
  const initial = deferred(), returning = deferred();
  const responses = [initial.promise, returning.promise];
  let calls = 0;
  const h = bi(() => responses[calls++], id, false);
  try {
    await flush(h);
    assert.equal(calls, 0);
    h.setFocused(true);
    assert.equal(calls, 1);
    initial.resolve(view());
    await flush(h);
    assert.ok(has(h, 'Arena teste'));
    h.setFocused(false);
    assert.equal(calls, 1);
    h.setFocused(true);
    assert.equal(calls, 2);
    returning.resolve({ ...view(), event: { ...view().event, name: 'Arena no retorno' } });
    await flush(h);
    assert.equal(calls, 2);
    assert.ok(has(h, 'Arena no retorno') && !has(h, 'Arena teste'));
  } finally { h.unmount(); }
});

test('REF03 T06-R2 troca de evento consulta o novo contexto com o anterior pendente', async () => {
  const old = deferred(), next = deferred();
  const calls = [];
  const oldPath = `/admin/events/${id}/bi`, nextPath = `/admin/events/${secondId}/bi`;
  const h = bi((url, options) => {
    assert.equal(options.auth, true);
    calls.push(url);
    return url === oldPath ? old.promise : next.promise;
  });
  try {
    assert.deepEqual(calls, [oldPath]);
    h.setProps(routeFor(secondId));
    assert.deepEqual(calls, [oldPath, nextPath]);
    next.resolve({ ...view(), event: { ...view().event, id: secondId, name: 'Arena do novo contexto' } });
    await flush(h);
    assert.ok(has(h, 'Arena do novo contexto'));
    old.resolve(view());
    await flush(h);
    assert.ok(has(h, 'Arena do novo contexto') && !has(h, 'Arena teste'));
    assert.deepEqual(calls, [oldPath, nextPath]);
  } finally { h.unmount(); }
});

test('REF03 T06.1 BI separa únicos, totais e entradas e aceita respostas anteriores', async () => {
  const data = view();
  data.overview = { participations: 9, arenaEntries: 6, uniqueParticipants: 5, completed: 3, absent: 2 };
  const legacy = { ...view(), overview: { ...view().overview, participations: 9, arenaEntries: 6 } };
  const variants = [[data, '5'], [legacy, 'Indisponível'],
    [{ ...data, overview: { ...data.overview, uniqueParticipants: null } }, 'Indisponível'],
    [{ ...view(), overview: { ...view().overview, uniqueParticipants: 0 } }, '0']];
  for (const [response, label] of variants) {
    assert.equal(parseAdminBi(response, id).overview.arenaEntries, response.overview.arenaEntries);
    assert.equal(parseAdminBi(response, id).overview.uniqueParticipants, response.overview.uniqueParticipants ?? null);
    const h = bi(async () => response);
    try {
      await flush(h);
      assert.deepEqual(cardTexts(h, 'uniqueParticipants'), [label, 'Participações únicas']);
      assert.deepEqual(cardTexts(h, 'participations'), [String(response.overview.participations), 'Participações registradas']);
      assert.deepEqual(cardTexts(h, 'completed'), [String(response.overview.completed), 'Atendimentos concluídos']);
      assert.deepEqual(cardTexts(h, 'absent'), [String(response.overview.absent), 'Ausências registradas']);
      assert.equal(has(h, 'Entradas na Arena'), false);
      assert.ok(has(h, 'Sem atendimentos concluídos.') && has(h, 'Sem avaliações'));
    } finally { h.unmount(); }
  }
  for (const value of [-1, 1.2, 10, Infinity, '5']) {
    assert.throws(() => parseAdminBi({ ...data, overview: { ...data.overview, uniqueParticipants: value } }, id), /BI inválida/);
  }
});

test('REF03 T06.1 duração A e B usam médias e populações independentes e o formatador do Histórico', async () => {
  const samples = [[0, '0 s'], [0.5, 'Menos de 1 s'], [45, '45 s'], [182, '3 min'], [3720, '1 h 2 min']];
  const labelA = 'Tempo médio da entrada até a última experiência concluída';
  const labelB = 'Tempo médio da entrada até a saída voluntária';
  for (const [seconds, expected] of samples) {
    assert.equal(formatAdminDuration(seconds), expected);
    const data = view();
    data.overview = { ...data.overview, participations: 5, arenaEntries: 5, completed: 3 };
    data.durationA = { population: 3, meanSeconds: seconds };
    if (seconds !== 0) data.durationB = { population: 2, meanSeconds: 16 };
    const h = bi(async () => data);
    try {
      await flush(h);
      assert.deepEqual(cardTexts(h, 'durationA'), [labelA, expected, 'Indicador A · 3 participações elegíveis']);
      assert.deepEqual(cardTexts(h, 'durationB'), seconds === 0
        ? [labelB, 'Sem população elegível', 'Indicador B · 0 participações elegíveis']
        : [labelB, '16 s', 'Indicador B · 2 participações elegíveis']);
    } finally { h.unmount(); }
  }
  assert.equal(formatAdminDuration(null), 'Sem dados');
});

test('REF03 T06.1 abrir perfil invalida atualização pendente e retorno revalida o BI antes de exibir dados', async () => {
  const old = deferred(), returning = deferred(), recovered = deferred(), afterDiscard = deferred();
  const data = { ...view(), ranking: [{ id: secondId, name: 'Experiência oficial', completed: 1, percent: 100 }],
    ratings: { count: 1, mean: 4, distribution: view().ratings.distribution.map(row => row.stars === 4
      ? { ...row, count: 1, percent: 100 } : row) } };
  const responses = [Promise.resolve(data), old.promise, returning.promise, recovered.promise, afterDiscard.promise];
  let calls = 0;
  const h = bi((path, options) => {
    assert.equal(path, `/admin/events/${id}/bi`);
    assert.equal(options.auth, true);
    return responses[calls++];
  });
  try {
    await flush(h);
    assert.ok(has(h, 'Experiência oficial') && has(h, '4,0 / 5'));
    h.act(() => { void h.nodes.find(node => node.type === 'ScrollView' && node.props.refreshControl).props.refreshControl.props.onRefresh(); });
    assert.equal(calls, 2);
    h.act(() => h.press('Ver mais sobre o perfil do público'));
    assert.deepEqual(JSON.parse(JSON.stringify(h.navigationCalls)), [
      { type: 'navigate', name: 'AdminEventBiAudience', params: { eventId: id } },
    ]);
    h.setFocused(false);
    h.setFocused(true);
    h.setFocused(true);
    assert.equal(calls, 2);
    assert.ok(!has(h, 'Arena teste') && !has(h, 'Experiência oficial'));
    old.resolve({ ...data, event: { ...data.event, name: 'Resposta anterior ao perfil' } });
    await flush(h);
    assert.equal(calls, 3);
    assert.ok(!has(h, 'Resposta anterior ao perfil') && !has(h, 'Experiência oficial'));
    returning.reject({ status: 403 });
    await flush(h);
    assert.ok(has(h, 'BI indisponível') && !has(h, 'Arena teste'));
    h.act(() => { void h.nodes.find(node => node.type === 'ScrollView' && node.props.refreshControl).props.refreshControl.props.onRefresh(); });
    recovered.resolve(data);
    await flush(h);
    assert.equal(calls, 4);
    assert.ok(has(h, 'Arena teste') && has(h, 'Experiência oficial'));
    h.setFocused(true);
    await flush(h);
    assert.equal(calls, 4);

    // O descarte também encerra o ciclo quando não há notificação de blur.
    h.act(() => h.press('Ver mais sobre o perfil do público'));
    assert.equal(h.navigationCalls.length, 2);
    assert.ok(!has(h, 'Arena teste'));
    h.setFocused(true);
    h.setFocused(true);
    assert.equal(calls, 5);
    assert.ok(!has(h, 'Arena teste'));
    afterDiscard.resolve(data);
    await flush(h);
    assert.equal(calls, 5);
    assert.ok(has(h, 'Arena teste') && has(h, 'Experiência oficial'));
  } finally { h.unmount(); }
});

test('REF03 T06.1 leitor de público exige identidade, seis dimensões e denominadores válidos', async () => {
  const read = result => getAdminEventAudience({ async get(url, options) {
    assert.equal(url, `/admin/events/${id}/audience`);
    assert.equal(options.auth, true);
    return result;
  } }, id);
  const data = fullAudience(id, { education: available('Escolaridade oficial') });
  const decoded = await read(data);
  assert.deepEqual(JSON.parse(JSON.stringify(decoded)), data.audience);
  for (const invalid of [fullAudience(secondId), fullAudience(id, { games: undefined }),
    fullAudience(id, { education: { ...data.audience.education, denominator: 1 } }),
    fullAudience(id, { age: { ...unavailable(), denominator: 0 } }),
    fullAudience(id, { age: { ...available('Inválida'), items: [{ category: 'a', label: 'A', count: 1, percent: 101 }] } })]) {
    await assert.rejects(read(invalid), /perfil do público inválida/);
  }
});

test('REF03 T06.1 detalhes tratam carregamento, falha, retry único, seis dimensões e recusa', async () => {
  const flights = [deferred(), deferred(), deferred(), deferred()];
  let calls = 0;
  const h = details((path, options) => {
    assert.equal(path, `/admin/events/${id}/audience`);
    assert.equal(options.auth, true);
    return flights[calls++].promise;
  });
  try {
    assert.equal(calls, 1);
    assert.ok(has(h, 'Carregando perfil do público...'));
    flights[0].reject({ status: 503 });
    await flush(h);
    assert.ok(has(h, 'Perfil do público indisponível'));
    h.act(() => { h.press('Tentar novamente'); h.press('Tentar novamente'); });
    assert.equal(calls, 2);
    flights[1].resolve(fullAudience(id, { age: available('Categoria oficial'), gender: unavailable('INCOMPATIBLE_VERSION'),
      games: unavailable('INSUFFICIENT_SAMPLE') }));
    await flush(h);
    for (const label of audienceTitles) assert.ok(has(h, label), label);
    for (const label of ['Categoria oficial: 2 · 24.9%', 'Base: 8 pessoas com respostas válidas.',
      'Versões de questionário incompatíveis.', 'Amostra insuficiente para divulgação.', 'Sem respostas com histórico válido.']) {
      assert.ok(has(h, label), label);
    }
    h.setFocused(false);
    assert.equal(has(h, 'Categoria oficial: 2 · 24.9%'), false);
    h.setFocused(true);
    flights[2].reject({ status: 403 });
    await flush(h);
    assert.ok(has(h, 'Sua sessão não permite esta consulta. Entre novamente.'));
    assert.ok(audienceTitles.every(label => !has(h, label)));
    h.act(() => h.press('Tentar novamente'));
    flights[3].resolve(fullAudience(id, { age: available('Nova leitura autorizada') }));
    await flush(h);
    assert.equal(calls, 4);
    assert.ok(has(h, 'Nova leitura autorizada: 2 · 24.9%'));
  } finally { h.unmount(); }
});

for (const change of ['evento', 'foco', 'conta', 'desmontagem']) {
  test(`REF03 T06.1 detalhes descartam sucesso antigo após troca de ${change}`, async () => {
    const old = deferred(), fresh = deferred(), calls = [];
    const client = { get(path) { calls.push(path); return calls.length === 1 ? old.promise : fresh.promise; } };
    const h = details(client.get);
    try {
      assert.equal(calls.length, 1);
      if (change === 'evento') h.setProps(routeFor(secondId));
      if (change === 'foco') { h.setFocused(false); h.setFocused(true); }
      if (change === 'conta') h.setAuthContext(verifiedAdminAuth({ httpClient: client,
        user: { id: secondId, sessionId: 'nova-sessao' } }));
      if (change === 'desmontagem') h.unmount();
      const target = change === 'evento' ? secondId : id;
      if (change !== 'desmontagem') {
        assert.deepEqual(calls, [`/admin/events/${id}/audience`, `/admin/events/${target}/audience`]);
        fresh.resolve(fullAudience(target, { age: available('Contexto atual') }));
        await flush(h);
        assert.ok(has(h, 'Contexto atual: 2 · 24.9%'));
      }
      old.resolve(fullAudience(id, { age: available('Contexto antigo') }));
      await flush(h);
      assert.equal(has(h, 'Contexto antigo: 2 · 24.9%'), false);
      if (change === 'desmontagem') assert.equal(calls.length, 1);
      else assert.ok(has(h, 'Contexto atual: 2 · 24.9%'));
    } finally { h.unmount(); }
  });
}
