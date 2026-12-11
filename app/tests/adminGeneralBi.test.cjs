const assert = require('node:assert/strict');
const test = require('node:test');
const { createHarness, loadModule, nodes, textOf } = require('./helpers/questionnaireHarness.cjs');
const { verifiedAdminAuth } = require('./helpers/adminAuthFixture.cjs');

const events = [1,2,3,4].map(n => ({
  id:'abcdef00-0000-4000-8000-'+String(n).padStart(12,'0'), name:'Evento '+n,
  timezone:'America/Sao_Paulo', startDate:'2026-12-01', arenaEntries:n, completed:0,
  ratings:{count:0,mean:null,distribution:[1,2,3,4,5].map(stars=>({stars,count:0,percent:0}))},
  ranking:[],
}));
const unavailable = {available:false,reason:'NO_HISTORY'};
const contents = {
  csv: Buffer.from('\ufeff"Seção";"Evento";"Indicador ou categoria";"Valor";"Percentual"\r\n' +
    '"Eventos";"Evento 1";"Participações efetivas";"2";""\r\n', 'utf8').toString('base64'),
  pdf: Buffer.from([
    '%PDF-1.4\n',
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Count 1 /Kids [3 0 R] >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Length 63 >>\nstream\nBT /F1 12 Tf 42 790 Td (ArenaGO - Comparacao de eventos) Tj ET\nendstream\nendobj\n',
    'xref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000311 00000 n \n',
    'trailer\n<< /Size 6 /Root 1 0 R >>\n',
    'startxref\n423\n%%EOF\n',
  ].join(''), 'ascii').toString('base64'),
};
function report(input, selected = events) {
  const {mode,eventIds,...period} = input;
  return {
    mode,period,observedAt:'2026-12-02T12:00:00Z',
    events:eventIds ? selected.filter(event=>eventIds.includes(event.id)) : selected,
    arenaEntries:10,completed:0,uniquePeople:4,ratings:events[0].ratings,ranking:[],
    durationA:{population:0,meanSeconds:null},durationB:{population:0,meanSeconds:null},
    audience:{age:unavailable,gender:unavailable,games:unavailable},
  };
}
const settle = async h => { for(let i=0;i<10;i++) await h.actAsync(()=>new Promise(resolve=>setImmediate(resolve))); };
const visible = (h,text) => h.nodes.some(node=>textOf(node).includes(text));
const screen = (client, options) => createHarness('screens/admin/AdminGeneralBiScreen.js',{
  ...options,
  authContext:verifiedAdminAuth({httpClient:client}),
});
const press = (h,label) => h.act(()=>h.press(label));
const verticalScroll = h => h.nodes.find(node=>node.type==='ScrollView' && !node.props.horizontal && node.props.onScroll);
const horizontalScroll = h => h.nodes.find(node=>node.type==='ScrollView' && node.props.horizontal && node.props.onScroll);
function scrollTo(h,y) {
  h.act(()=>verticalScroll(h).props.onScroll({nativeEvent:{contentOffset:{x:0,y}}}));
}

test('ADMIN-11 aba alterna indicadores, filtra e limita o comparativo a três eventos',async()=>{
  const requests = [];
  const h=screen({
    get:async (url, options)=>{assert.match(url,/^\/admin\/bi\/events\?period=(90|30)/);assert.equal(options.auth,true);return {items:events,nextOffset:null};},
    post:async (url,input,options)=>{assert.equal(url,'/admin/bi/report');assert.equal(options.auth,true);requests.push(input);return report(input);},
  });
  try {
    await settle(h); assert.ok(visible(h,'Resumo geral')); assert.ok(visible(h,'Sem avaliações'));
    assert.ok(visible(h,'Tempo de permanência'));
    press(h,'Ver indicadores de duração');assert.ok(visible(h,'Indisponível'));
    assert.ok(!h.nodes.some(node=>node.type==='Text' && ['ADMIN','BUSINESS INTELLIGENCE'].includes(textOf(node))));
    assert.ok(h.nodes.some(node=>node.type==='Image' && node.props.accessibilityLabel==='ArenaGO'));
    press(h,'Voltar ao BI');
    press(h,'Comparar eventos');await settle(h);
    assert.ok(visible(h,'Selecione pelo menos dois'));
    press(h,'Escolher eventos');await settle(h);
    for (const n of [1,2,3]) { press(h,'Evento '+n+' · 01/12/2026');await settle(h); }
    assert.equal(requests.at(-1).eventIds.length,3);assert.ok(visible(h,'Comparativo geral'));
    const fourth=h.nodes.find(node=>node.type==='Pressable' && node.props.accessibilityLabel==='Evento 4 · 01/12/2026');
    assert.equal(fourth.props.disabled,true);
    press(h,'Remover Evento 2 · 01/12/2026');await settle(h);
    assert.equal(requests.at(-1).eventIds.length,2);
    press(h,'Período, Últimos 90 dias');press(h,'Últimos 30 dias');await settle(h);
    assert.ok(visible(h,'0 de 3 eventos'));
    assert.ok(!visible(h,'Comparativo geral'));
  } finally { h.unmount(); }
});

