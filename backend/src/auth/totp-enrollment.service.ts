import { randomBytes, randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolClient } from "pg";
import { ProblemException } from "../common/errors/problem.exception";
import { environment } from "../config/environment";
import { DRIZZLE_DATABASE, POSTGRES_POOL } from "../database/database.module";
import type * as schema from "../database/schema";
import { assertAdminSessionWithTx } from "../events/admin-operation-auth";
import { authorizeActor, roleMutationMutex, type AdminRoleActor } from "./admin-role-management.service";
import { executeAdminRoleManagement, failAdminRoleManagement } from "./admin-role-management.problem";
import { matchingTotpCounter } from "./admin-two-factor.crypto";
import { EMAIL_DELIVERY, type ResendEmailVerificationMailer } from "./email-verification-mailer";
import { verifyTotpChallenge, verifyTotpChallengeSignature } from "./totp-challenge";
import {
  decryptTotpSecret, encryptTotpSecret, generateRecoveryCodes, generateTotpSecret,
  hashActivationToken, readTotpKeys, totpUri,
} from "./totp-activation.crypto";
import type { TotpActivationInput } from "./totp-activation.service";

export const bootstrapRoleEvidence = `r.granted_by IS NULL AND EXISTS (
  SELECT 1 FROM audit_logs a WHERE a.target_user_id=r.user_id AND a.actor_user_id IS NULL
    AND a.origin='cli' AND a.category='identity' AND a.action='first_admin_bootstrapped'
    AND a.event_id IS NULL AND a.occurred_at=r.granted_at
)`;

function problem(status: number, code: string, retryAfter?: number): ProblemException {
  return new ProblemException({ status, code, typeSlug: "totp-enrollment", title: "Configuração do TOTP",
    detail: "Não foi possível concluir a solicitação de configuração do TOTP.",
    ...(retryAfter ? { headers: { "Retry-After": String(retryAfter) } } : {}),
  });
}

const forbidden = () => problem(403, "TOTP_ENROLLMENT_INVALID");
const active = () => problem(409, "TOTP_ALREADY_ACTIVATED");

