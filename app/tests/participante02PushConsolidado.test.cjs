const assert=require('node:assert/strict');
const test=require('node:test');
const {services,U,deferred}=require('./helpers/participante02Harness.cjs');
const flush=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
function registrationRig() {
  const env=services(),storage=env.load('services/pushInstallationStorage.js').createPushInstallationStorage();
  const state={identity:{userId:U(1),sessionId:U(2),epoch:1},permission:true,token:`ExpoPushToken[${'a'.repeat(20)}]`,
    asked:0,explained:0,puts:[],deletes:[],listener:null,putHandler:null};
  const adapter={platform:'android',hasPermission:async()=>state.permission,
    requestPermission:async()=>{state.asked++;return state.permission;},getToken:async()=>state.token,
    onTokenChange:fn=>{state.listener=fn;return()=>{state.listener=null;};}};
  const client={put:async(path,body,options)=>{
    state.puts.push({path,body,options});
    if(state.putHandler)return state.putHandler(path,body,options);
    return {installationId:path.split('/').at(-1),bindingId:U(100+state.puts.length),status:'active'};
  },delete:async(path,options)=>{state.deletes.push({path,options});throw new Error('offline');}};
  const manager=env.load('services/pushInstallationService.js').createPushInstallationManager({
    client,storage,adapter,getIdentity:()=>state.identity,projectId:U(3),
    explainPermission:async()=>{state.explained++;return true;},receiver:{cancel(){}}});
  return {env,state,adapter,client,manager,storage};
}
test('P02-C permissão negada não bloqueia o app nem repete a solicitação',async()=>{
  const r=registrationRig();r.state.permission=false;
  assert.equal(await r.manager.requestPermission(),false);
  assert.equal(await r.manager.requestPermission(),false);
  assert.equal(r.state.explained,1);assert.equal(r.state.asked,1);assert.equal(r.state.puts.length,0);
});
test('P02-C permissão concedida registra token; renovação recebe revisão e binding novos',async()=>{
  const r=registrationRig();await r.manager.requestPermission();
  assert.equal(r.state.puts.length,1);
  assert.equal(r.state.puts[0].body.revision,1);
  assert.equal(r.state.puts[0].body.installationSecret.length,64);
  await r.manager.sync();assert.equal(r.state.puts.length,1,'mesmo token não cria registros periódicos');
  r.manager.start();await flush();r.state.token='ExpoPushToken[bbbbbbbbbbbbbbbbbbbb]';r.state.listener();await flush();
  assert.equal(r.state.puts.length,2);assert.equal(r.state.puts[1].body.revision,2);
  await r.manager.beforeLogout();
  assert.equal(r.state.deletes[0].options.body.bindingId,U(102));
  r.manager.stop();
});
test('P02-C resposta desconhecida reapresenta revisão e prova originais, inclusive após reabertura',async()=>{
  const r=registrationRig();r.state.putHandler=async()=>{throw new Error('timeout');};
  await r.manager.sync();await r.manager.sync();
  assert.equal(r.state.puts[0].body.revision,r.state.puts[1].body.revision);
  assert.equal(r.state.puts[0].body.installationSecret,r.state.puts[1].body.installationSecret);
  const fresh=r.env.load('services/pushInstallationStorage.js').createPushInstallationStorage();
  const record=await fresh.prepare({token:r.state.token,userId:U(1),sessionId:U(2),projectId:U(3),platform:'android'});
  assert.equal(record.revision,1);
});
test('P02-C logout offline conclui; DELETE contém versão exata e nunca token ou segredo',async()=>{
  const r=registrationRig();await r.manager.sync();await r.manager.beforeLogout();
  assert.equal(r.state.deletes.length,1);
  const serialized=JSON.stringify(r.state.deletes[0]);
  assert.ok(!serialized.includes(r.state.token));assert.ok(!serialized.includes('installationSecret'));
  assert.equal(r.state.deletes[0].options.timeoutMs,1200);
});
test('P02-C token alterado durante PUT em voo é registrado depois, sem perder a renovação',async()=>{
  const r=registrationRig(),gate=deferred();
  r.state.putHandler=(path)=>gate.promise.then(()=>({installationId:path.split('/').at(-1),bindingId:U(101),status:'active'}));
  r.manager.start();await flush();assert.equal(r.state.puts.length,1);
  r.state.token='ExpoPushToken[cccccccccccccccccccc]';r.state.listener();gate.resolve();await flush();
  assert.equal(r.state.puts.length,2);assert.equal(r.state.puts[1].body.token,r.state.token);r.manager.stop();
});
test('P02-C troca de conta ignora resposta tardia e avança revisão da instalação',async()=>{
  const r=registrationRig(),gate=deferred();
  r.state.putHandler=path=>gate.promise.then(()=>({installationId:path.split('/').at(-1),bindingId:U(101),status:'active'}));
  const old=r.manager.sync();await flush();r.manager.stop();
  r.state.identity={userId:U(8),sessionId:U(9),epoch:2};r.state.putHandler=null;
  r.manager.start();gate.resolve();await old;await flush();
  assert.equal(r.state.puts[0].options.isRequestCurrent(),false);
  assert.equal(r.state.puts.at(-1).body.revision,2);
  await r.manager.beforeLogout();assert.equal(r.state.deletes[0].options.body.bindingId,U(102));
});
function receptionRig() {
  const env=services();let identity={userId:U(1),sessionId:U(2),epoch:1},vibrations=0,navigations=0;
  const alerts=env.load('services/queueAlertService.js').createCallAlertCoordinator({vibrate:()=>vibrations++});
  const state={participation:{id:U(4),eventId:U(5),status:'active'},queue:{participationId:U(4),currentQueueEntry:{
    id:U(6),experienceId:U(7),experienceName:'Experiência',status:'called',serviceSession:{id:U(8),status:'pending',station:{id:U(9),label:'A'}}}},
    paths:[],gate:null};
  const receiver=env.load('services/pushNotificationReceiver.js').createPushNotificationReceiver({
    client:{get:async path=>{state.paths.push(path);if(state.gate)await state.gate.promise;return path.endsWith('/current')?{participation:state.participation}:state.queue;}},
    getIdentity:()=>identity,alerts,onVerifiedCall:async s=>{if(s.opened&&s.isCurrent())navigations++;}});
  alerts.observe({identity,participationId:U(4),occurrence:null,isInitial:true});
  return {env,state,receiver,alerts,get identity(){return identity;},set identity(v){identity=v;},get vibrations(){return vibrations;},get navigations(){return navigations;}};
}
const signal=()=>({v:1,type:'station_called',occurrenceId:U(8)});
test('P02-C push e polling deduplicam ocorrência oficial; nova ocorrência vibra novamente',async()=>{
  const r=receptionRig();assert.equal(await r.receiver.receive(signal()),true);assert.equal(r.vibrations,1);
  r.alerts.observe({identity:r.identity,participationId:U(4),occurrence:{kind:'station',id:U(8)}});
  assert.equal(r.vibrations,1);
  r.state.queue.currentQueueEntry.serviceSession.id=U(10);
  assert.equal(await r.receiver.receive({...signal(),occurrenceId:U(10)}),true);assert.equal(r.vibrations,2);
});
test('P02-C abertura fria consulta estado oficial e navega sem vibração retroativa',async()=>{
  const r=receptionRig();assert.equal(await r.receiver.receive(signal(),{opened:true,cold:true}),true);
  assert.equal(r.vibrations,0);assert.equal(r.navigations,1);
  assert.deepEqual(r.state.paths,['/participations/current',`/participations/${U(4)}/queue`]);
});
test('P02-C ocorrência resolvida, outra conta ou falha de consulta nunca navega',async()=>{
  const r=receptionRig();r.state.queue.currentQueueEntry=null;
  assert.equal(await r.receiver.receive(signal(),{opened:true}),false);assert.equal(r.navigations,0);
  r.state.participation=null;assert.equal(await r.receiver.receive(signal(),{opened:true}),false);
  const next=receptionRig(),gate=deferred();next.state.gate=gate;
  const flight=next.receiver.receive(signal(),{opened:true});next.identity={userId:U(20),sessionId:U(21),epoch:2};gate.resolve();
  assert.equal(await flight,false);assert.equal(next.navigations,0);
  const broken=receptionRig();broken.state.gate={promise:Promise.reject(new Error('offline'))};
  assert.equal(await broken.receiver.receive(signal(),{opened:true}),false);assert.equal(broken.navigations,0);
});
test('P02-C chamada externa usa callId e não confirma entrada operacional',async()=>{
  const r=receptionRig();r.state.participation={id:U(4),eventId:U(5),status:'waiting',externalEntryCall:{
    callId:U(30),eventId:U(5),participationId:U(4),kind:'external_entry',status:'pending'}};
  assert.equal(await r.receiver.receive({v:1,type:'external_entry_called',occurrenceId:U(30)},{opened:true}),true);
  assert.equal(r.state.participation.status,'waiting');assert.equal(r.state.paths.length,1);
});
test('P02-C formato desconhecido ou identificador inválido não inicia consulta',async()=>{
  const r=receptionRig();
  for(const data of [{...signal(),v:2},{...signal(),userId:U(1)},{...signal(),occurrenceId:'bad'},null])
    assert.equal(await r.receiver.receive(data,{opened:true}),false);
  assert.equal(r.state.paths.length,0);
});