test('ADMIN-11 permanência mostra médias consolidadas e por evento com bases independentes', async () => {
  const empty = {population:0,meanSeconds:null};
  const selected = [
    {...events[0], arenaEntries:10, durationA:{population:8,meanSeconds:4800}, durationB:{population:10,meanSeconds:2100}},
    {...events[1], startDate:'2026-12-02', durationA:{population:1,meanSeconds:0}, durationB:empty},
    {...events[2], durationA:empty, durationB:empty},
  ];
  const requests = [];
  const h = screen({
    get:async()=>({items:selected,nextOffset:null}),
    post:async(_url,input)=>{
      requests.push(input);
      const scope = input.period === '30' ? selected.slice(1) : selected;
      const result = report(input,scope);
      return {
        ...result,
        arenaEntries:result.events.reduce((total,event) => total + event.arenaEntries,0),
        durationA:result.events.length===3 ? {population:9,meanSeconds:38400/9} : result.events[0].durationA,
        durationB:result.events[0].durationB,
      };
    },
  });
  const title = 'Tempo de permanência';
  const detailLabel = 'Ver indicadores de duração';
  const lastLabel = 'Até o último atendimento';
  const exitLabel = 'Até a saída voluntária';
  const renderedText = element => nodes(element).filter(node => node.type === 'Text').map(textOf);
  const isText = (node, label) => node?.type === 'Text' && textOf(node) === label;
  const directChildren = node => [node?.props?.children].flat();
  const viewWithText = label => h.nodes.find(node => node.type === 'View' &&
    directChildren(node).some(child => isText(child, label)));
  const cardWithHeading = label => h.nodes.find(node => node.type === 'View' &&
    directChildren(node).some(child => child?.type === 'View' && directChildren(child).some(text =>
      isText(text, label) && text.props.accessibilityRole === 'header')));
  const assertVisible = label => assert.ok(h.nodes.some(node => isText(node, label)), label);
  function stayDashboard() {
    const card = h.nodes.find(node => node.type === 'View' && Array.isArray(node.props.children) &&
      node.props.children.some(child => child?.props?.title === title));
    assert.ok(card, 'card de permanência');
    return card;
  }
  function openStayDetails(card) {
    const link = nodes(card).find(node => node.type === 'Pressable' &&
      node.props.accessibilityLabel === detailLabel && renderedText(node).includes('Ver mais'));
    assert.ok(link, detailLabel);
    assert.notEqual(link.props.disabled, true);
    h.act(() => link.props.onPress());
  }
  try {
    await settle(h);
    const dashboard = stayDashboard();
    assert.deepEqual(renderedText(dashboard), [title, 'Ver mais',
      lastLabel, '1h 11min', 'Média de 9 participações',
      exitLabel, '35min', 'Média de 10 participações']);
    openStayDetails(dashboard);
    const last = cardWithHeading(lastLabel);
    const exit = cardWithHeading(exitLabel);
    assert.ok(last && exit && last !== exit);
    assert.deepEqual(renderedText(last), [lastLabel, '1h 11min', 'Média de 9 participações']);
    assert.deepEqual(renderedText(exit), [exitLabel, '35min', 'Média de 10 participações']);
    assertVisible('Cada indicador considera apenas participações com registros válidos para seu cálculo.');
    assertVisible('Permanência por evento');
    const first = 'Evento 1 · 01/12/2026';
    const second = 'Evento 2 · 02/12/2026';
    const third = 'Evento 3 · 01/12/2026';
    const secondRow = [second, lastLabel, '0min', '1 participação',
      exitLabel, 'Indisponível', '0 participações'];
    assert.deepEqual(renderedText(viewWithText(first)), [first,
      lastLabel, '1h 20min', '8 participações', exitLabel, '35min', '10 participações']);
    assert.deepEqual(renderedText(viewWithText(second)), secondRow);
    assert.deepEqual(renderedText(viewWithText(third)), [third,
      lastLabel, 'Indisponível', '0 participações', exitLabel, 'Indisponível', '0 participações']);
    press(h,'Voltar ao BI');
    assertVisible('Resumo geral');
    press(h,'Período, Últimos 90 dias');press(h,'Últimos 30 dias');await settle(h);
    press(h,'Todos os eventos');await settle(h);
    press(h,second);await settle(h);
    assert.deepEqual(structuredClone(requests.at(-1)), {mode:'overview',period:'30',eventIds:[selected[1].id]});
    openStayDetails(stayDashboard());
    assert.deepEqual(renderedText(viewWithText(second)), secondRow);
    assert.equal(viewWithText(first),undefined);
    assert.equal(viewWithText(third),undefined);
  } finally { h.unmount(); }
});