@Injectable()
export class TotpEnrollmentService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly database: NodePgDatabase<typeof schema>,
    @Inject(POSTGRES_POOL) private readonly pool: Pool,
    @Inject(EMAIL_DELIVERY) private readonly mailer: ResendEmailVerificationMailer,
  ) {}

  async invite(actor: AdminRoleActor, grantId: string, reissue: boolean) {
    const invitation = await executeAdminRoleManagement(() => this.database.transaction(async tx => {
      await roleMutationMutex(tx);
      await authorizeActor(tx, actor);
      const actorFactor = await tx.execute(sql`SELECT 1 FROM user_totp_credentials
        WHERE user_id=${actor.userId}::uuid AND is_verified`);
      if (!actorFactor.rows.length) throw forbidden();
      const owner = (await tx.execute<{ user_id: string }>(sql`SELECT user_id FROM user_roles
        WHERE id=${grantId}::uuid AND role='admin' AND event_id IS NULL AND revoked_at IS NULL`)).rows[0];
      if (!owner) failAdminRoleManagement("role_not_found");
      const target = (await tx.execute<{ email: string }>(sql`SELECT email FROM users WHERE id=${owner.user_id}::uuid
        AND is_active AND email_verified_at IS NOT NULL FOR UPDATE`)).rows[0];
      if (!target) failAdminRoleManagement("target_ineligible");
      const grant = await tx.execute(sql`SELECT id FROM user_roles r WHERE r.id=${grantId}::uuid AND r.user_id=${owner.user_id}::uuid
        AND r.role='admin' AND r.event_id IS NULL AND r.revoked_at IS NULL
        AND NOT (${sql.raw(bootstrapRoleEvidence)}) FOR UPDATE OF r`);
      if (!grant.rows.length) throw problem(409, "TOTP_ENROLLMENT_NOT_ELIGIBLE");
      const enrolled = await tx.execute<{ present: boolean }>(sql`SELECT EXISTS (
        SELECT 1 FROM user_totp_credentials WHERE user_id=${owner.user_id}::uuid AND is_verified
        UNION ALL SELECT 1 FROM user_backup_codes WHERE user_id=${owner.user_id}::uuid
        UNION ALL SELECT 1 FROM audit_logs WHERE target_user_id=${owner.user_id}::uuid
          AND category='identity' AND action IN ('totp_initial_activated','admin_totp_enrollment_confirmed')
      ) AS present`);
      if (enrolled.rows[0]?.present !== false) throw active();
      const pending = await tx.execute(sql`SELECT 1 FROM totp_activation_tokens
        WHERE admin_grant_id=${grantId}::uuid AND purpose='admin_enrollment'
          AND used_at IS NULL AND revoked_at IS NULL AND expires_at > clock_timestamp()`);
      if (pending.rows.length && !reissue) throw problem(409, "TOTP_INVITATION_PENDING");
      const throttle = (await tx.execute<{ cooldown: boolean; total: number }>(sql`SELECT
        coalesce(bool_or(occurred_at > clock_timestamp()-interval '1 minute'), false) AS cooldown, count(*)::int AS total
        FROM audit_logs WHERE target_user_id=${owner.user_id}::uuid AND category='identity'
          AND action='admin_totp_invitation_issued' AND occurred_at > clock_timestamp()-interval '1 hour'`)).rows[0];
      if (throttle.total >= 5 || throttle.cooldown) {
        throw problem(429, "TOTP_INVITATION_RATE_LIMITED", throttle.total >= 5 ? 3600 : 60);
      }
      if (!this.mailer.isAvailable()) throw problem(503, "TOTP_INVITATION_DELIVERY_UNAVAILABLE");
      this.keys();
      await assertAdminSessionWithTx(tx, actor, result => failAdminRoleManagement(result.kind));
      await tx.execute(sql`DELETE FROM user_totp_credentials WHERE user_id=${owner.user_id}::uuid AND NOT is_verified`);
      await tx.execute(sql`UPDATE totp_activation_tokens SET revoked_at=clock_timestamp()
        WHERE user_id=${owner.user_id}::uuid AND purpose='admin_enrollment' AND used_at IS NULL AND revoked_at IS NULL`);
      const raw = randomBytes(32).toString("base64url"), authorizationId = randomUUID();
      const { rows: [issued] } = await tx.execute<{ expires_at: Date }>(sql`
        INSERT INTO totp_activation_tokens (id,user_id,token_hash,issued_by,purpose,admin_grant_id,expires_at,created_at)
        SELECT ${authorizationId}::uuid,${owner.user_id}::uuid,${hashActivationToken(raw)},${actor.userId}::uuid,
          'admin_enrollment',${grantId}::uuid,at+interval '30 minutes',at FROM (SELECT clock_timestamp() AS at) instant
        RETURNING expires_at`);
      await tx.execute(sql`INSERT INTO audit_logs(id,actor_user_id,target_user_id,origin,category,action,metadata,occurred_at)
        VALUES(${randomUUID()}::uuid,${actor.userId}::uuid,${owner.user_id}::uuid,'user','identity',
          'admin_totp_invitation_issued',jsonb_build_object('grantId',${grantId}::uuid,'authorizationId',${authorizationId}::uuid),clock_timestamp())`);
      await assertAdminSessionWithTx(tx, actor, result => failAdminRoleManagement(result.kind));
      return { email: target.email, raw, expiresAt: new Date(issued.expires_at).toISOString() };
    }, { isolationLevel: "read committed" }));
    try { await this.mailer.sendTotpInvitation(invitation.email, invitation.raw); }
    catch { throw problem(503, "TOTP_INVITATION_DELIVERY_UNCONFIRMED"); }
    return { accepted: true, expiresAt: invitation.expiresAt };
  }

  async enroll(input: TotpActivationInput & { code?: string }) {
    const claims = verifyTotpChallengeSignature(input.tempToken);
    if (!claims) throw forbidden();
    const keys = this.keys();
    const result = await this.transaction(async client => {
      const { rows: [user] } = await client.query<{ email: string }>(`SELECT email FROM users
        WHERE id=$1 AND is_active AND email_verified_at IS NOT NULL FOR UPDATE`, [claims.sub]);
      if (!user) throw forbidden();
      const { rows: [grant] } = await client.query<{ id: string }>(`SELECT id FROM user_roles r WHERE r.user_id=$1
        AND r.role='admin' AND r.event_id IS NULL AND r.revoked_at IS NULL
        AND NOT (${bootstrapRoleEvidence}) FOR UPDATE OF r`, [claims.sub]);
      if (!grant) throw forbidden();
      const challenge = await client.query(`SELECT c.jti FROM admin_2fa_challenges c JOIN user_roles r ON r.id=$5
        WHERE c.jti=$1 AND c.user_id=$2 AND c.issued_at=to_timestamp($3) AND c.expires_at=to_timestamp($4)
          AND c.created_at >= r.granted_at AND c.consumed_at IS NULL AND c.invalidated_at IS NULL FOR UPDATE OF c`,
      [claims.jti, claims.sub, claims.iat, claims.exp, grant.id]);
      if (challenge.rowCount !== 1) throw forbidden();
      const { rows: [credential] } = await client.query<{ id: string; secret_encrypted: string; is_verified: boolean }>(
        "SELECT id,secret_encrypted,is_verified FROM user_totp_credentials WHERE user_id=$1 FOR UPDATE", [claims.sub]);
      if (credential?.is_verified) throw active();
      const history = await client.query(`SELECT 1 FROM user_backup_codes WHERE user_id=$1
        UNION ALL SELECT 1 FROM audit_logs WHERE target_user_id=$1 AND category='identity'
          AND action IN ('totp_initial_activated','admin_totp_enrollment_confirmed') LIMIT 1`, [claims.sub]);
      if (history.rowCount) throw active();
      const { rows: [authorization] } = await client.query<{ id: string; challenge_jti: string | null; expires_at: Date }>(
        `SELECT id,challenge_jti,expires_at FROM totp_activation_tokens
         WHERE user_id=$1 AND token_hash=$2 AND admin_grant_id=$3 AND purpose='admin_enrollment'
           AND used_at IS NULL AND revoked_at IS NULL FOR UPDATE`,
        [claims.sub, hashActivationToken(input.activationToken), grant.id]);
      if (!authorization || (authorization.challenge_jti !== null && authorization.challenge_jti !== claims.jti)) throw forbidden();
      const time = async () => {
        const { rows: [{ now }] } = await client.query<{ now: Date }>("SELECT clock_timestamp() AS now");
        if (!verifyTotpChallenge(input.tempToken, now.getTime()) || now >= authorization.expires_at) throw forbidden();
        return now;
      };
      const now = await time();
      const confirming = input.code !== undefined;
      const action = confirming ? "admin_totp_enrollment_code_rejected" : "admin_totp_enrollment_setup";
      const attempts = await client.query<{ total: number }>(`SELECT count(*)::int AS total FROM audit_logs
        WHERE target_user_id=$1 AND category='identity' AND action=$2 AND occurred_at>clock_timestamp()-interval '15 minutes'`,
      [claims.sub, action]);
      if (attempts.rows[0].total >= 5) throw problem(429, "TOTP_ENROLLMENT_RATE_LIMITED", 900);
      if (confirming && (!credential || authorization.challenge_jti !== claims.jti)) {
        throw problem(409, "TOTP_SETUP_REQUIRED");
      }
      const secret = credential
        ? decryptTotpSecret(credential.secret_encrypted, keys.encryption, claims.sub, authorization.id)
        : generateTotpSecret();
      const audit = async (auditAction: string) => client.query(`INSERT INTO audit_logs
        (id,actor_user_id,target_user_id,origin,category,action,metadata,occurred_at)
        VALUES($1,$2,$2,'user','identity',$3,jsonb_build_object('grantId',$4::uuid,'authorizationId',$5::uuid),clock_timestamp())`,
      [randomUUID(), claims.sub, auditAction, grant.id, authorization.id]);
      if (input.code === undefined) {
        if (!credential) await client.query(`INSERT INTO user_totp_credentials
          (id,user_id,secret_encrypted,is_verified,created_at,updated_at) VALUES ($1,$2,$3,false,clock_timestamp(),clock_timestamp())`,
        [randomUUID(), claims.sub, encryptTotpSecret(secret, keys.encryption, claims.sub, authorization.id)]);
        if (!authorization.challenge_jti) await client.query("UPDATE totp_activation_tokens SET challenge_jti=$2 WHERE id=$1",
          [authorization.id, claims.jti]);
        await audit(action);
        await time();
        return { secret, otpauthUri: totpUri(secret, user.email) };
      }
      if (!credential) throw forbidden();
      const counter = matchingTotpCounter(secret, input.code, now.getTime(), null);
      if (counter === null) {
        await audit(action);
        return { rejection: problem(400, "TOTP_CODE_INVALID") };
      }
      const codes = generateRecoveryCodes(claims.sub, keys.recovery);
      await client.query(`UPDATE user_totp_credentials SET is_verified=true,verified_at=$2,updated_at=$2,last_totp_counter=$3 WHERE id=$1`,
        [credential.id, now, counter]);
      await client.query("UPDATE totp_activation_tokens SET used_at=$2 WHERE id=$1", [authorization.id, now]);
      await client.query("UPDATE admin_2fa_challenges SET consumed_at=$2 WHERE jti=$1", [claims.jti, now]);
      await client.query(`INSERT INTO user_backup_codes(id,user_id,code_hash,created_at)
        SELECT id,$1,code_hash,$4 FROM unnest($2::uuid[],$3::text[]) AS codes(id,code_hash)`,
      [claims.sub, codes.map(() => randomUUID()), codes.map(code => code.hash), now]);
      await audit("admin_totp_enrollment_confirmed");
      await time();
      return { activated: true as const, recoveryCodes: codes.map(code => code.raw) };
    });
    if (result.rejection) throw result.rejection;
    return result;
  }

  private keys() {
    try { return readTotpKeys({ ...process.env, JWT_SECRET: environment.JWT_SECRET, JWT_TEMP_SECRET: environment.JWT_TEMP_SECRET }); }
    catch { throw problem(503, "TOTP_CONFIGURATION_UNAVAILABLE"); }
  }

  private async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    let client: PoolClient | undefined, discard = false;
    try {
      client = await this.pool.connect();
      await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => { discard = true; });
      if (error instanceof ProblemException) throw error;
      throw problem(500, "INTERNAL_SERVER_ERROR");
    } finally {
      client?.release(discard);
    }
  }
}
