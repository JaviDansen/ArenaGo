import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { sql, type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { resolve } from 'node:path';
import { audienceForEvents, discloseAudience, discloseGeneralAudienceDetails, type AudienceAggregate } from '../../src/events/admin-audience';
import { generalBiEventMetrics, generalBiOverviewEventMetrics, generalBiOverviewMetrics, type GeneralBiPeriod } from '../../src/events/admin-general-bi.dto';
import { generalBiEligible, generalBiMetrics, uuidSet } from '../../src/events/admin-general-bi.query';
import { assertAdminRoleManagementTestDatabaseUrls } from './admin-role-management-db-guard';
import { startAdminGeneralBiAfterPreflight } from './admin-general-bi-db-guard';

test('ADMIN-11 PostgreSQL: fase civil, volume, catálogo e perfil através de vários eventos', async () => {
  const migrations = readMigrationFiles({ migrationsFolder: resolve(__dirname, '../../drizzle') });
  const pool = new Pool({ connectionString: assertAdminRoleManagementTestDatabaseUrls(process.env),
    ssl:false,max:1,connectionTimeoutMillis:2000,statement_timeout:10000 });
  await startAdminGeneralBiAfterPreflight<PoolClient>(pool, migrations, async client => {
    const dialect = new PgDialect();
    const query = async <T extends QueryResultRow>(statement: SQL) => {
      const {sql: text,params} = dialect.sqlToQuery(statement);
      return (await client.query<T>(text,params)).rows;
    };
    const a=randomUUID(), b=randomUUID(), open=randomUUID(), out=randomUUID(), empty=randomUUID();
    const first=randomUUID(), missing=randomUUID(), other=randomUUID(), version=randomUUID(), game=randomUUID(), game2=randomUUID();
    const template=randomUUID(), localA=randomUUID(), localB=randomUUID(), customA=randomUUID(), customB=randomUUID();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL search_path = pg_temp, pg_catalog');
      const tables = ['events','experiences','experience_templates','participations',
        'service_sessions','queue_entries','evaluations','participation_profile_snapshots'];
      for (const table of tables)
        await client.query('CREATE TEMP TABLE '+table+' ON COMMIT DROP AS SELECT * FROM public.'+table+' WITH NO DATA');
      const relations = await client.query<{name: string; resolved: string | null; temporary: string | null}>(`
        SELECT name, pg_catalog.to_regclass(name)::oid::text AS resolved,
          pg_catalog.to_regclass('pg_temp.' || name)::oid::text AS temporary
        FROM pg_catalog.unnest($1::text[]) AS t(name) ORDER BY name`, [tables]);
      assert.deepEqual(relations.rows.map(row => row.name).sort(), [...tables].sort());
      for (const row of relations.rows) {
        assert.ok(row.temporary, row.name + ' sem identidade temporária');
        assert.equal(row.resolved, row.temporary, row.name + ' fora do schema temporário');
      }
      for (const [id,zone,status,starts,ends] of [
        [a,'America/Sao_Paulo','open','2026-12-02T01:00Z','2026-12-02T05:00Z'],
        [b,'UTC','closed','2026-12-02T01:00Z','2026-12-02T23:00Z'],
        [open,'UTC','closing','2026-12-02T01:00Z','2026-12-03T23:00Z'],
        [out,'UTC','closed','2026-11-30T01:00Z','2026-11-30T05:00Z'],
        [empty,'UTC','closed','2026-12-02T00:00Z','2026-12-02T05:00Z'],
      ]) await client.query(`INSERT INTO pg_temp.events(id,name,timezone,status,starts_at,operational_deadline_at,official_ends_at)
        VALUES($1,'Evento',$2,$3,$4,$5,'2026-12-02T03:00Z')`,[id,zone,status,starts,ends]);
      const clock=sql`'2026-12-03T12:00Z'::timestamptz`;
      const eligible=async(from:string,to:string)=> (await query<{id:string}>(generalBiEligible({period:'custom',from,to},clock))).map(row=>row.id).sort();
      assert.deepEqual(await eligible('2026-12-01','2026-12-01'),[a]);
      assert.deepEqual(await eligible('2026-12-01','2026-12-02'),[a,b,empty].sort());

      await client.query("INSERT INTO pg_temp.experience_templates(id,name,archived_at) VALUES($1,'Modelo atual',now())",[template]);
      for (const [id,event,name,reference] of [[localA,a,'Local A',template],[localB,b,'Local B',template],
        [randomUUID(),empty,'Modelo presente sem atendimentos',template],
        [customA,a,'Mesmo nome',null],[customB,b,'Mesmo nome',null]])
        await client.query('INSERT INTO pg_temp.experiences(id,event_id,name,experience_template_id) VALUES($1,$2,$3,$4)',[id,event,name,reference]);

      const p = Array.from({length:8},()=>randomUUID());
      for (const [index,event,user,entry,status,finishReason,end] of [
        [0,a,first,'2026-12-01T10:00Z','finished','voluntary','2026-12-01T10:30Z'],
        [1,b,first,'2026-12-02T10:00Z','finished','operational_deadline','2026-12-02T10:30Z'],
        [2,b,other,'2026-12-02T10:00Z','finished','voluntary','2026-12-02T10:10Z'],
        [3,a,missing,'2026-12-01T11:00Z','active',null,null],
        [4,b,missing,'2026-12-02T11:00Z','active',null,null],
        [5,a,randomUUID(),null,'active',null,null],
        [6,out,first,'2026-11-30T10:00Z','active',null,null],
        [7,b,randomUUID(),'2026-12-02T12:00Z','finished','voluntary','2026-12-02T11:00Z'],
      ] as const) await client.query(`INSERT INTO pg_temp.participations(id,event_id,user_id,arena_entered_at,status,finish_reason,finished_at)
        VALUES($1,$2,$3,$4,$5,$6,$7)`,[p[index],event,user,entry,status,finishReason,end]);
      await client.query(`INSERT INTO pg_temp.participations(id,event_id,user_id,status)
        VALUES($1,$2,$3,'waiting')`,[randomUUID(),a,first]);
      for (const [index,experience,status,end] of [
        [0,localA,'completed','2026-12-01T10:05Z'], [0,localA,'completed','2026-12-01T10:10Z'],
        [0,customA,'completed','2026-12-01T10:15Z'], [1,localB,'completed','2026-12-02T10:05Z'],
        [1,customB,'completed','2026-12-02T10:08Z'], [2,customB,'absent','2026-12-02T10:09Z'],
        [7,localB,'completed','2026-12-02T11:01Z'],
      ] as const) {
        const q=randomUUID();
        await client.query('INSERT INTO pg_temp.queue_entries(id,participation_id) VALUES($1,$2)',[q,p[index]]);
        await client.query('INSERT INTO pg_temp.service_sessions(id,experience_id,queue_entry_id,status,resolved_at) VALUES($1,$2,$3,$4,$5)',
          [randomUUID(),experience,q,status,end]);
      }
      for (const [index,rating] of [[0,2],[1,3],[2,4],[6,1]])
        await client.query("INSERT INTO pg_temp.evaluations(id,participation_id,rating,comment) VALUES($1,$2,$3,'PRIVATE COMMENT')",[randomUUID(),p[index],rating]);
      await client.query('UPDATE pg_temp.evaluations SET rating=5 WHERE participation_id=$1',[p[0]]);
      const games = [{gameId:game,name:'Canônico',isCurated:true},{gameId:game,name:'Canônico',isCurated:true},
        {gameId:game2,name:'Segundo jogo',isCurated:true},{gameId:randomUUID(),name:'PRIVATE GAME',isCurated:false}];
      for (const [index,band,gender] of [[0,'under_18','Outro'],[1,'35_plus','Masculino'],
        [2,'18_24','Feminino'],[4,'35_plus','Masculino'],[6,'35_plus','Masculino']] as const)
        await client.query(`INSERT INTO pg_temp.participation_profile_snapshots(participation_id,questionnaire_version_id,answers,games_snapshot,age_band_at_event)
          VALUES($1,$2,$3,$4,$5)`,[p[index],version,JSON.stringify({
            schemaVersion:1,gender,otherGender:'PRIVATE GENDER',
            education:index===0?'Superior':index===2?'PRIVATE EDUCATION':'Médio',
            marketKnowledge:'Conheço um pouco.',
            marketInterest:index===1?'Não tenho interesse.':undefined,
          }),JSON.stringify(games),band]);

      const [data] = await query<{overview:unknown;events:Record<string,unknown>[]}>(generalBiMetrics([a,b,empty],true));
      const metrics = generalBiOverviewMetrics.parse(data.overview);
      assert.equal(metrics.arenaEntries,6);
      assert.equal(metrics.uniquePeople,4);
      assert.equal(metrics.completed,6);
      assert.equal(metrics.ratings.count,3);
      assert.equal(metrics.ratings.mean,4);
      assert.deepEqual(metrics.ratings.distribution.map(row=>row.count),[0,0,1,1,1]);
      assert.deepEqual(metrics.durationA,{population:2,meanSeconds:690});
      assert.deepEqual(metrics.durationB,{population:2,meanSeconds:1200});
      const overviewEvents = (rows: Record<string,unknown>[]) => new Map(rows.map(row => {
        const value = generalBiOverviewEventMetrics.parse({...row,name:'Evento',timezone:'UTC',startDate:'2026-12-02'});
        return [value.id,value];
      }));
      const stays = overviewEvents(data.events);
      assert.deepEqual([a,b,empty].map(id => {
        const row = stays.get(id)!;
        return [row.totalParticipations,row.uniqueParticipants,row.arenaEntries];
      }),[[4,3,2],[4,4,4],[0,0,0]]);
      assert.deepEqual(stays.get(a)?.durationA,{population:1,meanSeconds:900});
      assert.deepEqual(stays.get(a)?.durationB,{population:1,meanSeconds:1800});
      assert.deepEqual(stays.get(b)?.durationA,{population:1,meanSeconds:480});
      assert.deepEqual(stays.get(b)?.durationB,{population:1,meanSeconds:600});
      assert.deepEqual(stays.get(empty)?.durationA,{population:0,meanSeconds:null});
      assert.deepEqual(stays.get(empty)?.durationB,{population:0,meanSeconds:null});
      assert.deepEqual(metrics.ranking.map(row=>[row.id,row.name,row.completed]),[
        [template,'Modelo atual',4], ...[[customA,'Mesmo nome',1],[customB,'Mesmo nome',1]].sort((x,y)=>String(x[0]).localeCompare(String(y[0]))),
      ]);
      assert.ok(metrics.ranking.find(row=>row.id===customA)?.eventId===a);
      const templateBreakdown = metrics.ranking.find(row=>row.id===template)?.byEvent;
      assert.deepEqual(new Map(templateBreakdown?.map(row=>[row.eventId,row.completed])),new Map([[a,2],[b,2],[empty,0]]));
      assert.deepEqual(metrics.ranking.find(row=>row.id===customA)?.byEvent,[{eventId:a,completed:1}]);
      assert.deepEqual(metrics.ranking.find(row=>row.id===customB)?.byEvent,[{eventId:b,completed:1}]);

      const [comparison] = await query<{events:Record<string,unknown>[]}>(generalBiMetrics([a,b,empty],false));
      assert.ok(comparison.events.every(row=>!('durationA' in row) && !('durationB' in row) &&
        !('totalParticipations' in row) && !('uniqueParticipants' in row)));
      const events = new Map(comparison.events.map(row=> {
        const value=generalBiEventMetrics.parse({...row,name:'Evento',timezone:'UTC',startDate:'2026-12-02'});
        return [value.id,value];
      }));
      assert.equal(events.get(a)?.ranking[0].name,'Local A');
      assert.equal(events.get(b)?.ranking[0].name,'Local B');
      assert.equal(events.get(a)?.ratings.mean,5);
      assert.equal(events.get(b)?.ratings.mean,3.5);
      assert.equal(events.get(empty)?.ratings.mean,null);
      assert.equal(events.get(empty)?.arenaEntries,0);

      const audienceRows = (extended = false) => query<AudienceAggregate>(
        audienceForEvents(sql`p.event_id=ANY(${uuidSet([a,b])})`, extended));
      const audience = async()=>discloseAudience(await audienceRows());
      const view=await audience();
      assert.ok(view.age.available && view.age.items.find(item=>item.category==='under_18')?.percent===50);
      assert.ok(view.age.available && view.age.items.find(item=>item.category==='35_plus')?.count===0);
      assert.ok(view.games.available && view.games.items.length===2 &&
        view.games.items.every(item=>item.count===2 && item.percent===100));
      assert.doesNotMatch(JSON.stringify({data,comparison,view}),/PRIVATE/);
      assert.ok(!JSON.stringify(view).includes(first));
      const details = discloseGeneralAudienceDetails(await audienceRows(true));
      assert.equal(details.education.denominator,1);
      assert.ok(details.education.available && details.education.items.some(row=>row.label==='Superior' && row.percent===100));
      assert.equal(details.marketKnowledge.denominator,2);
      assert.equal(details.games.denominator,2);
      assert.deepEqual(details.marketInterest,{available:false,reason:'NO_HISTORY',denominator:null});
      assert.doesNotMatch(JSON.stringify(details), /PRIVATE/);
      await client.query("UPDATE pg_temp.participation_profile_snapshots SET answers=jsonb_set(answers,'{schemaVersion}','2') WHERE participation_id=$1",[p[0]]);
      assert.deepEqual((await audience()).gender,{available:false,reason:'INCOMPATIBLE_VERSION'});
      assert.deepEqual(discloseGeneralAudienceDetails(await audienceRows(true)).education,
        {available:false,reason:'INCOMPATIBLE_VERSION',denominator:null});

      for (const name of ['Terceira experiência', 'Quarta experiência']) {
        const experience = randomUUID();
        const entry = randomUUID();
        await client.query('INSERT INTO pg_temp.experiences(id,event_id,name) VALUES($1,$2,$3)', [experience,a,name]);
        await client.query('INSERT INTO pg_temp.queue_entries(id,participation_id) VALUES($1,$2)', [entry,p[0]]);
        await client.query(`INSERT INTO pg_temp.service_sessions(id,experience_id,queue_entry_id,status,resolved_at)
          VALUES($1,$2,$3,'completed','2026-12-01T10:10Z')`, [randomUUID(),experience,entry]);
      }
      const [top] = await query<{events: Array<{ completed: number; ranking: Array<{ percent: number }> }> }>(
        generalBiMetrics([a], false));
      assert.equal(top.events[0].completed, 5);
      assert.deepEqual(top.events[0].ranking.map(item => item.percent), [40,20,20]);

      const zeroEntry = randomUUID();
      await client.query('INSERT INTO pg_temp.queue_entries(id,participation_id) VALUES($1,$2)',[zeroEntry,p[3]]);
      await client.query(`INSERT INTO pg_temp.service_sessions(id,experience_id,queue_entry_id,status,resolved_at)
        VALUES($1,$2,$3,'completed','2026-12-01T11:00Z')`,[randomUUID(),localA,zeroEntry]);
      await client.query(`UPDATE pg_temp.participations SET status='finished',finish_reason='voluntary',
        finished_at='2026-12-01T11:15Z' WHERE id=$1`,[p[3]]);
      const [weighted] = await query<{overview:unknown;events:Record<string,unknown>[]}>(generalBiMetrics([a,b],true));
      const weightedStays = overviewEvents(weighted.events);
      assert.deepEqual(weightedStays.get(a)?.durationA,{population:2,meanSeconds:450});
      assert.deepEqual(weightedStays.get(b)?.durationA,{population:1,meanSeconds:480});
      assert.deepEqual(weightedStays.get(a)?.durationB,{population:2,meanSeconds:1350});
      assert.deepEqual(weightedStays.get(b)?.durationB,{population:1,meanSeconds:600});
      const weightedMetrics = generalBiOverviewMetrics.parse(weighted.overview);
      assert.deepEqual(weightedMetrics.durationA,{population:3,meanSeconds:460});
      assert.deepEqual(weightedMetrics.durationB,{population:3,meanSeconds:1100});
      const [filtered] = await query<{overview:unknown;events:Record<string,unknown>[]}>(generalBiMetrics([b],true));
      const filteredStays = overviewEvents(filtered.events);
      assert.deepEqual([...filteredStays.keys()],[b]);
      assert.deepEqual(generalBiOverviewMetrics.parse(filtered.overview).durationA,filteredStays.get(b)?.durationA);
      assert.deepEqual(generalBiOverviewMetrics.parse(filtered.overview).durationB,filteredStays.get(b)?.durationB);

      const calendar = [
        ['ano anterior fora', 'UTC', '2023-02-27T12:00Z'],
        ['ano anterior dentro', 'UTC', '2023-02-28T12:00Z'],
        ['90 fora', 'UTC', '2023-12-30T12:00Z'],
        ['90 dentro', 'UTC', '2023-12-31T12:00Z'],
        ['30 UTC fora', 'UTC', '2024-02-28T12:00Z'],
        ['30 São Paulo dentro', 'America/Sao_Paulo', '2024-02-28T12:00Z'],
        ['30 UTC dentro', 'UTC', '2024-02-29T12:00Z'],
      ];
      for (const [name, zone, start] of calendar) {
        await client.query(`INSERT INTO pg_temp.events(id,name,timezone,status,starts_at,operational_deadline_at)
          VALUES($1,$2,$3,'open',$4,$4::timestamptz + interval '1 hour')`, [randomUUID(),name,zone,start]);
      }
      await client.query(`INSERT INTO pg_temp.events(id,name,timezone,status,starts_at,operational_deadline_at,admin_deadline_at)
        VALUES($1,'controlado','UTC','closing','2024-03-28T23:00Z','2024-03-29T01:00Z','2024-03-29T00:30Z')`,
      [randomUUID()]);
      const names = async (period: GeneralBiPeriod, instant: string) => (await query<{name: string}>(
        generalBiEligible(period, sql`${instant}::timestamptz`))).map(row => row.name).sort();
      const fixed = '2024-03-29T00:30:00.000000Z';
      const last30 = ['30 São Paulo dentro', '30 UTC dentro', 'controlado'];
      assert.deepEqual(await names({period:'30'}, '2024-03-29T00:29:59.999999Z'), last30.slice(0,2).sort());
      assert.deepEqual(await names({period:'30'}, fixed), last30.sort());
      assert.deepEqual(await names({period:'90'}, fixed), [...last30, '90 dentro', '30 UTC fora'].sort());
      assert.deepEqual(await names({period:'12m'}, '2024-02-29T20:00Z'),
        calendar.slice(1).map(([name]) => name).sort());
      assert.deepEqual(await names({period:'custom',from:'2024-02-28',to:'2024-02-29'}, fixed),
        ['30 São Paulo dentro', '30 UTC dentro', '30 UTC fora'].sort());
    } finally {
      await client.query('ROLLBACK');
    }
  });
});