test('ADMIN-11 esconde dados de filtros antigos e permite recuperar falhas',async()=>{
  let resolveOld;
  const h=screen({post:async (_url,input)=>{
    if(input.period==='90')return new Promise(resolve=>{resolveOld=()=>resolve(report(input,[{...events[0],name:'Nome antigo'}]));});
    return report(input,[]);
  }});
  try {
    press(h,'Período, Últimos 90 dias');press(h,'Últimos 30 dias');
    resolveOld();await settle(h);
    assert.ok(!visible(h,'Nome antigo'));
    assert.ok(visible(h,'Nenhum evento encontrado para os filtros'));
  } finally { h.unmount(); }

  let error = {status:503};
  const retry=screen({post:async (_url,input)=>{if(error)throw error;return report(input);}});
  try {
    await settle(retry);assert.ok(visible(retry,'Indicadores indisponíveis'));
    error=null;press(retry,'Tentar novamente');await settle(retry);assert.ok(visible(retry,'Resumo geral'));
    error={status:403};retry.setFocused(false);retry.setFocused(true);await settle(retry);
    assert.ok(visible(retry,'Acesso ao BI indisponível'));assert.ok(!visible(retry,'Resumo geral'));
  } finally { retry.unmount(); }
});

test('ADMIN-11 PDF/CSV usam filtros ativos, autenticação e nomes de arquivo restritos',async()=>{
  const helpers = {
    './adminAudienceService':{validAudience:()=>true},
    './adminBiService':{validBiDuration:()=>true,validBiRanking:()=>true,validBiRatings:()=>true},
  };
  const { getGeneralBiFile, validBiDate } = loadModule('services/adminGeneralBiService.js',name=>helpers[name]).exports;
  assert.equal(validBiDate('2024-02-29'),true);
  assert.equal(validBiDate('2026-02-29'),false);
  for(const format of ['pdf','csv']) {
    const input={mode:'comparison',period:'30',eventIds:events.slice(0,2).map(event=>event.id)};
    let filename='arenago-bi-comparison-2026-12-01.'+format;
    const client={post:async(url,body,options)=>{
      assert.equal(url,'/admin/bi/export');assert.equal(body.report,input);assert.equal(body.format,format);assert.equal(options.auth,true);
      return {filename,mimeType:format==='pdf'?'application/pdf':'text/csv',encoding:'base64',content:contents[format]};
    }};
    const result = await getGeneralBiFile(client,input,format);
    assert.equal(result.filename,filename);
    assert.equal(result.content,contents[format]);
    filename='../private.'+format;
    await assert.rejects(getGeneralBiFile(client,input,format),/Resposta inválida/);
  }
});

