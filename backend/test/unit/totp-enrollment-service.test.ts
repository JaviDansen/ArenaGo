import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pool } from "pg";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type * as schema from "../../src/database/schema";
import type { ResendEmailVerificationMailer } from "../../src/auth/email-verification-mailer";
import { TotpEnrollmentService } from "../../src/auth/totp-enrollment.service";
import { encryptTotpSecret, totpCode } from "../../src/auth/totp-activation.crypto";
import { signTempTwoFactorToken } from "../../src/auth/token.util";
import { verifyTotpChallengeSignature } from "../../src/auth/totp-challenge";
import { ProblemException } from "../../src/common/errors/problem.exception";

const userId = "abcdef00-0000-4000-8000-000000000001";
const grantId = "abcdef00-0000-4000-8000-000000000002";
const authorizationId = "abcdef00-0000-4000-8000-000000000003";
const credentialId = "abcdef00-0000-4000-8000-000000000004";
const key = Buffer.alloc(32, 71);
const secret = "A".repeat(32);
const activationToken = "a".repeat(43);

test("ADMIN-12.B falha após consumir desafio aciona rollback e não devolve recuperação", async t => {
  const previous = { encryption: process.env.TOTP_ENCRYPTION_KEY, recovery: process.env.TOTP_RECOVERY_HMAC_KEY };
  process.env.TOTP_ENCRYPTION_KEY = key.toString("base64");
  process.env.TOTP_RECOVERY_HMAC_KEY = Buffer.alloc(32, 82).toString("base64");
  t.after(() => {
    if (previous.encryption === undefined) delete process.env.TOTP_ENCRYPTION_KEY;
    else process.env.TOTP_ENCRYPTION_KEY = previous.encryption;
    if (previous.recovery === undefined) delete process.env.TOTP_RECOVERY_HMAC_KEY;
    else process.env.TOTP_RECOVERY_HMAC_KEY = previous.recovery;
  });
  const now = new Date(), calls: string[] = [];
  const tempToken = signTempTwoFactorToken(userId, { nowMs: now.getTime() });
  const claims = verifyTotpChallengeSignature(tempToken);
  assert.ok(claims);
  const client = {
    query: async (statement: string) => {
      calls.push(statement);
      let rows: object[] = [];
      if (statement.startsWith("SELECT email")) rows = [{ email: "holder@example.test" }];
      else if (statement.startsWith("SELECT id FROM user_roles")) rows = [{ id: grantId }];
      else if (statement.startsWith("SELECT c.jti")) rows = [{ jti: claims.jti }];
      else if (statement.startsWith("SELECT id,secret_encrypted")) rows = [{
        id: credentialId, is_verified: false, secret_encrypted: encryptTotpSecret(secret, key, userId, authorizationId),
      }];
      else if (statement.startsWith("SELECT id,challenge_jti")) rows = [{
        id: authorizationId, challenge_jti: claims.jti, expires_at: new Date(now.getTime() + 60_000),
      }];
      else if (statement.startsWith("SELECT clock_timestamp")) rows = [{ now }];
      else if (statement.startsWith("SELECT count")) rows = [{ total: 0 }];
      else if (statement.startsWith("INSERT INTO user_backup_codes")) throw new Error("synthetic insert failure");
      return { rows, rowCount: rows.length };
    },
    release: (discard: boolean) => { calls.push("release:" + discard); },
  };
  const service = new TotpEnrollmentService({} as NodePgDatabase<typeof schema>,
    { connect: async () => client } as unknown as Pool, {} as ResendEmailVerificationMailer);
  await assert.rejects(service.enroll({ tempToken, activationToken, code: totpCode(secret, now.getTime()) }),
    (failure: unknown) => failure instanceof ProblemException && failure.getStatus() === 500);
  assert.ok(calls.some(statement => statement.startsWith("UPDATE admin_2fa_challenges SET consumed_at")));
  assert.ok(calls.some(statement => statement.startsWith("INSERT INTO user_backup_codes")));
  assert.deepEqual(calls.slice(-2), ["ROLLBACK", "release:false"]);
  assert.ok(!calls.includes("COMMIT"));
});
