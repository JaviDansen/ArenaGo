import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PgDialect } from 'drizzle-orm/pg-core';
import { ProblemException } from '../../src/common/errors/problem.exception';
import { AdminGeneralBiService } from '../../src/events/admin-general-bi.service';
import { BI_EVENT_LIMIT, BI_RANKING_LIMIT, generalBiEventsRequest, generalBiRequest, type GeneralBiReport } from '../../src/events/admin-general-bi.dto';
import { generalBiEligible } from '../../src/events/admin-general-bi.query';
import { exportGeneralBi } from '../../src/events/admin-general-bi.export';
import { startAdminGeneralBiAfterPreflight } from '../integration/admin-general-bi-db-guard';

const id = (n: number) => 'abcdef00-0000-4000-8000-' + String(n).padStart(12,'0');
const overview = { mode:'overview' } as const;
const comparison = { mode:'comparison', period:'90' } as const;
test('ADMIN-11 aplica período padrão e rejeita filtros ambíguos e UUIDs repetidos', () => {
  assert.equal(generalBiRequest.parse(overview).period,'90');
  for (const body of [
    { ...overview, eventIds:[] }, { ...overview, eventIds:['invalid'] },
    { ...overview, eventIds:[id(1),id(1).toUpperCase()] }, { ...overview, from:'2026-01-01' },
    { ...overview, period:'custom', from:'2026-02-29', to:'2026-03-01' },
    { ...overview, period:'custom', from:'2026-03-02', to:'2026-03-01' },
    { ...overview, period:'custom', from:'0000-01-01', to:'2026-03-01' },
    { ...overview, extra:true }, { ...comparison,eventIds:[id(1)] },
    { ...comparison,eventIds:[id(1),id(2),id(3),id(4)] },
  ]) assert.equal(generalBiRequest.safeParse(body).success,false,JSON.stringify(body));
  for (const eventIds of [[id(1),id(2)],[id(1),id(2),id(3)]])
    assert.equal(generalBiRequest.safeParse({...comparison,eventIds}).success,true);
  assert.equal(generalBiEventsRequest.parse({}).offset,0);
  assert.equal(generalBiEventsRequest.safeParse({offset:'-1'}).success,false);
});

test('ADMIN-11 filtros civis são parametrizados e respeitam a projeção oficial', () => {
  const query = new PgDialect().sqlToQuery(generalBiEligible({period:'custom',from:'2026-12-01',to:'2026-12-03'}));
  assert.deepEqual(query.params,['2026-12-01','2026-12-03']);
  assert.match(query.sql,/starts_at AT TIME ZONE e.timezone/);
  assert.match(query.sql,/status='closed' OR LEAST/);
  assert.doesNotMatch(query.sql,/official_ends_at/);
});

const actor = { userId:id(8),sessionId:id(9) };
const account = { active:true,admin:true,valid:true,revoked:false,expired:false,secondFactor:true,emailVerified:true };
const reportRequest = generalBiRequest.parse(overview);
const problemIs = (code: string, status: number) => (error: unknown) =>
  error instanceof ProblemException && error.problem.code === code && error.getStatus() === status;

for (const [patch, code, status] of [
  [{active:false},'ACCOUNT_DEACTIVATED',401], [{admin:false},'ADMIN_REQUIRED',403],
  [{valid:false},'INVALID_SESSION',401], [{revoked:true},'SESSION_REVOKED',401],
  [{expired:true},'SESSION_EXPIRED',401], [{secondFactor:false},'ADMIN_2FA_REQUIRED',401],
] as const) test('ADMIN-11 bloqueia leitura antes das agregações: '+code, async () => {
  let reads=0;
  const fake = {
    transaction: async (callback: (tx: object)=>Promise<unknown>, options: object) => {
      assert.deepEqual(options,{isolationLevel:'repeatable read',accessMode:'read only'});
      return callback({execute: async () => {
        assert.equal(++reads,1);
        return {rows:[{...account,...patch}]};
      }});
    },
  };
  const service = new AdminGeneralBiService(fake as unknown as ConstructorParameters<typeof AdminGeneralBiService>[0]);
  await assert.rejects(service.report(actor,reportRequest),problemIs(code,status));
  assert.equal(reads,1);
});

test('ADMIN-11 rejeita UUID inelegível antes da consulta de métricas', async () => {
  let reads=0;
  const fake = {transaction: (callback: (tx: object)=>Promise<unknown>) => callback({execute: async () => {
    if (++reads===1) return {rows:[account]};
    assert.equal(reads,2);
    return {rows:[]};
  }})};
  const service = new AdminGeneralBiService(fake as unknown as ConstructorParameters<typeof AdminGeneralBiService>[0]);
  await assert.rejects(service.report(actor,generalBiRequest.parse({...comparison,eventIds:[id(1),id(2)]})),
    problemIs('BI_INELIGIBLE_EVENTS',400));
  assert.equal(reads,2);
});

