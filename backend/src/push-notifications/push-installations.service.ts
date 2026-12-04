import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DRIZZLE_DATABASE } from "../database/database.module";
import type * as schema from "../database/schema";
import { assertMutationSession, revalidateMutationSession, type MutationSession } from "../auth/mutation-session";
import { ProblemException } from "../common/errors/problem.exception";
import type { InstallationInput } from "./push-installations.dto";
import { PushCallEligibility } from "./push-call-eligibility";
import type { StaffCallOccurrence } from "../staff-notifications/staff-call-publisher";

export const hashPushToken = (value: string) => createHash("sha256").update(value).digest("hex");

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
function conflict(): never {
  throw new ProblemException({ status: 409, code: "PUSH_BINDING_CONFLICT", typeSlug: "push-binding-conflict",
    title: "Vínculo indisponível", detail: "Confira o registro da instalação no aparelho." });
}
interface Binding extends Record<string, unknown> {
  userId: string; sessionId: string; secretHash: string; tokenHash: string; bindingId: string;
  revision: string; platform: string; projectId: string; status: string;
}

function redactStorageFailure(error: unknown): never {
  if (error instanceof ProblemException) throw error;
  // Erros Drizzle podem conter parâmetros SQL, inclusive o token. Não propagá-los ao logger HTTP.
  throw new ProblemException({ status: 503, code: "PUSH_STORAGE_UNAVAILABLE", typeSlug: "push-storage-unavailable",
    title: "Registro temporariamente indisponível", detail: "Tente registrar a instalação novamente mais tarde." });
}

@Injectable()
export class PushInstallationsService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly database: NodePgDatabase<typeof schema>) {}

  async register(context: MutationSession, id: string, input: InstallationInput) {
    assertMutationSession(context, context.userId);
    return this.database.transaction(async tx => {
      // Serializa apenas o cadastro push, inclusive ausência de linha e troca de token.
      // Locks operacionais Staff nunca dependem deste lock.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(71102, 1)`);
      await revalidateMutationSession(tx, context);
      const secretHash = hash(input.installationSecret), tokenHash = hash(input.token);
      const row = (await tx.execute<Binding>(sql`SELECT user_id AS "userId",session_id AS "sessionId",
        secret_hash AS "secretHash",token_hash AS "tokenHash",binding_id AS "bindingId",revision::text,
        platform,project_id AS "projectId",status FROM push_installations WHERE id=${id}::uuid FOR UPDATE`)).rows[0];
      if (row) {
        if (!timingSafeEqual(Buffer.from(row.secretHash, "hex"), Buffer.from(secretHash, "hex"))) conflict();
        if (BigInt(input.revision) < BigInt(row.revision)) conflict();
        if (BigInt(input.revision) === BigInt(row.revision)) {
          if (row.userId !== context.userId || row.sessionId !== context.sessionId || row.tokenHash !== tokenHash
            || row.platform !== input.platform || row.projectId !== input.projectId || row.status !== "active") conflict();
          await revalidateMutationSession(tx, context);
          return { installationId: id, bindingId: row.bindingId, status: "active" as const };
        }
      }
      // Saber um token nunca transfere o vínculo de outra instalação.
      const tokenOwner = await tx.execute(sql`SELECT id FROM push_installations
        WHERE token_hash=${tokenHash} AND id<>${id}::uuid AND status='active'`);
      if (tokenOwner.rows.length) conflict();
      await tx.execute(sql`UPDATE push_installations SET status='revoked',updated_at=clock_timestamp()
        WHERE user_id=${context.userId}::uuid AND status='active' AND id<>${id}::uuid`);
      const bindingId = randomUUID();
      await tx.execute(sql`INSERT INTO push_installations(id,user_id,session_id,secret_hash,token,token_hash,
        platform,project_id,revision,binding_id,status,created_at,updated_at)
        VALUES(${id}::uuid,${context.userId}::uuid,${context.sessionId}::uuid,${secretHash},${input.token},${tokenHash},
          ${input.platform},${input.projectId}::uuid,${input.revision},${bindingId}::uuid,'active',clock_timestamp(),clock_timestamp())
        ON CONFLICT(id) DO UPDATE SET user_id=EXCLUDED.user_id,session_id=EXCLUDED.session_id,
          token=EXCLUDED.token,token_hash=EXCLUDED.token_hash,platform=EXCLUDED.platform,project_id=EXCLUDED.project_id,
          revision=EXCLUDED.revision,binding_id=EXCLUDED.binding_id,status='active',updated_at=clock_timestamp()`);
      await revalidateMutationSession(tx, context);
      return { installationId: id, bindingId, status: "active" as const };
    }, { isolationLevel: "read committed" }).catch(redactStorageFailure);
  }

  async unlink(context: MutationSession, id: string, bindingId: string): Promise<void> {
    assertMutationSession(context, context.userId);
    await this.database.transaction(async tx => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(71102, 1)`);
      await revalidateMutationSession(tx, context);
      await tx.execute(sql`UPDATE push_installations SET status='revoked',updated_at=clock_timestamp()
        WHERE id=${id}::uuid AND user_id=${context.userId}::uuid AND session_id=${context.sessionId}::uuid
          AND binding_id=${bindingId}::uuid AND status='active'`);
      await revalidateMutationSession(tx, context);
    }, { isolationLevel: "read committed" }).catch(redactStorageFailure);
  }

  findDeliveryTarget(occurrence: StaffCallOccurrence) {
    const projectId = process.env.EXPO_PUSH_PROJECT_ID ?? "";
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(projectId)) return Promise.resolve(null);
    return new PushCallEligibility(this.database, projectId).current(occurrence);
  }

  async revokeInvalidToken(installationId: string, tokenHash: string, bindingId: string): Promise<boolean> {
    const result = await this.database.execute(sql`UPDATE push_installations SET status='revoked',updated_at=clock_timestamp()
      WHERE id=${installationId}::uuid AND binding_id=${bindingId}::uuid AND token_hash=${tokenHash}
        AND status='active' RETURNING id`);
    return result.rows.length === 1;
  }
}
