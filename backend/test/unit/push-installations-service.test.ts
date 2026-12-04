import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type * as schema from "../../src/database/schema";
import { PushInstallationsService } from "../../src/push-notifications/push-installations.service";
import { ProblemException } from "../../src/common/errors/problem.exception";
const U=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const context={userId:U(1),sessionId:U(2)},id=U(3);
const input={provider:"expo" as const,platform:"android" as const,projectId:U(4),token:"ExpoPushToken[synthetic]",
  installationSecret:"a".repeat(64),revision:2};
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
function fixture(row:Record<string,unknown>|null=null,late=false){
  const queries:{sql:string;params:unknown[]}[]=[],events:string[]=[];let checks=0;
  const dialect=new PgDialect();
  const execute=async(statement:SQL)=>{
    const query=dialect.sqlToQuery(statement);queries.push(query);
    if(query.sql.includes('SELECT s.revoked_at IS NOT NULL'))return {rows:[{revoked:late&&++checks>1,expired:false,active:true,admin:false,secondFactor:false}]};
    if(query.sql.includes('secret_hash AS "secretHash"'))return {rows:row?[row]:[]};
    return {rows:[]};
  };
  const database={transaction:async(work:(tx:{execute:typeof execute})=>Promise<unknown>)=>{
    events.push('begin');try{const result=await work({execute});events.push('commit');return result;}
    catch(error){events.push('rollback');throw error;}
  },execute};
  return {service:new PushInstallationsService(database as unknown as NodePgDatabase<typeof schema>),queries,events};
}
const existing=()=>({userId:context.userId,sessionId:context.sessionId,secretHash:digest(input.installationSecret),
  tokenHash:digest(input.token),bindingId:U(5),revision:'2',platform:input.platform,projectId:input.projectId,status:'active'});
test("P02-C serviço: replay exato mantém binding e não escreve; segredo errado/revisão antiga são recusados",async()=>{
  const f=fixture(existing());const result=await f.service.register(context,id,input);
  assert.equal(result.bindingId,U(5));assert.ok(!f.queries.some(q=>q.sql.includes('INSERT INTO')));
  for(const changed of [{...input,installationSecret:'b'.repeat(64)},{...input,revision:1}]){
    const rejected=fixture(existing());await assert.rejects(rejected.service.register(context,id,changed));
    assert.deepEqual(rejected.events,['begin','rollback']);
  }
});
test("P02-C serviço: revalidação final recusa revogação após escrita e provoca rollback",async()=>{
  const f=fixture(null,true);
  await assert.rejects(f.service.register(context,id,input),(e:unknown)=>e instanceof ProblemException&&e.problem.code==='SESSION_REVOKED');
  assert.ok(f.queries.some(q=>q.sql.includes('INSERT INTO push_installations')));
  assert.deepEqual(f.events,['begin','rollback']);
  assert.ok(f.queries.every(q=>!q.params.includes(input.installationSecret)));
});
test("P02-C serviço: DELETE e revogação por receipt incluem binding exato; erro SQL não expõe parâmetros",async()=>{
  const f=fixture();await f.service.unlink(context,id,U(5));
  const update=f.queries.find(q=>q.sql.includes('UPDATE push_installations'))!;
  assert.ok(update.sql.includes('binding_id='));assert.ok(update.params.includes(U(5)));
  await f.service.revokeInvalidToken(id,digest(input.token),U(6));
  assert.ok(f.queries.at(-1)!.params.includes(U(6)));
  const database={transaction:async()=>{throw new Error(input.token+' '+input.installationSecret);}};
  const service=new PushInstallationsService(database as unknown as NodePgDatabase<typeof schema>);
  await assert.rejects(service.register(context,id,input),(e:unknown)=>{
    assert.ok(e instanceof ProblemException);assert.equal(e.problem.code,'PUSH_STORAGE_UNAVAILABLE');
    assert.ok(!String(e).includes(input.token));assert.ok(!String(e).includes(input.installationSecret));return true;
  });
});
