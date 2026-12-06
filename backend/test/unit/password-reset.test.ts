import "reflect-metadata";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import * as argon2 from "argon2";
import type { Pool } from "pg";
import { PasswordResetService, PasswordResetIpLimiter, isResetToken, resetTokenHash, PASSWORD_RESET_MESSAGE } from "../../src/auth/password-reset.service";
import { forgotPasswordSchema, resetPasswordSchema, PasswordResetController } from "../../src/auth/password-reset.controller";
import { AuthService } from "../../src/auth/auth.service";
import { LoginRateLimiterService } from "../../src/auth/login-rate-limiter.service";
import { RegistrationRateLimiterService } from "../../src/auth/registration-rate-limiter.service";
import { ResendEmailVerificationMailer, type ResendRequest } from "../../src/auth/email-verification-mailer";
import type { AuthenticatedRequest } from "../../src/auth/session-auth.guard";
import type { ProblemException } from "../../src/common/errors/problem.exception";

const uid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", at = "2026-12-05T15:00:00.000000Z";
const password = "Senha-nova-individual-2026!";
const code = () => randomBytes(32).toString("base64url");
const problem = (expected: string) => (error: unknown) => (error as ProblemException).problem?.code === expected;
function fixture(options: { missing?: boolean; cooldown?: boolean; limited?: boolean; consumed?: boolean;
  inactive?: boolean; failRevoke?: boolean; missingTarget?: boolean; changedPassword?: string } = {}) {
  const calls: Array<{ text: string; values: unknown[] }> = [];
  let released = 0;
  const query = async (text: string, values: unknown[] = []) => {
    calls.push({ text, values });
    if (text.startsWith("SELECT id,email FROM users")) return { rows: options.missing ? [] : [{ id: uid, email: "person@example.test" }] };
    if (text.includes("AS cooldown")) return { rows: [{ at, cooldown: Boolean(options.cooldown), limited: Boolean(options.limited) }] };
    if (text.startsWith('SELECT user_id AS "userId"')) return { rows: options.missingTarget ? [] : [{ userId: uid }] };
    if (text.startsWith("SELECT name,email")) return { rows: [{ name: "Nome da Pessoa", email: "person@example.test", active: !options.inactive }] };
    if (text.includes("SET used_at=d.at")) return { rowCount: options.consumed ? 0 : 1, rows: options.consumed ? [] : [{ at }] };
    if (text.startsWith("UPDATE sessions") && options.failRevoke) throw new Error("SIMULATED_REVOKE_FAILURE");
    return { rows: [], rowCount: 1 };
  };
  const pool = { query, connect: async () => ({ query, release: () => { released++; } }) } as unknown as Pool;
  return { pool, calls, released: () => released, service: new PasswordResetService(pool) };
}

test("PARTICIPANTE-03 recuperação normaliza e-mail e rejeita campos extras/senhas fora do contrato", () => {
  assert.equal(forgotPasswordSchema.parse({ email: " PERSON@example.test " }).email, "person@example.test");
  assert.equal(forgotPasswordSchema.safeParse({ email: "person@example.test", userId: uid }).success, false);
  assert.equal(resetPasswordSchema.safeParse({ token: code(), password }).success, true);
  for (const value of ["", "short", "x".repeat(129)]) assert.equal(resetPasswordSchema.safeParse({ token: code(), password: value }).success, false);
  for (const value of [null, "x", "a".repeat(44), "!".repeat(43)]) assert.equal(isResetToken(value), false);
});

test("PARTICIPANTE-03 emissão entrega token aleatório após commit e persiste somente hash", async () => {
  const f = fixture(), issued = await f.service.issue(" PERSON@example.test ", "::ffff:127.0.0.1");
  assert.ok(issued && isResetToken(issued.token));
  assert.equal(f.calls.at(-1)?.text, "COMMIT"); assert.equal(f.released(), 1);
  const insert = f.calls.find(call => call.text.startsWith("INSERT INTO password_reset_tokens"))!;
  assert.equal(insert.values[2], resetTokenHash(issued.token)); assert.equal(insert.values[4], "127.0.0.1");
  assert.equal(JSON.stringify(f.calls).includes(issued.token), false);
  assert.ok(insert.text.includes("interval '30 minutes'"));
  assert.ok(f.calls.findIndex(call => call.text.includes("FOR UPDATE")) < f.calls.findIndex(call => call.text.includes("AS cooldown")));
  assert.ok(f.calls.some(call => call.text.includes("SET expires_at") && call.text.includes("used_at IS NULL")));
});

for (const options of [{ missing: true }, { cooldown: true }, { limited: true }]) {
  test(`PARTICIPANTE-03 emissão suprimida sem apagar histórico: ${JSON.stringify(options)}`, async () => {
    const f = fixture(options);
    assert.equal(await f.service.issue("person@example.test", null), null);
    assert.ok(!f.calls.some(call => /^(INSERT|UPDATE|DELETE)/.test(call.text)));
  });
}