for (const invalidation of ['filtro', 'foreground']) test('ADMIN-11 invalida exportação por ' + invalidation,async()=>{
  let release, exportCalls=0, signal;
  const h=screen({post:async (url,input,options)=>{
    if(url==='/admin/bi/report')return report(input);
    assert.equal(url,'/admin/bi/export');assert.equal(input.format,'pdf');assert.equal(input.report.period,'90');
    exportCalls++;signal=options.signal;
    return new Promise(resolve=>{release=resolve;});
  }});
  try {
    await settle(h);
    press(h,'Baixar relatório');
    const pdf=h.nodes.find(node=>node.type==='Pressable' && node.props.accessibilityLabel==='PDF');
    h.act(()=>{pdf.props.onPress();pdf.props.onPress();});
    assert.equal(exportCalls,1);
    if (invalidation === 'filtro') {
      press(h,'Período, Últimos 90 dias');press(h,'Últimos 30 dias');
    } else {
      h.setAppState('background');
      h.setAppState('active');
    }
    assert.equal(signal.aborted,true);
    release({filename:'arenago-bi-overview-2026-12-02.pdf',mimeType:'application/pdf',encoding:'base64',content:contents.pdf});
    await settle(h);
    assert.ok(!visible(h,'Preparando arquivo'));
    assert.ok(!visible(h,'Falha ao exportar'));
    assert.ok(visible(h,'Resumo geral'));
  } finally { h.unmount(); }
});

test('ADMIN-11 resposta da sessão anterior é descartada antes da renderização',async()=>{
  let finish;
  const h=screen({post:async (_url,input)=>new Promise(resolve=>{
    finish=()=>resolve(report(input,[{...events[0],name:'Evento da sessão anterior'}]));
  })});
  try {
    h.setAuthContext(verifiedAdminAuth({
      user:{id:events[1].id,sessionId:'another-session'},
      httpClient:{post:async(_url,input)=>report(input,[{...events[1],name:'Evento da sessão atual'}])},
    }));
    finish();
    await settle(h);
    assert.ok(visible(h,'Evento da sessão atual'));
    assert.ok(!visible(h,'Evento da sessão anterior'));
  } finally { h.unmount(); }
});

for(const outcome of ['dismissed','failed','obsolete']) test('ADMIN-11 remove arquivo temporário após '+outcome,async()=>{
  let present=false,shared=0,written=0,current=true;
  class Directory { create(){present=true;} get exists(){return present;} delete(){present=false;} }
  class File { uri='file:///cache/report.csv'; create(){}
    async write(value,options){written++;assert.equal(value,contents.csv);assert.equal(options.encoding,'base64');if(outcome==='obsolete')current=false;} }
  const modules = {
    'expo-file-system':{Directory,File,Paths:{cache:'cache'}},
    'expo-crypto':{randomUUID:()=> 'unique'},
    'expo-sharing':{isAvailableAsync:async()=>true,shareAsync:async()=>{
      shared++;if(outcome==='failed')throw new Error('share failed');
    }},
  };
  const {shareAdminGeneralBi}=loadModule('services/shareAdminGeneralBi.js',name=>modules[name]).exports;
  const attempt=shareAdminGeneralBi({filename:'report.csv',content:contents.csv,mimeType:'text/csv'},()=>current);
  if(outcome==='failed')await assert.rejects(attempt,/share failed/);
  else await attempt;
  assert.equal(written,1);assert.equal(shared,outcome==='obsolete'?0:1);assert.equal(present,false);
});

