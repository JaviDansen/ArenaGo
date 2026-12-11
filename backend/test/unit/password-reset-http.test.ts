import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { Module, type INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import supertest from "supertest";
import { PasswordResetController } from "../../src/auth/password-reset.controller";
import { PasswordResetService, PasswordResetIpLimiter, PASSWORD_RESET_MESSAGE } from "../../src/auth/password-reset.service";
import { RESEND_PASSWORD_DELIVERY } from "../../src/auth/password-reset.mailer";
import { ProblemException } from "../../src/common/errors/problem.exception";
import { ProblemDetailsExceptionFilter } from "../../src/common/errors/problem-details.filter";

let available = true, allowed = true, exists = true, resetError: Error | null = null;
const calls: Array<{ kind: string; values: unknown[] }> = [];
const token = "A".repeat(43);
@Module({ controllers: [PasswordResetController], providers: [
  { provide: PasswordResetService, useValue: {
    async issue(...values: unknown[]) { calls.push({ kind: "issue", values }); return exists ? { email: "person@example.test", token } : null; },
    async reset(...values: unknown[]) { calls.push({ kind: "reset", values }); if (resetError) throw resetError; },
  } },
  { provide: PasswordResetIpLimiter, useValue: { allow(...values: unknown[]) { calls.push({ kind: "limit", values }); return allowed; } } },
  { provide: RESEND_PASSWORD_DELIVERY, useValue: {
    isAvailable: () => available, async send(...values: unknown[]) { calls.push({ kind: "mail", values }); },
  } },
] }) class HttpModule {}
let app: INestApplication;
before(async () => {
  app = await NestFactory.create(HttpModule, { logger: false }); app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new ProblemDetailsExceptionFilter()); await app.listen(0, "127.0.0.1");
});
after(async () => { await app?.close(); });
beforeEach(() => { available = true; allowed = true; exists = true; resetError = null; calls.length = 0; });
const post = (route: string) => supertest(app.getHttpServer()).post(`/api/v1/auth/${route}`);

test("P03 HTTP recuperação pública tem 202 genérico/no-store e ignora IP forjado", async () => {
  const result = await post("forgot-password").set("X-Forwarded-For", "203.0.113.10").send({ email: " PERSON@EXAMPLE.TEST " });
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(result.status, 202); assert.deepEqual(result.body, { message: PASSWORD_RESET_MESSAGE });
  assert.equal(result.headers["cache-control"], "no-store");
  const issue = calls.find(call => call.kind === "issue")!;
  assert.equal(issue.values[0], "person@example.test"); assert.notEqual(issue.values[1], "203.0.113.10");
  assert.equal(JSON.stringify(result.body).includes(token), false);
});
test("P03 HTTP conta desconhecida e IP limitado conservam a mesma resposta", async () => {
  exists = false; const missing = await post("forgot-password").send({ email: "missing@example.test" });
  allowed = false; const limited = await post("forgot-password").send({ email: "person@example.test" });
  assert.equal(missing.status, 202); assert.equal(limited.status, 202); assert.deepEqual(missing.body, limited.body);
});
test("P03 HTTP envio indisponível é uniforme antes da consulta de conta", async () => {
  available = false; const result = await post("forgot-password").send({ email: "person@example.test" });
  assert.equal(result.status, 503); assert.equal(result.body.code, "EMAIL_DELIVERY_UNAVAILABLE");
  assert.equal(calls.length, 0);
});
test("P03 HTTP corpos desconhecidos não alteram conta/sessão e não chegam ao serviço", async () => {
  for (const body of [{ email: "person@example.test", userId: "foreign" }, { email: "invalid" }]) {
    assert.equal((await post("forgot-password").send(body)).status, 400);
  }
  assert.equal((await post("reset-password").send({ token, password: "Senha-segura-2026!", userId: "foreign" })).status, 400);
  assert.equal(calls.length, 0);
});
test("P03 HTTP redefinição não cria sessão ou devolve credenciais", async () => {
  const result = await post("reset-password").send({ token, password: "Senha-segura-2026!" });
  assert.equal(result.status, 200); assert.equal(result.body.reset, true);
  assert.equal(result.body.accessToken, undefined); assert.equal(result.body.refreshToken, undefined);
  assert.equal(result.headers["cache-control"], "no-store");
});
test("P03 HTTP token expirado e rate limit não declaram sucesso", async () => {
  resetError = new ProblemException({ typeSlug: "password-reset-invalid", title: "Inválido", status: 400,
    code: "PASSWORD_RESET_INVALID", detail: "Código inválido, expirado ou utilizado." });
  assert.equal((await post("reset-password").send({ token, password: "Senha-segura-2026!" })).body.code, "PASSWORD_RESET_INVALID");
  allowed = false;
  assert.equal((await post("reset-password").send({ token, password: "Senha-segura-2026!" })).status, 429);
});
