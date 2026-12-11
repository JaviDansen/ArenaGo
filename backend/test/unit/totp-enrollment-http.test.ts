import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Module, type INestApplication } from "@nestjs/common";
import { APP_FILTER, NestFactory } from "@nestjs/core";
import supertest from "supertest";
import { AuthService } from "../../src/auth/auth.service";
import { SessionAuthGuard } from "../../src/auth/session-auth.guard";
import { TotpEnrollmentController } from "../../src/auth/totp-enrollment.controller";
import { TotpEnrollmentService } from "../../src/auth/totp-enrollment.service";
import { ResendEmailVerificationMailer, type ResendRequest } from "../../src/auth/email-verification-mailer";
import { ProblemDetailsExceptionFilter } from "../../src/common/errors/problem-details.filter";

const actor = { userId: "abcdef00-0000-4000-8000-000000000001", sessionId: "abcdef00-0000-4000-8000-000000000002" };
const grantId = "abcdef00-0000-4000-8000-000000000003";
const input = { tempToken: "synthetic-challenge", activationToken: "a".repeat(43) };
const expiresAt = "2026-12-04T00:30:00.000Z";
let invitation: unknown;
let calls = 0;

@Module({ controllers: [TotpEnrollmentController], providers: [
  SessionAuthGuard,
  { provide: AuthService, useValue: { authenticateBearerToken: async () => actor } },
  { provide: TotpEnrollmentService, useValue: {
    invite: async (principal: unknown, id: string, reissue: boolean) => {
      invitation = { principal, id, reissue };
      return { accepted: true, expiresAt };
    },
    enroll: async (body: { code?: string }) => {
      calls++;
      return body.code === undefined
        ? { secret: "A".repeat(32), otpauthUri: "otpauth://totp/ArenaGo:fixture?secret=" + "A".repeat(32) }
        : { activated: true, recoveryCodes: Array.from({ length: 10 }, (_, i) => i.toString(16).padStart(32, "0")) };
    },
  } },
  { provide: APP_FILTER, useClass: ProblemDetailsExceptionFilter },
] })
class EnrollmentHttpTestModule {}

let app: INestApplication;
before(async () => {
  app = await NestFactory.create(EnrollmentHttpTestModule, { logger: false });
  app.setGlobalPrefix("api/v1");
  await app.init();
});
after(async () => { await app?.close(); });

test("ADMIN-12.B HTTP convite exige sessão e usa somente o identificador da concessão", async () => {
  const http = supertest(app.getHttpServer()), path = "/api/v1/admin/roles/totp-invitation";
  assert.equal((await http.post(path).send({ grantId, reissue: false })).status, 401);
  assert.equal(invitation, undefined);
  const authenticated = () => http.post(path).set("Authorization", "Bearer fixture");
  assert.equal((await authenticated().send({ grantId, reissue: false, email: "other@example.test" })).status, 400);
  assert.equal(invitation, undefined);
  const reply = await authenticated().send({ grantId, reissue: true });
  assert.equal(reply.status, 202);
  assert.equal(reply.headers["cache-control"], "no-store");
  assert.deepEqual(reply.body, { accepted: true, expiresAt });
  assert.deepEqual(invitation, { principal: actor, id: grantId, reissue: true });
});

test("ADMIN-12.B HTTP duas provas no corpo, QR local, respostas mínimas e sem cache", async () => {
  const http = supertest(app.getHttpServer()), root = "/api/v1/auth/2fa/enrollment/";
  const originalCalls = calls;
  for (const body of [{}, { ...input, grantId }, { ...input, activationToken: "malformed" }]) {
    assert.equal((await http.post(root + "setup").set("Authorization", "Bearer fixture").send(body)).status, 400);
  }
  assert.equal(calls, originalCalls);
  const setup = await http.post(root + "setup").send(input);
  const confirm = await http.post(root + "confirm").send({ ...input, code: "123456" });
  assert.deepEqual(Object.keys(setup.body).sort(), ["qrRows", "secret"]);
  assert.ok(setup.body.qrRows.length >= 21);
  assert.ok(setup.body.qrRows.every((row: string) => row.length === setup.body.qrRows.length && /^[01]+$/.test(row)));
  assert.deepEqual(Object.keys(confirm.body).sort(), ["activated", "recoveryCodes"]);
  assert.equal(confirm.body.recoveryCodes.length, 10);
  for (const response of [setup, confirm]) {
    assert.equal(response.status, 200);
    assert.equal(response.headers["cache-control"], "no-store");
  }
});

test("ADMIN-12.B entrega a autorização em texto para o destinatário autorizado sem a colocar em URL", async () => {
  const sends: { message: ResendRequest; key: string }[] = [];
  const mailer = new ResendEmailVerificationMailer(async (_, message, key) => { sends.push({ message, key }); }, {
    apiKey: "fixture", from: "onboarding@resend.dev", confirmationUrl: "https://example.test/verify", testRecipient: "holder@example.test",
  });
  await assert.rejects(mailer.sendTotpInvitation("other@example.test", input.activationToken));
  assert.equal(sends.length, 0);
  await mailer.sendTotpInvitation("holder@example.test", input.activationToken);
  assert.deepEqual(sends[0].message.to, ["holder@example.test"]);
  assert.ok(sends[0].message.text.includes(input.activationToken));
  assert.ok(!sends[0].message.html.includes("href="));
  assert.match(sends[0].key, /^[a-f0-9]{64}$/);
  assert.ok(!sends[0].key.includes(input.activationToken));
});
