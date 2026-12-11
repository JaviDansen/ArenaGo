import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import * as argon2 from "argon2";
import { Pool, type PoolClient } from "pg";
import { POSTGRES_POOL } from "../database/database.module";
import { ProblemException } from "../common/errors/problem.exception";
import { normalizeEmail } from "./auth.dto";
import { sanitizeIpAddress } from "./client-metadata.util";
import { evaluatePasswordSecurity } from "./password-policy";
import { REGISTRATION_PER_IP_POLICY } from "./registration-rate-limiter.service";
import { SlidingWindowLimiter } from "./sliding-window-limiter";

export const PASSWORD_RESET_MESSAGE = "Se a conta puder receber uma recuperação, enviaremos as instruções por e-mail.";
export const resetTokenHash = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");
export const isResetToken = (value: unknown): value is string => typeof value === "string"
  && /^[A-Za-z0-9_-]{43}$/.test(value) && Buffer.from(value, "base64url").toString("base64url") === value;

/** Limite por IP aprovado na PARTICIPANTE-03: reutiliza 10/15min do cadastro.
 * Estado local ao processo, como os limitadores existentes. Conta é limitada no PostgreSQL. */
@Injectable()
export class PasswordResetIpLimiter {
  private readonly requestWindow = new SlidingWindowLimiter(REGISTRATION_PER_IP_POLICY);
  private readonly confirmWindow = new SlidingWindowLimiter(REGISTRATION_PER_IP_POLICY);
  allow(ip: string | null, confirm = false, now = Date.now()): boolean {
    const limiter = confirm ? this.confirmWindow : this.requestWindow;
    const key = ip ?? "unknown-ip";
    if (limiter.retryAfterSeconds(key, now)) return false;
    limiter.hit(key, now);
    return true;
  }
}

@Injectable()
export class PasswordResetService {
  constructor(@Inject(POSTGRES_POOL) private readonly pool: Pool) {}

  private async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally { client.release(); }
  }

  async issue(email: string, rawIp: string | null) {
    return this.transaction(async client => {
      const user = (await client.query<{ id: string; email: string }>(
        `SELECT id,email FROM users WHERE lower(btrim(email))=$1 AND is_active FOR UPDATE`,
        [normalizeEmail(email)],
      )).rows[0];
      if (!user) return null;
      // users é o mutex comum com login, refresh, confirmação e nova emissão.
      const decision = (await client.query<{ at: string; cooldown: boolean; limited: boolean }>(
        `WITH d AS MATERIALIZED (SELECT clock_timestamp() AS at)
         SELECT d.at::text AS at,
           EXISTS(SELECT 1 FROM password_reset_tokens t WHERE t.user_id=$1::uuid
             AND t.created_at>d.at-interval '2 minutes') AS cooldown,
           (SELECT count(*) FROM password_reset_tokens t WHERE t.user_id=$1::uuid
             AND t.created_at>d.at-interval '1 hour')>=5 AS limited FROM d`, [user.id],
      )).rows[0];
      if (!decision) throw new Error("PASSWORD_RESET_DECISION_UNAVAILABLE");
      if (decision.cooldown || decision.limited) return null;
      await client.query(`UPDATE password_reset_tokens SET expires_at=$2::timestamptz
        WHERE user_id=$1::uuid AND used_at IS NULL AND expires_at>$2::timestamptz`, [user.id, decision.at]);
      const token = randomBytes(32).toString("base64url");
      const inserted = await client.query(`INSERT INTO password_reset_tokens
        (id,user_id,token_hash,expires_at,created_at,ip_address)
        VALUES($1::uuid,$2::uuid,$3,$4::timestamptz+interval '30 minutes',$4::timestamptz,$5::inet)`,
      [randomUUID(), user.id, resetTokenHash(token), decision.at, sanitizeIpAddress(rawIp)]);
      if (inserted.rowCount !== 1) throw new Error("PASSWORD_RESET_ISSUE_NOT_PERSISTED");
      return { email: user.email, token };
    });
  }

  async reset(token: string, password: string): Promise<void> {
    const invalid = () => new ProblemException({ typeSlug: "password-reset-invalid", status: 400,
      code: "PASSWORD_RESET_INVALID", title: "Recuperação inválida",
      detail: "O código é inválido, expirou ou já foi utilizado. Solicite uma nova recuperação." });
    if (!isResetToken(token)) throw invalid();
    const hash = resetTokenHash(token);
    const target = (await this.pool.query<{ userId: string }>(
      'SELECT user_id AS "userId" FROM password_reset_tokens WHERE token_hash=$1 AND used_at IS NULL AND expires_at>clock_timestamp()', [hash],
    )).rows[0];
    if (!target) throw invalid();
    // Mesmo Argon2id utilizado pelo cadastro. Trabalho custoso fora dos locks.
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
    await this.transaction(async client => {
      const user = (await client.query<{ name: string; email: string; active: boolean }>(
        'SELECT name,email,is_active AS active FROM users WHERE id=$1::uuid FOR UPDATE', [target.userId],
      )).rows[0];
      if (!user?.active) throw invalid();
      const strength = evaluatePasswordSecurity(password, user);
      if (password.length < 8 || password.length > 128 || strength.compromised) {
        throw new ProblemException({ typeSlug: "weak-or-compromised-password", status: 422,
          code: "PASSWORD_COMPROMISED_OR_COMMON", title: "Senha não permitida",
          detail: strength.reason ?? "Escolha uma senha segura entre 8 e 128 caracteres.",
          invalidParams: [{ name: "password", reason: strength.reason ?? "Senha fora dos limites permitidos." }] });
      }
      const consumed = await client.query<{ at: string }>(`WITH d AS MATERIALIZED (SELECT clock_timestamp() AS at)
        UPDATE password_reset_tokens t SET used_at=d.at FROM d
        WHERE t.token_hash=$1 AND t.user_id=$2::uuid AND t.used_at IS NULL AND t.expires_at>d.at
        RETURNING t.used_at::text AS at`, [hash, target.userId]);
      if (consumed.rowCount !== 1) throw invalid();
      const at = consumed.rows[0].at;
      const updated = await client.query(`UPDATE users SET password_hash=$2,updated_at=$3::timestamptz
        WHERE id=$1::uuid AND is_active`, [target.userId, passwordHash, at]);
      if (updated.rowCount !== 1) throw new Error("PASSWORD_RESET_ACCOUNT_NOT_UPDATED");
      // Desafios emitidos com a senha anterior não podem criar sessões após a redefinição.
      await client.query(`UPDATE admin_2fa_challenges SET invalidated_at=$2::timestamptz
        WHERE user_id=$1::uuid AND consumed_at IS NULL AND invalidated_at IS NULL`, [target.userId, at]);
      await client.query(`UPDATE sessions SET revoked_at=$2::timestamptz,revocation_reason='password_reset'
        WHERE user_id=$1::uuid AND revoked_at IS NULL`, [target.userId, at]);
      await client.query(`UPDATE refresh_tokens SET is_revoked=true
        WHERE session_id IN (SELECT id FROM sessions WHERE user_id=$1::uuid) AND NOT is_revoked`, [target.userId]);
      await client.query(`UPDATE password_reset_tokens SET expires_at=$2::timestamptz
        WHERE user_id=$1::uuid AND used_at IS NULL AND expires_at>$2::timestamptz`, [target.userId, at]);
    });
  }
}