test('ADMIN-11 detalha percentuais de experiências homônimas em eventos de mesmo nome e data', async () => {
  const homonyms = events.slice(0,2).map(event => ({...event, name:'Arena Centro'}));
  const ids = events.slice(2).map(event => event.id);
  const ranking = homonyms.map((event,index) => ({
    id:ids[index], name:'Simulador', kind:'experience', eventId:event.id, eventName:event.name,
    completed:index===0?3:1, percent:index===0?75:25,
    byEvent:[{eventId:event.id,completed:index===0?3:1}],
  }));
  const h = screen({post: async (_url,input) => ({...report(input,homonyms),completed:4,ranking})});
  try {
    await settle(h);
    press(h,'Ver ranking detalhado');
    for (const [index,item] of ranking.entries()) {
      const origin = 'Arena Centro · 01/12/2026 · '+homonyms[index].id;
      const totals = item.completed+(index===0?' · 75,0%':' · 25,0%');
      const label = 'Detalhar · Simulador · ' + origin;
      assert.ok(h.nodes.some(node => node.type==='Pressable' && node.props.accessibilityLabel===label &&
        textOf(node).includes(totals)),origin);
      press(h,label);
      assert.ok(visible(h,'Detalhe da experiência'));
      assert.ok(visible(h,item.completed+' concluídos'));
      press(h,'Voltar ao ranking');
    }
  } finally { h.unmount(); }
});

test('ADMIN-11 distingue experiências personalizadas homônimas no mesmo evento', async () => {
  const [event] = events;
  const experiences = events.slice(1,4).map(({id},index)=>({
    id, name:index===2 ? 'Outra experiência' : 'Simulador', kind:'experience', eventId:event.id, eventName:event.name,
    completed:3-index, percent:(3-index)*100/6, byEvent:[{eventId:event.id,completed:3-index}],
  }));
  const h = screen({post:async(_url,input)=>({...report(input,[event]),completed:6,ranking:experiences})});
  try {
    await settle(h);
    for (const item of experiences.slice(0,2)) assert.ok(visible(h,'Experiência '+item.id));
    assert.ok(!visible(h,experiences[2].id));
    press(h,'Ver ranking detalhado');
    for (const item of experiences.slice(0,2)) {
      const identifier = 'Experiência '+item.id;
      const label = 'Detalhar · Simulador · '+event.name+' · 01/12/2026 · '+identifier;
      const row = h.nodes.find(node=>node.type==='Pressable' && node.props.accessibilityLabel===label);
      assert.ok(row && textOf(row).includes(identifier));
      press(h,label);
      assert.ok(visible(h,'Detalhe da experiência'));
      assert.ok(visible(h,identifier));
      assert.ok(visible(h,item.completed+' concluídos'));
      press(h,'Voltar ao ranking');
    }
    assert.ok(!visible(h,experiences[2].id));
  } finally { h.unmount(); }
});

test('ADMIN-11 resume o ranking no Top 3 e apresenta o perfil em grupos recolhíveis', async () => {
  const one = (label, denominator=1) => ({available:true,denominator,
    items:[{category:label,label,count:denominator,percent:100}]});
  const audienceDetails = {
    age:{...unavailable,denominator:null}, gender:{...unavailable,denominator:null},
    education:one('Superior'), games:one('Canônico',2), marketKnowledge:one('Conheço um pouco.'),
    marketInterest:{available:false,reason:'INCOMPATIBLE_VERSION',denominator:null},
  };
  const h = screen({post:async(_url,input)=>({...report(input),completed:4,audienceDetails,
    ranking:events.map((event,index)=>({id:event.id,kind:'template',eventId:null,eventName:null,
      name:'Modelo '+(index+1),completed:1,percent:25,byEvent:[{eventId:event.id,completed:1}]}))})});
  try {
    await settle(h);
    assert.ok(visible(h,'Modelo 3'));
    assert.ok(visible(h,'1 · 25,0%'));
    assert.ok(!visible(h,'Modelo 4'));
    press(h,'Ver ranking detalhado');
    assert.ok(visible(h,'Modelo 4'));
    press(h,'Voltar ao BI');
    press(h,'Ver perfil detalhado');
    assert.ok(visible(h,'Escolaridade'));
    assert.ok(visible(h,'1 · 100,0%'));
    assert.ok(!visible(h,'Canônico'));
    press(h,'Jogos selecionados');
    assert.ok(visible(h,'Canônico'));
    assert.ok(visible(h,'Base: 2 pessoas com respostas válidas.'));
    press(h,'Mercado de games');
    assert.ok(visible(h,'Conheço um pouco.'));
    assert.ok(visible(h,'Versões do questionário incompatíveis.'));
    press(h,'Dados demográficos');
    assert.ok(!visible(h,'Escolaridade'));
    press(h,'Voltar ao BI');
    assert.ok(visible(h,'Resumo geral'));
  } finally { h.unmount(); }
});