test("PARTICIPANTE-03 redefine senha, consome token e revoga sessões/refresh/desafios na mesma transação", async () => {
  const f = fixture(), token = code(); await f.service.reset(token, password);
  const update = f.calls.find(call => call.text.startsWith("UPDATE users"))!;
  assert.ok(await argon2.verify(String(update.values[1]), password));
  assert.equal(JSON.stringify(f.calls).includes(token), false);
  assert.ok(f.calls.some(call => call.text.startsWith("UPDATE admin_2fa_challenges")));
  assert.ok(f.calls.some(call => call.text.startsWith("UPDATE sessions") && call.text.includes("revoked_at IS NULL")));
  assert.ok(f.calls.some(call => call.text.startsWith("UPDATE refresh_tokens")));
  assert.equal(f.calls.at(-1)?.text, "COMMIT");
  assert.ok(!f.calls.some(call => /DELETE|TRUNCATE|DROP|user_totp_credentials|participation_profile_snapshots/.test(call.text)));
});

for (const options of [{ consumed: true }, { inactive: true }, { missingTarget: true }]) {
  test(`PARTICIPANTE-03 token indisponível não altera a senha: ${JSON.stringify(options)}`, async () => {
    const f = fixture(options); await assert.rejects(f.service.reset(code(), password), problem("PASSWORD_RESET_INVALID"));
    assert.ok(!f.calls.some(call => call.text.startsWith("UPDATE users")));
  });
}

test("PARTICIPANTE-03 falha na revogação exige rollback, sem sucesso parcial", async () => {
  const f = fixture({ failRevoke: true });
  await assert.rejects(f.service.reset(code(), password), /SIMULATED_REVOKE_FAILURE/);
  assert.equal(f.calls.at(-1)?.text, "ROLLBACK"); assert.equal(f.released(), 1);
  assert.ok(!f.calls.some(call => call.text === "COMMIT"));
});

for (const weak of ["password123", "person@example.test", "Nome da Pessoa"]) {
  test(`PARTICIPANTE-03 preserva política contextual de senha: ${weak}`, async () => {
    const f = fixture(); await assert.rejects(f.service.reset(code(), weak), problem("PASSWORD_COMPROMISED_OR_COMMON"));
    assert.ok(!f.calls.some(call => call.text.includes("SET used_at=")));
  });
}

test("PARTICIPANTE-03 limite por IP aceita dez tentativas e isola origens/fluxos", () => {
  const limiter = new PasswordResetIpLimiter();
  for (let n = 0; n < 10; n++) assert.equal(limiter.allow("127.0.0.1", false, 1000), true);
  assert.equal(limiter.allow("127.0.0.1", false, 1000), false);
  assert.equal(limiter.allow("127.0.0.2", false, 1000), true);
  assert.equal(limiter.allow("127.0.0.1", true, 1000), true);
  assert.equal(limiter.allow("127.0.0.1", false, 901000), true);
});

test("PARTICIPANTE-03 resposta pública idêntica para conta ausente, limitada e existente", async () => {
  const request = { headers: {}, socket: { remoteAddress: "127.0.0.1" } } as unknown as AuthenticatedRequest;
  for (const options of [{}, { missing: true }, { cooldown: true }, { limited: true }]) {
    const f = fixture(options), deliveries: string[] = [];
    const controller = new PasswordResetController(f.service, new PasswordResetIpLimiter(), {
      isAvailable: () => true, send: async email => { deliveries.push(email); },
    });
    assert.deepEqual(await controller.request({ email: "person@example.test" }, request), { message: PASSWORD_RESET_MESSAGE });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(deliveries.length, Object.keys(options).length ? 0 : 1);
  }
});

test("PARTICIPANTE-03 transporte usa configuração existente e mensagem de 30 minutos sem enviar de verdade", async () => {
  const messages: ResendRequest[] = [];
  const mailer = new ResendEmailVerificationMailer(async (_key, message) => { messages.push(message); },
    { apiKey: "synthetic", from: "sender@example.test", confirmationUrl: "https://example.test/confirm" });
  const token = code(); await mailer.sendPasswordReset("person@example.test", token);
  assert.equal(messages.length, 1); assert.ok(messages[0].text.includes(token));
  assert.ok(messages[0].text.includes("30 minutos")); assert.ok(messages[0].text.includes("Já tenho um código"));
});

test("PARTICIPANTE-03 login iniciado antes do reset não aceita hash antigo após aguardar lock", async () => {
  const oldHash = await argon2.hash(password), calls: string[] = [];
  const query = async (text: string) => {
    calls.push(text);
    if (text.includes("SELECT id, password_hash, is_active")) return { rowCount: 1, rows: [{ id: uid, password_hash: oldHash, is_active: true }] };
    if (text.includes("FOR UPDATE")) return { rowCount: 1, rows: [{ id: uid, password_hash: "changed-after-reset", is_active: true }] };
    return { rowCount: 0, rows: [] };
  };
  const pool = { query, connect: async () => ({ query, release() {} }) } as unknown as Pool;
  const auth = new AuthService(pool, new LoginRateLimiterService(), new RegistrationRateLimiterService());
  await assert.rejects(auth.login({ email: "person@example.test", password }));
  assert.ok(!calls.some(text => text.startsWith("INSERT INTO sessions")));
  assert.ok(calls.includes("ROLLBACK"));
});