for (const limit of ['events','ranking'] as const) test('ADMIN-11 recusa escopo acima do limite de '+limit, async () => {
  let reads=0;
  const expectedReads = limit === 'events' ? 2 : 4;
  const event = (index: number) => ({id:id(index),name:'Evento',timezone:'UTC',startDate:'2026-12-03'});
  const fake = {transaction: (callback: (tx: object)=>Promise<unknown>) => callback({execute: async () => {
    assert.ok(++reads<=expectedReads);
    if (reads===1) return {rows:[account]};
    if (reads===2) return {rows:Array.from({length:limit==='events'?BI_EVENT_LIMIT+1:0},(_,i)=>event(i))};
    if (reads===3) return {rows:[{observedAt:'2026-12-03T00:00:00.000000Z'}]};
    return {rows:[{events:[],overview:{ranking:Array.from({length:BI_RANKING_LIMIT+1},()=>({}))}}]};
  }})};
  const service = new AdminGeneralBiService(fake as unknown as ConstructorParameters<typeof AdminGeneralBiService>[0]);
  await assert.rejects(service.report(actor,reportRequest),problemIs('BI_SCOPE_TOO_LARGE',422));
  assert.equal(reads,expectedReads);
});

for (const refusal of ['identity', 'hash'] as const) test('ADMIN-11 preflight recusa ' + refusal + ' e encerra o pool uma vez', async () => {
  const migrations = Array.from({ length: 9 }, (_, i) => ({ folderMillis: i + 1, hash: String(i).repeat(64) }));
  const identity = {database_name:'arenago_roles_test',current_role:'arenago_roles_test',session_role:'arenago_roles_test',
    server_address:'127.0.0.1',server_port:55432,rolsuper:false,rolcreatedb:false,rolcreaterole:false,
    rolreplication:false,rolbypassrls:false};
  const journal = migrations.map((migration, i) => ({
    migration: String(migration.folderMillis), hash: i === 8 ? 'f'.repeat(64) : migration.hash,
  }));
  let connections = 0;
  let closed = 0;
  let initialized = 0;
  const releases: Array<boolean | Error | undefined> = [];
  const pool = {
    async connect() {
      const connection = ++connections;
      return {
        async query(statement: string) {
          assert.match(statement, /^SELECT /u);
          if (connection === 2) {
            assert.match(statement, /created_at::text AS migration, hash/u);
            return { rows: journal };
          }
          if (statement.includes('current_database()')) return {
            rows: [{ ...identity, database_name: refusal === 'identity' ? 'invalid' : identity.database_name }],
          };
          if (statement.includes('to_regclass')) return { rows: [{ready:true}] };
          if (statement.includes('drizzle.__drizzle_migrations')) return { rows: journal };
          assert.match(statement, /public\.user_roles/u);
          return { rows: [{present:false}] };
        },
        release(error?: boolean | Error) { releases.push(error); },
      };
    },
    async end() { assert.equal(++closed,1); },
  };
  await assert.rejects(startAdminGeneralBiAfterPreflight(pool,migrations,async () => { initialized++; }),
    refusal === 'identity' ? /Banco conectado diferente de arenago_roles_test/u : /hashes das nove migrations divergem/u);
  assert.equal(initialized,0);
  assert.equal(closed,1);
  assert.equal(connections,refusal === 'identity' ? 1 : 2);
  assert.deepEqual(releases,refusal === 'identity' ? [undefined] : [undefined,true]);
});

const ratings = { count:0,mean:null,distribution:[1,2,3,4,5].map(stars=>({stars,count:0,percent:0})) };
const report = {
  mode:'comparison', observedAt:'2026-12-03T12:00:00.000000Z', period:{period:'90'},
  events:[
    {id:id(1), name:' =1+1;"teste"\nç', startDate:'2026-10-21', timezone:'UTC',
      arenaEntries:2, completed:0, ratings, ranking:[]},
    {id:id(2), name:'B () <> \\ ' + 'Longo '.repeat(25), startDate:'2026-10-22', timezone:'UTC',
      arenaEntries:0, completed:0, ratings, ranking:[]},
  ],
} satisfies GeneralBiReport;