test('ADMIN-11 abre evolução e avaliações compactas e volta ao mesmo período e posição', async () => {
  const name = 'Campeonato ArenaGO com nome longo para a tela de evolução';
  const ratings = {count:1005,mean:4.5,distribution:[0,0,0,502,503].map((count,index)=>({
    stars:index+1,count,percent:count*100/1005,
  }))};
  const requests = [];
  const h = screen({post:async(_url,input)=>{
    requests.push(input.period);
    return {...report(input,[{...events[0],name,arenaEntries:12345,totalParticipations:23456,uniqueParticipants:3456},...events.slice(1)]),ratings};
  }},{fontScale:2});
  try {
    await settle(h);
    press(h,'Período, Últimos 90 dias');
    press(h,'Últimos 30 dias');
    await settle(h);
    const clippedLabel = h.nodes.find(node=>node.type==='Text' && textOf(node)===name && node.props.numberOfLines===2);
    assert.ok(clippedLabel);
    assert.ok(horizontalScroll(h));
    assert.ok(visible(h,'12.345'));
    scrollTo(h,280);
    h.act(()=>horizontalScroll(h).props.onScroll({nativeEvent:{contentOffset:{x:120,y:0}}}));
    press(h,'Ver evolução detalhada');
    const detail = h.nodes.find(node => node.type === 'View' && [node.props.children].flat().some(child =>
      child?.type === 'Text' && textOf(child) === name));
    assert.ok(detail);
    const texts = nodes(detail).filter(node => node.type === 'Text').map(textOf);
    assert.deepEqual(texts, [name,'01/12/2026','12.345','Entradas efetivas na Arena','3.456','Participações únicas']);
    assert.ok(h.nodes.some(node => node.type === 'Text' && textOf(node) === '—'), 'sem dados oficiais na resposta legada');
    assert.equal(verticalScroll(h).props.contentOffset.y,0);
    press(h,'Voltar ao BI');
    assert.equal(verticalScroll(h).props.contentOffset.y,280);
    assert.equal(horizontalScroll(h).props.contentOffset.x,120);
    assert.ok(visible(h,'Últimos 30 dias'));
    assert.ok(visible(h,'4,5 / 5'));
    assert.ok(visible(h,'1.005 avaliações'));
    press(h,'Ver distribuição de avaliações');
    assert.ok(visible(h,'1 estrela'));
    assert.ok(visible(h,'503 · 50,0%'));
    press(h,'Voltar ao BI');
    assert.equal(verticalScroll(h).props.contentOffset.y,280);
    assert.deepEqual(requests,['90','30']);
  } finally { h.unmount(); }
});

