import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEventBody, createExperienceBody, parseConfigurationExperienceRow } from '../../src/events/admin-configuration.dto';
const body = { name:'Arena',accessCode:'ARENA-TEST',timezone:'UTC',startsAt:'2090-01-01T00:00:00Z',officialEndsAt:'2090-01-01T01:00:00Z',operationalDeadlineAt:'2090-01-01T01:00:00Z',externalQueueEnabled:false };
test('REF03 T03 metadata optional and controlled',()=>{
  assert.equal(createEventBody.safeParse(body).success,true);
  assert.equal(createEventBody.parse({...body,iconKey:'music'}).iconKey,'music');
  assert.equal(createEventBody.safeParse({...body,iconKey:'external-url'}).success,false);
  assert.equal(createEventBody.parse({...body,location:'  Arena A  '}).location,'Arena A');
  for(const location of [null,'','   ']) assert.equal(createEventBody.parse({...body,location}).location,null);
  for(const location of ['a'.repeat(241),'Arena\nA']) assert.equal(createEventBody.safeParse({...body,location}).success,false);
});
test('REF03 T03 catalog required without deleting legacy read',()=>{
 const id='abcdef00-0000-4000-8000-000000000001';
 assert.equal(createExperienceBody.safeParse({name:'Free'}).success,false);
 assert.equal(createExperienceBody.safeParse({templateId:id}).success,true);
 assert.equal(createExperienceBody.safeParse({templateId:id,name:'Override'}).success,false);
 const at='2090-01-01T00:00:00.000000Z';
 const legacy=parseConfigurationExperienceRow({id,eventId:id,name:'Legacy',templateId:null,iconKey:null,queueAcceptingEntries:true,lastQueueOrder:'0',createdAt:at,updatedAt:at});
 assert.equal(legacy.name,'Legacy');assert.equal(legacy.templateId,undefined);
});
