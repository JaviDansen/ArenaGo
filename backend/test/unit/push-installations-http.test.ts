import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Module, type INestApplication } from "@nestjs/common";
import { APP_FILTER, NestFactory } from "@nestjs/core";
import supertest from "supertest";
import { AuthService } from "../../src/auth/auth.service";
import { SessionAuthGuard } from "../../src/auth/session-auth.guard";
import { ProblemDetailsExceptionFilter } from "../../src/common/errors/problem-details.filter";
import { PushInstallationsController } from "../../src/push-notifications/push-installations.controller";
import { PushInstallationsService } from "../../src/push-notifications/push-installations.service";
import { useHttpUnitEnvironment } from "./helpers/http-unit-environment";

useHttpUnitEnvironment();
const U=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const principal={userId:U(1),sessionId:U(2)};
const body={provider:"expo",platform:"android",projectId:U(3),token:"ExpoPushToken[synthetic_token_only]",
  installationSecret:"a".repeat(64),revision:1};
const calls: unknown[][]=[];
@Module({controllers:[PushInstallationsController],providers:[SessionAuthGuard,
  {provide:AuthService,useValue:{authenticateBearerToken:async()=>principal}},
  {provide:PushInstallationsService,useValue:{
    register:async(...args:unknown[])=>{calls.push(args);return {installationId:args[1],bindingId:U(5),status:"active"};},
    unlink:async(...args:unknown[])=>{calls.push(args);},
  }}, {provide:APP_FILTER,useClass:ProblemDetailsExceptionFilter},
]})
class PushHttpTestModule {}
let app:INestApplication;
before(async()=>{app=await NestFactory.create(PushHttpTestModule,{logger:false});await app.init();});
after(async()=>{await app?.close();});
test("P02-C HTTP sessão obrigatória, principal oficial e resposta mínima sem credenciais",async()=>{
  const http=supertest(app.getHttpServer()),path=`/me/push-installations/${U(4)}`,before=calls.length;
  assert.equal((await http.put(path).send(body)).status,401);assert.equal(calls.length,before);
  const response=await http.put(path).set("Authorization","Bearer synthetic").send(body);
  assert.equal(response.status,200);assert.equal(response.headers["cache-control"],"no-store");
  assert.deepEqual(response.body,{installationId:U(4),bindingId:U(5),status:"active"});
  assert.deepEqual(calls.at(-1)?.slice(0,2),[principal,U(4)]);
  assert.ok(!JSON.stringify(response.body).includes(body.token));
  assert.ok(!JSON.stringify(response.body).includes(body.installationSecret));
});
test("P02-C HTTP corpo estrito recusa titular arbitrário, segredo ausente e revisão inválida",async()=>{
  const http=supertest(app.getHttpServer()),path=`/me/push-installations/${U(4)}`,before=calls.length;
  for(const payload of [{...body,userId:U(9)},{...body,sessionId:U(9)},{...body,installationSecret:undefined},
    {...body,revision:0},{...body,revision:1.5},{...body,token:"not-a-token"}]){
    const result=await http.put(path).set("Authorization","Bearer synthetic").send(payload);
    assert.equal(result.status,400);assert.ok(!JSON.stringify(result.body).includes(body.installationSecret));
  }
  assert.equal(calls.length,before);
});
test("P02-C HTTP DELETE exige bindingId e transmite conta/sessão oficiais",async()=>{
  const http=supertest(app.getHttpServer()),path=`/me/push-installations/${U(4)}`;
  assert.equal((await http.delete(path).set("Authorization","Bearer synthetic").send({})).status,400);
  const response=await http.delete(path).set("Authorization","Bearer synthetic").send({bindingId:U(5)});
  assert.equal(response.status,204);assert.deepEqual(calls.at(-1),[principal,U(4),U(5)]);
});