test('ADMIN-11 gráfico separa séries iguais, próximas, zero e ausentes em tela estreita e fonte ampliada', async () => {
  const chartEvents = [
    { ...events[0], name:'Valores iguais', arenaEntries:5, totalParticipations:5, uniqueParticipants:5 },
    { ...events[1], name:'Valores próximos', arenaEntries:6, totalParticipations:6, uniqueParticipants:5 },
    { ...events[2], name:'Valores zero', arenaEntries:0, totalParticipations:0, uniqueParticipants:0 },
    { ...events[3], name:'Série ausente', arenaEntries:3, totalParticipations:undefined, uniqueParticipants:undefined },
  ];
  const h = screen({ post:async (_url,input) => report(input,chartEvents) }, { width:320, fontScale:2 });
  const flatten = style => Array.isArray(style) ? Object.assign({},...style) : style || {};
  try {
    await settle(h);
    const scroll = horizontalScroll(h);
    assert.ok(scroll, 'o gráfico mantém rolagem horizontal em viewport estreita');
    assert.ok(visible(h,'Entradas efetivas na Arena'));
    assert.ok(visible(h,'Participações únicas'));

    const valueRows = h.nodes.filter(node => node.type==='View' && Array.isArray(node.props.children) &&
      node.props.children.length===2 && node.props.children.every(child => child?.type==='Text'))
      .map(node => ({
        values:node.props.children.map(textOf),
        colors:node.props.children.map(child => flatten(child.props.style).color),
      })).filter(row => row.colors[0] && row.colors[1] && row.colors[0]!==row.colors[1]);
    for (const expected of [['5','5'],['6','5'],['0','0'],['3','—']]) {
      assert.ok(valueRows.some(row => JSON.stringify(row.values)===JSON.stringify(expected)),
        `valores das séries ${expected.join('/')}`);
    }
    const equalValues = h.nodes.find(node => node.type==='View' && Array.isArray(node.props.children) &&
      node.props.children.map(textOf).join('/')==='5/5' &&
      flatten(node.props.children[0].props.style).color!==flatten(node.props.children[1].props.style).color);
    const plot = h.nodes.find(node => node.type==='View' && flatten(node.props.style).width===chartEvents.length*112 &&
      flatten(node.props.style).height===116);
    assert.ok(equalValues && plot,'pontos e valores pertencem a áreas de layout identificáveis');
    assert.ok(!nodes(plot).includes(equalValues),'os valores ficam fora da área absoluta dos pontos');
    assert.ok(h.nodes.indexOf(equalValues)>h.nodes.indexOf(plot),'os valores são posicionados após a área do gráfico');
    assert.notEqual(flatten(equalValues.props.style).position,'absolute','rótulos participam do fluxo e não se sobrepõem aos pontos');

    const eventLabel = name => h.nodes.find(node =>
      typeof node.props?.accessibilityLabel==='string' && node.props.accessibilityLabel.includes(name))?.props.accessibilityLabel;
    assert.match(eventLabel('Valores iguais'),/5 entradas efetivas.*5 participações únicas/);
    assert.match(eventLabel('Série ausente'),/3 entradas efetivas.*participações únicas indisponíveis/);

    const pointContainers = h.nodes.filter(node => node.type==='View' && flatten(node.props.style).position==='absolute' &&
      node.props.children?.type==='View' && [6,10].includes(flatten(node.props.children.props.style).width))
      .map(node => ({ ...flatten(node.props.style), color:flatten(node.props.children.props.style).backgroundColor }));
    assert.equal(pointContainers.length,7,'há pontos para valores disponíveis, sem ponto para série ausente');
    assert.notEqual(pointContainers[0].color,pointContainers[4].color,'as séries usam cores distintas');
    assert.equal(pointContainers[0].top,pointContainers[4].top,'valores iguais compartilham altura');
    assert.equal(pointContainers[0].left,pointContainers[4].left,
      'as séries compartilham a coordenada horizontal');
    assert.equal(pointContainers[2].top+5,106,'o zero fica sobre a linha de base');
  } finally { h.unmount(); }
});
test('ADMIN-11 reinicia a rolagem ao paginar e restaura a página do ranking ao voltar', async () => {
  const ranking = Array.from({length:31},(_,index)=>({
    id:'abcdef00-0000-4000-8000-'+String(index+1).padStart(12,'0'),
    kind:'template',name:'Experiência '+(index+1),eventId:null,eventName:null,completed:1,percent:100/31,
  }));
  const h = screen({post:async(_url,input)=>({...report(input),completed:31,ranking})});
  try {
    await settle(h);
    press(h,'Ver ranking detalhado');
    scrollTo(h,540);
    press(h,'Próxima página do ranking');
    assert.equal(verticalScroll(h).props.contentOffset.y,0);
    scrollTo(h,55);
    press(h,'Detalhar · Experiência 31');
    assert.ok(visible(h,'Detalhe da experiência'));
    press(h,'Voltar ao ranking');
    assert.ok(visible(h,'Experiência 31'));
    assert.equal(verticalScroll(h).props.contentOffset.y,55);
  } finally { h.unmount(); }
});

