const assert=require('node:assert/strict');
const test=require('node:test');
const {loadModule}=require('./helpers/questionnaireHarness.cjs');
function contextRig(beforeLogout, options = {}) {
  const calls=[];
  const manager={getSnapshot:()=>({isAuthenticated:true,identityStatus:'verified',user:{id:'participant',sessionId:'session'}}),
    getSessionEpoch:()=>1,getAccessToken:()=>null,logout:async()=>calls.push('logout')};
  const loaded=loadModule('context/AuthContext.js',id=>{
    if(id==='react')return {createContext:()=>({Provider:'Provider'}),useRef:value=>({current:value}),
      useState:initial=>[typeof initial==='function'?initial():initial,()=>{}],useEffect(){},useLayoutEffect(){}};
    if(id==='../services/authService')return {createAuthSessionManager:()=>manager};
    if(id==='../services/tokenStorage')return {defaultTokenStorage:{}};
    if(id==='../services/httpClient')return {httpClient:{}};
    if(id==='../services/pushNativeConfiguration')return {getNativePushConfiguration:()=>{
      calls.push('native-config');return {adapter:{},projectId:'project'};
    }};
    if(id==='../services/pushSessionBinding')return {createPushSessionBinding:()=>({receiver:{},manager:{
      beforeLogout:async()=>{calls.push('unlink');await beforeLogout?.();},requestPermission:async()=>false,
    }})};
    return require(id);
  });
  if (options.processAbsent) delete loaded.context.process;
  else if (options.env) loaded.context.process = { env: options.env };
  return {calls,value:loaded.exports.AuthProvider({sessionManager:manager,autoRestore:false,
    pushAdapter:options.autoNative ? undefined : {},pushProjectId:'project'}).props.value};
}
test('P02-C autenticação central desvincula antes do logout e preserva API Admin/Staff',async()=>{
  const r=contextRig();await r.value.logout();assert.deepEqual(r.calls,['unlink','logout']);
  assert.equal(typeof r.value.subscribeVerifiedPush,'function');assert.equal(typeof r.value.getAdminStaffSession,'function');
});
test('P02-C falha de rede no unlink nunca impede logout local',async()=>{
  const r=contextRig(async()=>{throw new Error('offline');});await r.value.logout();
  assert.deepEqual(r.calls,['unlink','logout']);
});

test('P02-C QA sem process mantém push desligado e não carrega configuração nativa',()=>{
  const r=contextRig(null,{processAbsent:true,autoNative:true});
  assert.deepEqual(r.calls,[]);
  assert.equal(typeof r.value.logout,'function');
});
test('P02-C flag ausente desliga push; flag explícita carrega configuração nativa',()=>{
  assert.deepEqual(contextRig(null,{env:{},autoNative:true}).calls,[]);
  assert.deepEqual(contextRig(null,{env:{EXPO_PUBLIC_PUSH_ENABLED:'false'},autoNative:true}).calls,[]);
  assert.deepEqual(contextRig(null,{env:{EXPO_PUBLIC_PUSH_ENABLED:'true'},autoNative:true}).calls,['native-config']);
});
test('P02-C configuração nativa protege process ausente e exige flag, plataforma e projeto válidos',()=>{
  const projectId='00000000-0000-4000-8000-000000000001';
  function rig(env,platform='android') {
    const calls=[];
    const loaded=loadModule('services/pushNativeConfiguration.js',id=>{
      if(id==='react-native')return {Platform:{OS:platform}};
      if(id==='./expoNotificationsAdapter')return {createExpoNotificationsAdapter:()=>({native:true})};
      if(id==='expo-notifications'){calls.push('native-load');return {};}
      return require(id);
    });
    if(env===undefined)delete loaded.context.process;
    else loaded.context.process={env};
    return {calls,get:loaded.exports.getNativePushConfiguration};
  }
  for(const r of [rig(),rig({}),rig({EXPO_PUBLIC_PUSH_ENABLED:'false'}),
    rig({EXPO_PUBLIC_PUSH_ENABLED:'true',EXPO_PUBLIC_EXPO_PROJECT_ID:'invalid'}),
    rig({EXPO_PUBLIC_PUSH_ENABLED:'true',EXPO_PUBLIC_EXPO_PROJECT_ID:projectId},'web')]) {
    assert.equal(r.get(),null);assert.deepEqual(r.calls,[]);
  }
  const enabled=rig({EXPO_PUBLIC_PUSH_ENABLED:'true',EXPO_PUBLIC_EXPO_PROJECT_ID:projectId});
  assert.equal(enabled.get().projectId,projectId);
  assert.equal(enabled.get().adapter.native,true);
  assert.deepEqual(enabled.calls,['native-load']);
  enabled.get();assert.deepEqual(enabled.calls,['native-load']);
});
