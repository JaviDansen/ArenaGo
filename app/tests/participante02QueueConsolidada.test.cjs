const assert=require('node:assert/strict');
const test=require('node:test');
const {services,U,deferred}=require('./helpers/participante02Harness.cjs');
const context={userId:U(1),participationId:U(2),eventId:U(3)};
const experienceId=U(4),entryId=U(5),key=U(6);
const waiting=()=>({id:entryId,experienceId,experienceName:'Experiência',status:'waiting',position:1});
function rig() {
  const env=services(), {createArenaQueueCoordinator}=env.load('services/arenaQueueService.js');
  const {createArenaQueueIntentStorage,createArenaWithdrawalIntentStorage}=env.load('services/arenaQueueIntentStorage.js');
  const storage=createArenaQueueIntentStorage(),withdrawalStorage=createArenaWithdrawalIntentStorage();
  const state={entry:waiting(),posts:[],alive:true,failReads:false,handler:async()=>({})};
  const client={ get:async path=>{
    if(state.failReads)throw Object.assign(new Error('offline'),{isNetworkError:true});
    return path.endsWith('/queue')?{participationId:U(2),observedAt:'2026-12-04T15:01:00Z',currentQueueEntry:state.entry}
      :{eventId:U(3),observedAt:'2026-12-04T15:00:00Z',acceptingNewQueueEntries:true,
        experiences:[{id:experienceId,name:'Experiência',waitingCount:0,acceptingNewQueueEntries:true}]};
  },post:async(...args)=>{state.posts.push(args);return state.handler(...args);}};
  const manager=createArenaQueueCoordinator({client,storage,withdrawalStorage,createKey:()=>key,isCurrent:()=>state.alive});
  return {env,state,client,manager,storage,withdrawalStorage};
}
const official=()=>({participationId:U(2),queueEntryId:entryId,experienceId,status:'closed',closedAt:'2026-12-04T15:02:00Z'});
for(const status of ['waiting','called'])test(`P02-B retirada ${status}: intenção antes do POST e participação preservada`,async()=>{
  const r=rig();
  if(status==='called')r.state.entry={...waiting(),status,serviceSession:{id:U(7),status:'pending',station:{id:U(8),label:'A'}}};
  r.state.handler=async(path,body,options)=>{
    assert.equal((await r.withdrawalStorage.get(U(1))).queueEntryId,entryId);
    assert.equal(options.headers['Idempotency-Key'],key);
    assert.equal(path,`/participations/${U(2)}/queue-entries/${entryId}/withdraw`);
    assert.equal(options.outcomeUnknownOnNetworkError,true);
    r.state.entry=null;return official();
  };
  const result=await r.manager.withdraw(context,entryId);
  assert.equal(result.kind,'withdrawn');assert.equal(result.state.currentQueueEntry,null);
  assert.equal(await r.withdrawalStorage.get(U(1)),null);
  assert.equal(r.state.posts.length,1);
});
test('P02-B resultado desconhecido preserva chave; leitura/polling nunca repete POST',async()=>{
  const r=rig();r.state.handler=async()=>{throw Object.assign(new Error('timeout'),{isTimeout:true});};
  assert.equal((await r.manager.withdraw(context,entryId)).kind,'unconfirmed');
  await r.manager.read(context);await r.manager.read(context);assert.equal(r.state.posts.length,1);
  r.state.handler=async()=>{r.state.entry=null;return official();};
  assert.equal((await r.manager.withdraw(context,entryId)).kind,'withdrawn');
  assert.deepEqual(r.state.posts.map(p=>p[2].headers['Idempotency-Key']),[key,key]);
});
for(const cause of ['conclusão','ausência','remoção'])test(`P02-B ${cause} concorrente nunca vira retirada confirmada; entrada nova preservada`,async()=>{
  const r=rig();r.state.handler=async()=>{r.state.entry={...waiting(),id:U(10)};throw new Error(cause);};
  const result=await r.manager.withdraw(context,entryId);
  assert.equal(result.kind,'entry_gone');assert.equal(result.state.currentQueueEntry.id,U(10));
  assert.equal(await r.withdrawalStorage.get(U(1)),null);
});
test('P02-B releitura falha: state null, intenção preservada, fallback não confirma atualidade',async()=>{
  const r=rig();r.state.handler=async()=>{r.state.failReads=true;throw new Error('unknown');};
  const result=await r.manager.withdraw(context,entryId);
  assert.equal(result.kind,'unconfirmed');assert.equal(result.state,null);
  assert.equal(result.lastKnown.pendingWithdrawal.key,key);
  assert.equal((await r.withdrawalStorage.get(U(1))).key,key);
});
test('P02-B ingresso e retirada são mutuamente exclusivos; resposta tardia de outra sessão é recusada',async()=>{
  const r=rig(),gate=deferred();r.state.handler=()=>gate.promise;
  const first=r.manager.withdraw(context,entryId);
  while(!r.state.posts.length)await new Promise(resolve=>setImmediate(resolve));
  assert.equal((await r.manager.join(context,experienceId)).kind,'busy');
  r.state.alive=false;gate.resolve(official());await assert.rejects(first,/sessão/);
  assert.equal(r.state.posts.length,1);
});
test('P02-B fallback de ingresso mantém intenção e UTC explícito quando falta fuso oficial',async()=>{
  const r=rig();r.state.entry=null;r.state.handler=async()=>{r.state.failReads=true;return {};};
  const result=await r.manager.join(context,experienceId);
  assert.equal(result.state,null);assert.equal(result.lastKnown.pendingIntent.key,key);
  const {formatConfirmedAt}=r.env.load('utils/arenaQueuePresentation.js');
  assert.match(formatConfirmedAt('2026-12-04T15:00:00Z'),/15:00 UTC/);
  assert.equal(formatConfirmedAt('2026-12-04T15:00:00Z','America/Sao_Paulo'),'12:00');
});
test('P02-B nova entrada impede retirada antiga e mantém confirmação temporal das duas leituras',async()=>{
  const r=rig();r.state.entry={...waiting(),id:U(9)};
  const result=await r.manager.withdraw(context,entryId);
  assert.equal(result.kind,'entry_gone');assert.equal(r.state.posts.length,0);
  assert.equal(result.state.confirmedAt,'2026-12-04T15:00:00Z');
});