test('ADMIN-11 usa as mesmas referências em gráfico e tabela ao comparar eventos homônimos', async () => {
  const homonyms = events.slice(0,2).map(event=>({...event,name:'Evento com nome longo repetido'}));
  const h = screen({
    get:async()=>({items:homonyms,nextOffset:null}),
    post:async(_url,input)=>report(input,homonyms),
  },{fontScale:2});
  try {
    await settle(h);
    press(h,'Comparar eventos');
    press(h,'Escolher eventos');
    await settle(h);
    for (const event of homonyms) press(h,event.name+' · 01/12/2026 · '+event.id);
    await settle(h);
    const scrolls = h.nodes.filter(node=>node.type==='ScrollView' && node.props.horizontal);
    assert.equal(scrolls.length,2);
    for (const scroll of scrolls) {
      assert.ok(textOf(scroll).includes('#1 · '+homonyms[0].name));
      assert.ok(textOf(scroll).includes('#2 · '+homonyms[1].name));
    }
  } finally { h.unmount(); }
});

test('ADMIN-11 pagina a descoberta e descarta a resposta tardia de pesquisa', async () => {
  const page1 = Array.from({length:30},(_,i) => ({...events[0],id:'abcdef00-0000-4000-8000-'+
    String(i+10).padStart(12,'0'),name:'Página um '+i}));
  const page2 = [{...events[1],name:'Página dois'}];
  let completeOld, oldSignal;
  const calls = [];
  const h = screen({
    post:async (_url,input)=>report(input),
    get:async (url,{signal})=>{
      const params = new URL(url,'http://localhost').searchParams;
      const search = params.get('search');
      const offset = Number(params.get('offset'));
      calls.push([search,offset]);
      if(search==='Antiga'){
        oldSignal=signal;
        return new Promise(resolve=>{completeOld=()=>resolve({items:[{...events[2],name:'Busca obsoleta'}],nextOffset:null});});
      }
      if(search==='Atual')return {items:[{...events[3],name:'Busca vigente'}],nextOffset:null};
      return offset===0?{items:page1,nextOffset:30}:{items:page2,nextOffset:null};
    },
  });
  try {
    await settle(h);
    press(h,'Todos os eventos');await settle(h);
    assert.ok(visible(h,'Página um 0'));
    press(h,'Próxima página');await settle(h);
    assert.ok(visible(h,'Página dois'));
    assert.ok(!visible(h,'Página um 0'));
    press(h,'Página anterior');await settle(h);
    assert.ok(visible(h,'Página um 0'));
    const search = value => h.act(()=>h.nodes.find(node=>node.type==='TextInput' &&
      node.props.accessibilityLabel==='Pesquisar eventos').props.onChangeText(value));
    search('Antiga');search('Atual');
    assert.equal(oldSignal.aborted,true);
    completeOld();await settle(h);
    assert.ok(visible(h,'Busca vigente'));
    assert.ok(!visible(h,'Busca obsoleta'));
    assert.deepEqual(calls,[['',0],['',30],['',0],['Antiga',0],['Atual',0]]);
  } finally { h.unmount(); }
});

test('ADMIN-11 recupera escopo excedido selecionando um subconjunto', async () => {
  const requests = [];
  const h = screen({
    get:async()=>({items:events,nextOffset:null}),
    post:async(_url,input)=>{
      requests.push(input);
      if(!input.eventIds)throw {status:422,code:'BI_SCOPE_TOO_LARGE',message:'Reduza o conjunto de eventos.'};
      return report(input);
    },
  });
  try {
    await settle(h);
    assert.ok(visible(h,'Reduza o conjunto de eventos.'));
    assert.ok(!visible(h,'Baixar relatório'));
    press(h,'Todos os eventos');await settle(h);
    press(h,'Evento 1 · 01/12/2026');await settle(h);
    assert.equal(requests.length,2);
    assert.equal(requests[0].eventIds,undefined);
    assert.equal(requests[1].eventIds.join(','),events[0].id);
    assert.ok(visible(h,'Resumo geral'));
    assert.ok(visible(h,'Baixar relatório'));
  } finally { h.unmount(); }
});
