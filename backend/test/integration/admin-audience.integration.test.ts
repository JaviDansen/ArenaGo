import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { PgDialect } from 'drizzle-orm/pg-core';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { resolve } from 'node:path';
import { audienceQuery, commentsQuery, discloseAudience, type AudienceAggregate } from '../../src/events/admin-audience';
import { assertAdminRoleManagementTestDatabaseUrls, startAdminRoleManagementAfterPreflight } from './admin-role-management-db-guard';

test('ADMIN-10.1 SQL: first entered snapshots, multiple games, suppression and current comment preview',async()=>{
  const pool=new Pool({connectionString:assertAdminRoleManagementTestDatabaseUrls(process.env),ssl:false,max:1,connectionTimeoutMillis:2000,statement_timeout:10000});
  try {
    const migrations=readMigrationFiles({migrationsFolder:resolve(__dirname,'../../drizzle')}).map(m=>String(m.folderMillis));
    await startAdminRoleManagementAfterPreflight(pool,migrations,async()=>{
      const client=await pool.connect();
      try {
        await client.query('BEGIN');
        for(const table of ['participations','participation_profile_snapshots','evaluations'])
          await client.query(`CREATE TEMP TABLE ${table} ON COMMIT DROP AS SELECT * FROM public.${table} WITH NO DATA`);
        const event=randomUUID(),other=randomUUID(),version=randomUUID(),game=randomUUID(),game2=randomUUID();const ids:string[]=[];
        const aggregate=async()=>{const q=new PgDialect().sqlToQuery(audienceQuery(event));return discloseAudience((await client.query<AudienceAggregate>(q.sql,q.params)).rows);};
        for(let i=0;i<20;i++) {
          const id=randomUUID(),user=randomUUID();ids.push(id);
          for(const [p,at,age,gender] of [[id,'2026-01-01',i<10?'under_18':'18_24',i<10?'Outro':'Prefiro não informar'],[randomUUID(),'2026-01-02','35_plus','Masculino']] as const) {
            await client.query('INSERT INTO participations(id,user_id,event_id,arena_entered_at) VALUES($1,$2,$3,$4)',[p,user,event,at]);
            const games=i<10?[{gameId:game,name:'Canônico',isCurated:true},{gameId:game,name:'Canônico',isCurated:true},{gameId:game2,name:'Segundo jogo',isCurated:true},{gameId:randomUUID(),name:'PRIVATE',isCurated:false}]:[{gameId:randomUUID(),name:'PRIVATE',isCurated:false}];
            await client.query('INSERT INTO participation_profile_snapshots(participation_id,questionnaire_version_id,answers,games_snapshot,age_band_at_event) VALUES($1,$2,$3,$4,$5)',[p,version,JSON.stringify({schemaVersion:1,gender,otherGender:'PRIVATE'}),JSON.stringify(games),age]);
          }
        }
        const ignored=randomUUID();await client.query('INSERT INTO participations(id,user_id,event_id) VALUES($1,$2,$3)',[ignored,randomUUID(),event]);
        await client.query('INSERT INTO participations(id,user_id,event_id,arena_entered_at) VALUES($1,$2,$3,now())',[randomUUID(),randomUUID(),other]);
        // The first entered participation has no snapshot; its later valid reentry
        // must never fill the missing historical record or change denominators.
        const missingUser=randomUUID(),missingFirst=randomUUID(),later=randomUUID();
        await client.query('INSERT INTO participations(id,user_id,event_id,arena_entered_at) VALUES($1,$2,$3,$4),($5,$2,$3,$6)',[missingFirst,missingUser,event,'2025-12-01',later,'2026-03-01']);
        await client.query('INSERT INTO participation_profile_snapshots(participation_id,questionnaire_version_id,answers,games_snapshot,age_band_at_event) VALUES($1,$2,$3,$4,$5)',[later,version,JSON.stringify({schemaVersion:1,gender:'Masculino'}),JSON.stringify([{gameId:game,name:'Canonical',isCurated:true}]),'35_plus']);
        const result=await aggregate();
        assert.equal(result.age.available,true);assert.equal(result.gender.available,true);assert.equal(result.games.available,true);
        if(result.age.available)assert.deepEqual(result.age.items.map(r=>r.count).sort((a,b)=>a-b),[0,0,10,10]);
        if(result.games.available){assert.equal(result.games.items.length,2);assert.equal(result.games.items[0].count,10);assert.equal(result.games.items[0].percent,50);}
        assert.equal(JSON.stringify(result).includes('PRIVATE'),false);
        if(result.gender.available) assert.deepEqual(result.gender.items.map(r=>r.count).sort((a,b)=>a-b),[0,0,10,10]);
        await client.query("UPDATE participation_profile_snapshots SET answers=jsonb_set(answers,'{schemaVersion}','2') WHERE participation_id=$1",[ids[0]]);
        const incompatible=await aggregate();
        assert.deepEqual(incompatible.gender,{available:false,reason:'INCOMPATIBLE_VERSION'});
        assert.deepEqual(incompatible.games,{available:false,reason:'INCOMPATIBLE_VERSION'});
        await client.query("UPDATE participation_profile_snapshots SET answers=jsonb_set(answers,'{schemaVersion}','1') WHERE participation_id=$1",[ids[0]]);
        const emptyEvent=randomUUID();
        await client.query('INSERT INTO participations(id,user_id,event_id,arena_entered_at) VALUES($1,$2,$3,now())',[randomUUID(),randomUUID(),emptyEvent]);
        const emptyQuery=new PgDialect().sqlToQuery(audienceQuery(emptyEvent));
        const empty=discloseAudience((await client.query<AudienceAggregate>(emptyQuery.sql,emptyQuery.params)).rows);
        for(const dimension of [empty.age,empty.gender,empty.games]) assert.deepEqual(dimension,{available:false,reason:'NO_HISTORY'});
        await client.query('UPDATE participation_profile_snapshots SET age_band_at_event=NULL WHERE participation_id=$1',[ids[0]]);
        const reduced=(await aggregate()).age;
        assert.equal(reduced.available,true);
        if(reduced.available) { assert.equal(reduced.items.reduce((sum,r)=>sum+r.count,0),19); assert.ok(reduced.items.some(r=>r.count===9)); }
        for(let i=0;i<5;i++)await client.query("INSERT INTO evaluations(id,participation_id,rating,comment,submitted_at) VALUES($1,$2,2,$3,$4)",[randomUUID(),ids[i],i===4?'   ':`Comment ${i}`,i===0?'2026-02-01':'2026-01-01']);
        await client.query("UPDATE evaluations SET rating=5,comment='<b>current</b>' WHERE participation_id=$1",[ids[0]]);
        const q=new PgDialect().sqlToQuery(commentsQuery(event));const first=(await client.query(q.sql,q.params)).rows;
        assert.equal(first.length,3);assert.equal(first[0].comment,'<b>current</b>');assert.equal(first[0].rating,5);assert.deepEqual((await client.query(q.sql,q.params)).rows,first);
        assert.ok(first.every(r=>Object.keys(r).sort().join(',')==='comment,rating,submittedAt'));
        await client.query('UPDATE evaluations SET comment=NULL WHERE participation_id=$1',[ids[0]]);
        const removed=(await client.query(q.sql,q.params)).rows;assert.ok(removed.every(r=>r.comment!=='<b>current</b>'));
        assert.equal(removed.length,3);
        // Reuse the same guarded temporary transaction for the population matrix.
        for(const population of [0,1,5,19,20,30]) {
          await client.query('DELETE FROM pg_temp.evaluations');
          await client.query('DELETE FROM pg_temp.participation_profile_snapshots');
          await client.query('DELETE FROM pg_temp.participations');
          for(let i=0;i<population;i++) {
            const p=randomUUID(),user=randomUUID();
            await client.query('INSERT INTO participations(id,user_id,event_id,arena_entered_at) VALUES($1,$2,$3,now())',[p,user,event]);
            await client.query('INSERT INTO participation_profile_snapshots(participation_id,questionnaire_version_id,answers,games_snapshot,age_band_at_event) VALUES($1,$2,$3,$4,$5)',[p,version,JSON.stringify({schemaVersion:1,gender:'Outro'}),JSON.stringify([{gameId:game,name:'Canonical',isCurated:true},{gameId:game,name:'Canonical',isCurated:true},{gameId:game2,name:'Second',isCurated:true}]),'under_18']);
          }
          const matrix=await aggregate();
          for(const dimension of [matrix.age,matrix.gender,matrix.games]) {
            if(!population) assert.deepEqual(dimension,{available:false,reason:'NO_HISTORY'});
            else { assert.equal(dimension.available,true); if(dimension.available) assert.ok(dimension.items.some(r=>r.count===population && r.percent===100)); }
          }
          if(population) {
            await client.query('UPDATE participation_profile_snapshots SET games_snapshot=$1',[JSON.stringify([{gameId:game,name:'PRIVATE',isCurated:false}])]);
            assert.deepEqual((await aggregate()).games,{available:false,reason:'NO_HISTORY'});
            await client.query('UPDATE participation_profile_snapshots SET age_band_at_event=NULL');
            assert.deepEqual((await aggregate()).age,{available:false,reason:'NO_HISTORY'});
          }
        }
      } finally {try {await client.query('ROLLBACK');}finally {client.release();}}
    });
  }finally {await pool.end();}
});