test('P02-C memória compartilhada deduplica entre gerenciadores e respeita segundo plano/retomada',()=>{
  const env=services(),{createCallAlertMemory,createCallAlertCoordinator}=env.load('services/queueAlertService.js');
  const memory=createCallAlertMemory({limit:2});let count=0,active=true;
  const options={memory,vibrate:()=>count++,isAppActive:()=>active};
  const a=createCallAlertCoordinator(options),b=createCallAlertCoordinator(options);
  const observation={identity:{userId:U(1),sessionId:U(2),epoch:1},participationId:U(4),occurrence:{kind:'external',id:U(30)}};
  a.observe({...observation,occurrence:null,isInitial:true});
  assert.equal(a.observe(observation),true);assert.equal(b.observe(observation),false);assert.equal(count,1);
  active=false;a.observe({...observation,occurrence:{kind:'external',id:U(31)}});
  active=true;assert.equal(b.observe({...observation,occurrence:{kind:'external',id:U(31)},isResuming:true}),false);
  assert.equal(a.observe({...observation,occurrence:{kind:'external',id:U(32)}}),true);
  assert.ok(memory.size<=4);assert.equal(count,2);
});

test('P02-C adaptador Expo trata foreground, abertura, cold start e remove listeners',async()=>{
  const env=services(),calls=[],seen=[];let received,opened;
  const n={AndroidImportance:{HIGH:4},getPermissionsAsync:async()=>({granted:true}),
    requestPermissionsAsync:async()=>({granted:true}),setNotificationChannelAsync:async(id)=>calls.push(id),
    getExpoPushTokenAsync:async({projectId})=>{assert.equal(projectId,U(3));return {data:'ExpoPushToken[synthetic]'};},
    setNotificationHandler:handler=>{n.handler=handler;},
    addNotificationReceivedListener:fn=>{received=fn;return {remove:()=>calls.push('remove-received')};},
    addNotificationResponseReceivedListener:fn=>{opened=fn;return {remove:()=>calls.push('remove-opened')};},
    getLastNotificationResponseAsync:async()=>({notification:{request:{content:{data:signal()}}}})};
  const adapter=env.load('services/expoNotificationsAdapter.js').createExpoNotificationsAdapter(n,'android');
  assert.equal(await adapter.getToken(U(3)),'ExpoPushToken[synthetic]');assert.equal(calls[0],'arena-calls');
  const stop=adapter.listen((data,options)=>seen.push({data,options}));await flush();
  received({request:{content:{data:signal()}}});opened({notification:{request:{content:{data:signal()}}}});
  assert.equal(seen.length,3);assert.equal(seen[0].options.cold,true);assert.equal(seen[1].options.opened,false);
  assert.equal((await n.handler.handleNotification()).shouldShowBanner,false);
  stop();received({request:{content:{data:signal()}}});assert.equal(seen.length,3);
  assert.ok(calls.includes('remove-received'));assert.ok(calls.includes('remove-opened'));
});
