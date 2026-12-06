import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { Pool } from "pg";
import { TotpActivationService } from "../../src/auth/totp-activation.service";
import { PasswordResetService } from "../../src/auth/password-reset.service";
import { signTempTwoFactorToken } from "../../src/auth/token.util";
import { verifyTotpChallengeSignature } from "../../src/auth/totp-challenge";
import { encryptTotpSecret, readTotpKeys, totpCode } from "../../src/auth/totp-activation.crypto";
import { ProblemException } from "../../src/common/errors/problem.exception";

process.env.TOTP_ENCRYPTION_KEY = Buffer.alloc(32, 11).toString("base64");
process.env.TOTP_RECOVERY_HMAC_KEY = Buffer.alloc(32, 22).toString("base64");
const keys = readTotpKeys(process.env), secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { resolve, promise }; };
const invalid = (error: unknown) => error instanceof ProblemException && error.problem.code === "TOTP_CHALLENGE_INVALID";

/** Modelo controlado da serialização por users: não comprova locks PostgreSQL. */
function fixture(options: { challenge?: "missing" | "foreign" | "jti" | "times" | "consumed" | "invalidated" | "expired";
  pauseReset?: boolean; pauseBootstrap?: boolean } = {}) {
  const userId = randomUUID(), authorization = randomUUID(), now = Date.now();
  const tempToken = signTempTwoFactorToken(userId, { nowMs: now });
  const claims = verifyTotpChallengeSignature(tempToken)!;
  let challengeActive = options.challenge !== 'invalidated', activated = false, credentialPresent = true;
  const persisted = {
    jti: options.challenge === 'jti' ? randomUUID() : claims.jti,
    userId: options.challenge === 'foreign' ? randomUUID() : claims.sub,
    iat: options.challenge === 'times' ? claims.iat - 1 : claims.iat,
    exp: claims.exp, consumed: options.challenge === 'consumed',
  };
  const databaseNow = options.challenge === 'expired' ? (claims.exp + 1) * 1000 : now;
  let held = false; const waiting: Array<() => void> = [];
  const resetLocked = deferred(), releaseReset = deferred(), bootstrapLocked = deferred(), releaseBootstrap = deferred();
  const calls: Array<{ owner: string; text: string; values: unknown[] }> = [];
  const acquire = () => new Promise<void>(resolve => {
    if (!held) { held = true; resolve(); } else waiting.push(resolve);
  });
  const unlock = () => { const next = waiting.shift(); if (next) next(); else held = false; };
  let nextId = 0;
  const pool = {
    query: async () => ({ rows: [{ userId }], rowCount: 1 }),
    connect: async () => {
      const owner = `tx${++nextId}`; let ownsLock = false;
      const query = async (text: string, values: unknown[] = []) => {
        calls.push({ owner, text, values });
        if (text.includes("FROM users") && text.includes("FOR UPDATE")) {
          await acquire(); ownsLock = true;
          if (text.startsWith("SELECT name,email")) {
            resetLocked.resolve(); if (options.pauseReset) await releaseReset.promise;
            return { rows: [{ name: "Pessoa", email: "person@example.test", active: true }], rowCount: 1 };
          }
          bootstrapLocked.resolve(); if (options.pauseBootstrap) await releaseBootstrap.promise;
          return { rows: [{ id: userId, email: "person@example.test", active: true, verified: true }], rowCount: 1 };
        }
        if (text.includes("FROM user_roles")) return { rows: [{ id: randomUUID() }], rowCount: 1 };
        if (text.includes("FROM admin_2fa_challenges")) {
          const matching = options.challenge !== 'missing' && challengeActive && !persisted.consumed
            && values[0] === persisted.jti && values[1] === persisted.userId
            && values[2] === persisted.iat && values[3] === persisted.exp;
          return { rows: matching ? [{ jti: claims.jti }] : [], rowCount: matching ? 1 : 0 };
        }
        if (text.includes("FROM user_totp_credentials")) return { rows: credentialPresent ? [{ id: randomUUID(),
          secret_encrypted: encryptTotpSecret(secret, keys.encryption, userId, authorization), is_verified: activated }] : [], rowCount: credentialPresent ? 1 : 0 };
        if (text.includes("FROM totp_activation_tokens")) return { rows: [{ id: authorization, expires_at: new Date(now + 1800000) }], rowCount: 1 };
        if (text.includes("SELECT clock_timestamp()")) return { rows: [{ now: new Date(databaseNow) }], rowCount: 1 };
        if (text.includes("SET used_at=d.at")) return { rows: [{ at: new Date(now).toISOString() }], rowCount: 1 };
        if (text.includes("count(*)")) return { rows: [{ count: 0 }], rowCount: 1 };
        if (text.startsWith("UPDATE admin_2fa_challenges")) challengeActive = false;
        if (text.startsWith("UPDATE user_totp_credentials")) activated = true;
        if (text.startsWith("INSERT INTO user_totp_credentials")) credentialPresent = true;
        if (text === "COMMIT" || text === "ROLLBACK") { if (ownsLock) { ownsLock = false; unlock(); } }
        return { rows: [], rowCount: /^(INSERT|UPDATE)/.test(text) ? 1 : 0 };
      };
      return { query, release() { if (ownsLock) { ownsLock = false; unlock(); } } };
    },
  } as unknown as Pool;
  return { activation: new TotpActivationService(pool), reset: new PasswordResetService(pool), calls,
    input: { tempToken, activationToken: "A".repeat(43), code: totpCode(secret, now) },
    resetLocked, releaseReset, bootstrapLocked, releaseBootstrap, isActivated: () => activated };
}

for (const operation of ["setup", "confirm"] as const) {
  for (const challenge of ["missing", "foreign", "jti", "times", "consumed", "invalidated", "expired"] as const) {
    test(`R1 bootstrap ${operation} rejeita desafio ${challenge} antes de escrever`, async () => {
      const f = fixture({ challenge });
      await assert.rejects(f.activation[operation](f.input), invalid);
      assert.ok(!f.calls.some(call => /^(INSERT|UPDATE)/.test(call.text)));
    });
  }
  test(`R1 reset mantém lock da conta e ${operation} antigo aguarda para depois ser rejeitado`, async () => {
    const f = fixture({ pauseReset: true });
    const resetting = f.reset.reset("A".repeat(43), "Senha-segura-individual-2026!");
    await f.resetLocked.promise;
    const activation = f.activation[operation](f.input);
    const rejected = assert.rejects(activation, invalid);
    f.releaseReset.resolve(); await resetting; await rejected;
    assert.equal(f.isActivated(), false);
    const invalidation = f.calls.findIndex(call => call.text.startsWith("UPDATE admin_2fa_challenges"));
    const check = f.calls.findIndex(call => call.text.includes("FROM admin_2fa_challenges"));
    assert.ok(invalidation < check);
  });
  test(`R1 ${operation} legitimamente anterior ao reset pode terminar; reset invalida usos posteriores`, async () => {
    const f = fixture({ pauseBootstrap: true });
    const activation = f.activation[operation](f.input); await f.bootstrapLocked.promise;
    const resetting = f.reset.reset("A".repeat(43), "Senha-segura-individual-2026!");
    f.releaseBootstrap.resolve(); await activation; await resetting;
    if (operation === "setup") await assert.rejects(f.activation.setup(f.input), invalid);
    else assert.equal(f.isActivated(), true); // reset não apaga credenciais legítimas.
  });
}
