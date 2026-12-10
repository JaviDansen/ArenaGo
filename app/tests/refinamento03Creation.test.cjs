const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const {loadModule}=require('./helpers/questionnaireHarness.cjs');
const {eventIdentity}=loadModule('screens/admin/adminCreationForm.js',()=>({})).exports;
test('REF03 T03 identity normalizes optional metadata',()=>{
 const base={name:' Arena ',accessCode:'arena-test'};
 const plain=x=>JSON.parse(JSON.stringify(x));
 assert.deepEqual(plain(eventIdentity(base)),{name:'Arena',accessCode:'ARENA-TEST',iconKey:null,location:null});
 assert.equal(eventIdentity({...base,location:'  Arena A ',iconKey:'music'}).location,'Arena A');
 for(const location of [null,'','   ']) assert.equal(eventIdentity({...base,location}).location,null);
 assert.equal(eventIdentity({...base,location:'a'.repeat(240)}).location.length,240);
 assert.equal(eventIdentity({...base,location:'  Espaço físico  '}).location,'Espaço físico');
 assert.throws(()=>eventIdentity({...base,iconKey:'invalid'}));
 assert.throws(()=>eventIdentity({...base,location:'a'.repeat(241)}));
});
test('REF03 T03 setup offers only catalog and uses experience icons at stations',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../screens/admin/components/AdminSetupSteps.js'),'utf8');
 assert.ok(!source.includes("flow.run('experience')"));
 assert.match(source,/onPress=\{openCatalog\}/);
 assert.match(source,/<CatalogIcon iconKey=\{item.iconKey\} size=\{20\}/);
});