test('ADMIN-11 CSV escapa células, fórmulas e nomes e mantém valores agregados', () => {
  const file = exportGeneralBi(report,'csv');
  const csv = Buffer.from(file.content,'base64').toString('utf8');
  assert.equal(file.filename,'arenago-bi-comparison-2026-12-03.csv');
  assert.ok(csv.startsWith('\ufeff"Seção";"Evento";'));
  assert.ok(csv.includes('"\' =1+1;""teste""\nç'));
  assert.ok(csv.includes('"Participações efetivas";"2"'));
  assert.doesNotMatch(csv,/email|snapshot bruto|comentário livre/i);
});

test('ADMIN-11 CSV protege prefixos de fórmula após controles e caracteres invisíveis', () => {
  for (const prefix of ['=', '+', '-', '@', '＝', '＋', '－', '＠']) {
    for (const leading of ['', '\t', '\r', '\n', '\u0000', '\u007f', '\u200b', '\u202e', '\u2060', '\ufeff']) {
      const name = leading + prefix + '1';
      const payload = { ...report, events: [{ ...report.events[0], name }] };
      const csv = Buffer.from(exportGeneralBi(payload, 'csv').content, 'base64').toString('utf8');
      assert.ok(csv.includes('"\'' + name + ' ('), JSON.stringify(name));
    }
  }
  const harmless = { ...report, events: [{ ...report.events[0], name: 'Valor +1' }] };
  const csv = Buffer.from(exportGeneralBi(harmless, 'csv').content, 'base64').toString('utf8');
  assert.ok(csv.includes('"Valor +1 ('), 'texto legítimo não recebe prefixo de proteção');
});

test('ADMIN-11 PDF possui páginas, xref e texto português sem operadores injetáveis', () => {
  const file = exportGeneralBi(report,'pdf');
  const pdf = Buffer.from(file.content,'base64').toString('ascii');
  assert.ok(pdf.startsWith('%PDF-1.4'));
  const offset = Number(/startxref\n(\d+)/u.exec(pdf)?.[1]);
  assert.equal(pdf.slice(offset,offset+4),'xref');
  assert.ok((pdf.match(/\/Type \/Page\b/gu) ?? []).length>1);
  assert.ok(pdf.includes('\\347'));
  assert.doesNotMatch(pdf,/=1\+1|Longo/u); // literal labels travel only as octal text
});

