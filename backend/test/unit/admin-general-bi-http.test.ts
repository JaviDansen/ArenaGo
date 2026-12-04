import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import supertest from 'supertest';
import { AuthService } from '../../src/auth/auth.service';
import { SessionAuthGuard } from '../../src/auth/session-auth.guard';
import { ProblemDetailsExceptionFilter } from '../../src/common/errors/problem-details.filter';
import { ProblemException } from '../../src/common/errors/problem.exception';
import { DRIZZLE_DATABASE } from '../../src/database/database.module';
import { AdminGeneralBiController } from '../../src/events/admin-general-bi.controller';
import { AdminGeneralBiService } from '../../src/events/admin-general-bi.service';

const id = 'abcdef00-0000-4000-8000-000000000001';
const sessionId = 'abcdef00-0000-4000-8000-000000000002';
let app: INestApplication;
let mode = 'admin';
let reads = 0;
const observedAt = '2026-12-03T12:00:00.000000Z';
const ratings = { count:0,mean:null,distribution:[1,2,3,4,5].map(stars=>({stars,count:0,percent:0})) };
const closedEvent = {id,name:'Evento recém-encerrado',timezone:'UTC',startDate:'2026-12-03'};
const newObservation = '2026-12-03T12:01:00.000000Z';
const noStay = {population:0,meanSeconds:null};
const eventStay = {
  durationA:{population:1,meanSeconds:0}, durationB:noStay,
};

@Module({ controllers:[AdminGeneralBiController],providers:[
  AdminGeneralBiService,SessionAuthGuard,
  {provide:AuthService,useValue:{authenticateBearerToken:async(token: string)=>{
    if (token !== 'unit-admin') throw new ProblemException({
      status:401,code:'INVALID_ACCESS_TOKEN',typeSlug:'invalid-access-token',
      title:'Autenticação obrigatória',detail:'Token inválido.',
    });
    return {userId:id,sessionId,roles:mode==='staff'?['staff']:['admin']};
  }}},
  {provide:DRIZZLE_DATABASE,useValue:{transaction: async (callback: (tx: object)=>Promise<unknown>) => {
    let step=0;
    return callback({execute:async()=>{
      reads++;
      if (++step===1) return {rows:[{active:true,admin:mode!=='staff',valid:true,revoked:false,expired:mode==='expired',
        secondFactor:mode!=='no-totp',emailVerified:true}]};
      if(step===2) return {rows:mode==='new-event'?[closedEvent]:[]};
      if(step===3) return {rows:[{observedAt:mode==='new-event'?newObservation:observedAt}]};
      if(step===4) return {rows:[{events:mode==='new-event'?
        [{id,arenaEntries:2,completed:0,ratings,ranking:[],...eventStay}]:[],overview:{arenaEntries:mode==='new-event'?2:0,
        completed:0,uniquePeople:mode==='new-event'?1:0,ratings,
        ranking:[],durationA:mode==='new-event'?eventStay.durationA:noStay,durationB:noStay}}]};
      assert.equal(step,5);
      return {rows:[]};
    }});
  }}},
]}) class TestModule {}

before(async()=>{
  app=await NestFactory.create(TestModule,{logger:false});
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new ProblemDetailsExceptionFilter());
  await app.listen(0,'127.0.0.1');
});
after(async()=>{await app?.close();});
const api = () => supertest(app.getHttpServer());
const request = (path:string) => api().post('/api/v1/admin/bi/'+path).set('Authorization','Bearer unit-admin');

test('ADMIN-11 HTTP protege relatório, descoberta e exportação com no-store',async()=>{
  mode='admin';
  const response=await request('report').send({mode:'overview'}).expect(200).expect('Cache-Control','no-store');
  assert.equal(response.body.observedAt,observedAt);
  assert.equal(response.body.ratings.mean,null);
  assert.deepEqual(response.body.events,[]);
  const file=await request('export').send({format:'csv',report:{mode:'overview'}}).expect(200).expect('Cache-Control','no-store');
  assert.match(Buffer.from(file.body.content,'base64').toString('utf8'),/"Participações efetivas";"0"/);
  const events=await api().get('/api/v1/admin/bi/events').set('Authorization','Bearer unit-admin').expect(200).expect('Cache-Control','no-store');
  assert.deepEqual(events.body,{items:[],nextOffset:null});
});

test('ADMIN-11 HTTP recusa filtros inválidos antes da consulta',async()=>{
  reads=0;
  await request('export').send({report:{mode:'comparison',eventIds:[id]},format:'csv'}).expect(400)
    .expect('Content-Type',/application\/problem\+json/u);
  assert.equal(reads,0);
});

for (const route of ['events','report','export'] as const) {
  for (const [state,token,status,code,expectedReads] of [
    ['admin',null,401,'MISSING_ACCESS_TOKEN',0],
    ['admin','invalid-token',401,'INVALID_ACCESS_TOKEN',0],
    ['staff','unit-admin',403,'ADMIN_REQUIRED',1],
    ['no-totp','unit-admin',401,'ADMIN_2FA_REQUIRED',1],
    ['expired','unit-admin',401,'SESSION_EXPIRED',1],
  ] as const) test('ADMIN-11 HTTP no-store em ' + route + ': ' + code, async()=>{
    mode=state;
    reads=0;
    const path='/api/v1/admin/bi/'+route;
    const call=route==='events'?api().get(path):api().post(path).send(route==='report'
      ?{mode:'overview'}:{report:{mode:'overview'},format:'pdf'});
    if(token) call.set('Authorization','Bearer '+token);
    const response=await call.expect(status).expect('Cache-Control','no-store');
    assert.equal(response.body.code,code);
    assert.equal(response.body.content,undefined);
    assert.equal(reads,expectedReads);
  });
}

test('ADMIN-11 HTTP exporta eventos e instante da nova leitura com os mesmos filtros',async()=>{
  mode='admin';
  reads=0;
  const filters = {mode:'overview',period:'custom',from:'2026-12-01',to:'2026-12-03'};
  const displayed=await request('report').send(filters).expect(200);
  assert.deepEqual(displayed.body.events,[]);
  assert.equal(displayed.body.observedAt,observedAt);
  mode='new-event';
  const updated=await request('report').send({...filters,eventIds:[id]}).expect(200);
  assert.equal(updated.body.events.length,1);
  assert.equal(updated.body.events[0].startDate,closedEvent.startDate);
  assert.deepEqual(updated.body.events[0].durationA,eventStay.durationA);
  assert.deepEqual(updated.body.events[0].durationB,eventStay.durationB);
  const file=await request('export').send({format:'csv',report:filters}).expect(200);
  const csv=Buffer.from(file.body.content,'base64').toString('utf8');
  assert.ok(csv.includes('"Período";"2026-12-01 a 2026-12-03"'));
  assert.ok(csv.includes('"Evento recém-encerrado (2026-12-03 · '+id+')"'));
  assert.ok(csv.includes('"Eventos abrangidos";"1"'));
  assert.ok(csv.includes('"Participações efetivas";"2"'));
  assert.ok(csv.includes('"Gerado em (UTC)";"'+newObservation+'"'));
  assert.ok(!csv.includes(observedAt));
  assert.equal(reads,15);
});
