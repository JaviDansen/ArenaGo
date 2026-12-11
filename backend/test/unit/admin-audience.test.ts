import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PgDialect } from 'drizzle-orm/pg-core';
import { ageBandAtParticipation as band } from '../../src/participations/age-band';
import { audienceQuery, commentsQuery, discloseAudience } from '../../src/events/admin-audience';

test('ADMIN-10.1 civil birthdays, all boundaries, leap day and event timezone', () => {
  for (const [birth, expected] of [['2009-06-02','under_18'],['2008-06-01','18_24'],['2002-06-01','18_24'],['2001-06-01','25_34'],['1992-06-01','25_34'],['1991-06-01','35_plus']] as const)
    assert.equal(band(birth,'2026-06-01T12:00:00Z','UTC'),expected);
  assert.equal(band('2008-06-02','2026-06-01T12:00:00Z','UTC'),'under_18');
  assert.equal(band('2008-02-29','2026-02-28T12:00:00Z','UTC'),'under_18');
  assert.equal(band('2008-02-29','2026-03-01T12:00:00Z','UTC'),'18_24');
  assert.equal(band('2008-06-02','2026-06-02T01:00:00Z','America/Sao_Paulo'),'under_18');
  assert.equal(band('2008-06-02','2026-06-02T01:00:00Z','UTC'),'18_24');
  for (const birth of [null,'invalid','2026-02-30','2030-01-01']) assert.equal(band(birth,'2026-06-01T12:00:00Z','UTC'),null);
  assert.equal(band('2000-01-01','bad','UTC'),null);
});

test('ADMIN-10.1 positive populations disclose zero, unit and unanimous cells independently', () => {
 for(const population of [0,1,5,19,20,30]) {
  const row={dimension:'gender',category:'Outro',label:'Outro',n:population,denominator:population,incompatible:false};
  const result=discloseAudience([row,{...row,category:'Feminino',n:0}]);
  if(population===0) assert.deepEqual(result.gender,{available:false,reason:'NO_HISTORY'});
  else { assert.equal(result.gender.available,true); if(result.gender.available) assert.deepEqual(result.gender.items.map(r=>[r.count,r.percent]),[[population,100],[0,0]]); }
  assert.deepEqual(result.age,{available:false,reason:'NO_HISTORY'});
  assert.deepEqual(discloseAudience([{...row,incompatible:true},{...row,category:'Feminino',n:0,incompatible:true}]).gender,{available:false,reason:'INCOMPATIBLE_VERSION'});
 }
 const row={dimension:'gender',category:'Outro',label:'Outro',n:1,denominator:1,incompatible:false};
 for(const n of [-1,0.5,2,NaN,Infinity]) assert.throws(()=>discloseAudience([{...row,n}]));
 for(const denominator of [-1,0,0.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,2]) assert.throws(()=>discloseAudience([{...row,denominator}]));
 assert.throws(()=>discloseAudience([row,{...row,category:'Feminino',denominator:2}]));
 assert.throws(()=>discloseAudience([row,row]));
 const result=discloseAudience([row,{...row,dimension:'age',category:'under_18',n:5,denominator:5},{...row,dimension:'games',category:'a',n:1,denominator:2},{...row,dimension:'games',category:'b',n:2,denominator:2}]);
 assert.ok(result.age.available && result.gender.available && result.games.available);
 if(result.games.available) assert.deepEqual(result.games.items.map(r=>r.percent),[50,100]);
});

test('ADMIN-10.1 aggregate and comment SQL stays parameterized, isolated and reduced', () => {
  const id='abcdef00-0000-4000-8000-000000000001';const dialect=new PgDialect();
  const query=dialect.sqlToQuery(audienceQuery(id));assert.deepEqual(query.params,[id]);
  for(const part of ['DISTINCT ON (p.user_id)','p.arena_entered_at IS NOT NULL','ORDER BY p.user_id,p.arena_entered_at,p.id','LEFT JOIN participation_profile_snapshots','GROUP BY v.participation_id','age_band_at_event']) assert.ok(query.sql.includes(part),part);
  assert.doesNotMatch(query.sql,/FROM profiles|otherGender|email|birth_date/);
  const comments=dialect.sqlToQuery(commentsQuery(id));assert.deepEqual(comments.params,[id]);
  assert.match(comments.sql,/ORDER BY v.submitted_at DESC,v.id DESC LIMIT 3/);
  assert.doesNotMatch(comments.sql,/SELECT.*(?:user_id|participation_id|email)/);
});


test('ADMIN-10.1 missing snapshots do not imply incompatibility or disclose empty populations', () => {
  const q = new PgDialect().sqlToQuery(audienceQuery('abcdef00-0000-4000-8000-000000000001')).sql;
  assert.match(q, /FROM snapshots WHERE participation_id IS NOT NULL/);
  const row = { dimension: 'gender', category: 'Outro', label: 'Outro', n: 10, denominator: 20, incompatible: false };
  assert.equal(discloseAudience([row, {...row, category:'Feminino'}]).gender.available, true);
  assert.deepEqual(discloseAudience([]).gender, {available:false, reason:'NO_HISTORY'});
  assert.deepEqual(discloseAudience([{...row, n:20, incompatible:true}]).gender, {available:false, reason:'INCOMPATIBLE_VERSION'});
});