test('ADMIN-11 PDF e CSV incluem os mesmos indicadores de uma visão geral preenchida', () => {
  const currentRatings = {count:4,mean:4.75,distribution:[...ratings.distribution.slice(0,3),
    {stars:4,count:1,percent:25},{stars:5,count:3,percent:75}]};
  const populated: GeneralBiReport = {
    ...report, mode:'overview', period:{period:'custom',from:'2026-10-01',to:'2026-10-31'},
    events: [
      {...report.events[1], name:'Evento São Luís', arenaEntries:3, completed:4, ratings:currentRatings,
        durationA:{meanSeconds:300,population:1},durationB:{meanSeconds:300,population:1},
        ranking:[{id:id(7),name:'Simulador local',completed:4,percent:100}]},
      {...report.events[0], name:'Evento Recife', arenaEntries:3,
        durationA:{meanSeconds:750,population:2},durationB:{meanSeconds:1100,population:3}},
    ],
    arenaEntries:6, completed:4, uniquePeople:2,
    ratings:currentRatings,
    durationA:{meanSeconds:600,population:3},durationB:{meanSeconds:900,population:4},
    ranking:[{id:id(5),kind:'template',name:'Simulador',eventId:null,eventName:null,completed:4,percent:100}],
    audience:{
      age:{available:true,items:[{category:'18_24',label:'18 a 24 anos',count:2,percent:100}]},
      gender:{available:false,reason:'INCOMPATIBLE_VERSION'},
      games:{available:true,items:[{category:id(6),label:'Dança',count:1,percent:50}]},
    },
    audienceDetails:{
      age:{available:true,denominator:2,items:[{category:'18_24',label:'18 a 24 anos',count:2,percent:100}]},
      gender:{available:false,reason:'INCOMPATIBLE_VERSION',denominator:null},
      games:{available:true,denominator:2,items:[{category:id(6),label:'Dança',count:1,percent:50}]},
      education:{available:true,denominator:1,items:[{category:'Médio',label:'Médio',count:1,percent:100}]},
      marketKnowledge:{available:false,reason:'NO_HISTORY',denominator:null},
      marketInterest:{available:false,reason:'NO_HISTORY',denominator:null},
    },
  };
  const differentEventStays: GeneralBiReport = {
    ...populated,
    events: populated.events.map((event,index) => ({
      ...event,
      durationA:{meanSeconds:600,population:2-index},
      durationB:{meanSeconds:900,population:2},
    })),
  };
  for (const format of ['csv','pdf'] as const)
    assert.deepEqual(exportGeneralBi(differentEventStays,format),exportGeneralBi(populated,format));

  const csv = Buffer.from(exportGeneralBi(populated,'csv').content,'base64').toString('utf8');
  assert.deepEqual(csv.split('\r\n').filter(row=>row.startsWith('"Duração";')),[
    '"Duração";"";"Indicador A (segundos)";"600";""',
    '"Duração";"";"População A";"3";""',
    '"Duração";"";"Indicador B (segundos)";"900";""',
    '"Duração";"";"População B";"4";""',
  ]);
  for (const row of [
    '"Relatório";"";"ArenaGO";"Visão geral de BI";""',
    '"Período";"2026-10-01 a 2026-10-31"', '"Gerado em (UTC)";"2026-12-03T12:00:00.000000Z"',
    '"Evento São Luís (2026-10-22 · ' + id(2) + ')"',
    '"Evento Recife (2026-10-21 · ' + id(1) + ')"',
    '"Resumo";"";"Nota média";"4.75";""', '"Resumo";"";"Pessoas únicas";"2";""',
    '"Ranking";"";"Simulador (' + id(5) + ')";"4";"100"',
    '"Avaliações";"";"5 de 5";"3";"75"',
    '"Perfil";"";"Faixa etária · 18 a 24 anos";"2";"100"',
    '"Perfil";"";"Jogos · Dança";"1";"50"', '"Gênero";"Versões incompatíveis"',
    '"Perfil";"";"Escolaridade · Base válida";"1";""',
    '"Perfil";"";"Escolaridade · Médio";"1";"100"',
    '"Método";"";"Participações";"Entradas efetivas na Arena, incluindo reentradas."',
  ]) assert.ok(csv.includes(row),row);

  const pdf = Buffer.from(exportGeneralBi(populated,'pdf').content,'base64').toString('ascii');
  const xrefOffset = Number(/startxref\n(\d+)\n%%EOF/u.exec(pdf)?.[1]);
  const xref = /^xref\n0 (\d+)\n((?:\d{10} \d{5} [fn] \n)+)trailer\n<< \/Size (\d+) \/Root 1 0 R >>/u
    .exec(pdf.slice(xrefOffset));
  assert.ok(xref);
  const entries = xref[2].trimEnd().split('\n');
  assert.equal(entries.length,Number(xref[1]));
  assert.equal(entries.length,Number(xref[3]));
  assert.match(entries[0],/^0000000000 65535 f /u);
  for (let id = 1; id < entries.length; id++) {
    assert.match(entries[id],/^\d{10} 00000 n ?$/u);
    assert.ok(pdf.startsWith(id + ' 0 obj\n',Number(entries[id].slice(0,10))));
  }
  const streams = [...pdf.matchAll(/<< \/Length (\d+) >>\nstream\n([\s\S]*?)endstream/gu)];
  assert.ok(streams.length > 1);
  for (const stream of streams) assert.equal(Buffer.byteLength(stream[2],'ascii'),Number(stream[1]));
  const decodedLines = streams.flatMap(stream => [...stream[2].matchAll(/\(([^()]*)\) Tj/gu)].map(line =>
    line[1].replace(/\\([0-7]{3})/gu,(_,octal: string) => String.fromCharCode(parseInt(octal,8)))))
    .filter(line=>line && !line.startsWith('ArenaGO | '));
  assert.deepEqual(decodedLines.filter(line=>line.startsWith('Duração · ')),[
    'Duração · Indicador A (segundos) · 600', 'Duração · População A · 3',
    'Duração · Indicador B (segundos) · 900', 'Duração · População B · 4',
  ]);
  const decoded = decodedLines.join(' ');
  for (const phrase of [
    'ArenaGO · Visão geral de BI', '2026-10-01 a 2026-10-31',
    '2026-12-03T12:00:00.000000Z', 'Evento São Luís', id(2), 'Evento Recife', id(1), 'Resumo · Nota média · 4,75',
    'Resumo · Pessoas únicas · 2', 'Simulador', id(5), '4 · 100,00%',
    'Avaliações · 5 de 5 · 3 · 75,00%', 'Faixa etária · 18 a 24 anos · 2 · 100,00%',
    'Jogos · Dança · 1 · 50,00%', 'Gênero · Versões incompatíveis',
    'Entradas efetivas na Arena, incluindo reentradas.',
  ]) assert.ok(decoded.includes(phrase),phrase);
});
