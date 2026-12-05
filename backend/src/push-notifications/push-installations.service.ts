import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { mutationTransaction, type MutationSession } from "../auth/mutation-session";
import { DRIZZLE_DATABASE } from "../database/database.module";
import type * as schema from "../database/schema";
import type { StaffCallOccurrence } from "../staff-notifications/staff-call-publisher";
import type { PushDeliveryTarget } from "./push-types";

export interface PushInstallationInput {
  provider: "expo";
  platform: "ios" | "android";
  token: string;
}

export type RegisterPushInstallationResult =
  | { kind: "registered"; installationId: string; updatedAt: Date }
  /** Identificador de outra conta: indistinguível de inexistente; nada é transferido. */
  | { kind: "not_found" }
  /** Corrida com outro registro concorrente que venceu a restrição única: pode ser repetido. */
  | { kind: "conflict" };

export const hashPushToken = (token: string): string => createHash("sha256").update(token, "utf8").digest("hex");

function uniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; current && depth < 4; depth += 1) {
    if ((current as { code?: unknown }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Instalações de push da conta autenticada (PARTICIPANTE-02, Bloco C).
 *
 * Garantias:
 * - Titularidade e sessão vêm somente do principal autenticado (`MutationSession`), nunca do corpo.
 * - Locks consultivos transacionais em ordem fixa (conta, token) serializam registros concorrentes da mesma
 *   conta ou do mesmo token; os índices únicos parciais são a garantia final (uma instalação ativa por
 *   conta; um token ativo em uma instalação).
 * - `revalidateMutationSession` roda antes do COMMIT, com a sessão em FOR SHARE: registro tardio de sessão
 *   revogada/expirada é desfeito; logout concorrente fica serializado com o registro.
 * - Instalação de outra conta → `not_found`, sem transferência. Um token reapresentado por outra conta
 *   revoga a instalação anterior (`token_reassigned`); a instalação antiga nunca muda de dono.
 */
@Injectable()
export class PushInstallationsService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly database: NodePgDatabase<typeof schema>) {}

  async register(installationId: string, input: PushInstallationInput, session: MutationSession): Promise<RegisterPushInstallationResult> {
    const tokenHash = hashPushToken(input.token);
    try {
      return await mutationTransaction(this.database, session, async (tx): Promise<RegisterPushInstallationResult> => {
        for (const lock of [`arenago.push.user:${session.userId}`, `arenago.push.token:${tokenHash}`].sort()) {
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))`);
        }
        const existing = await tx.execute<{ userId: string }>(sql`
          SELECT user_id AS "userId" FROM push_installations WHERE id=${installationId}::uuid FOR UPDATE`);
        if (existing.rows.length && existing.rows[0].userId !== session.userId) return { kind: "not_found" };
        await tx.execute(sql`UPDATE push_installations SET revoked_at=clock_timestamp(), updated_at=clock_timestamp(),
            revocation_reason='replaced_by_installation'
          WHERE user_id=${session.userId}::uuid AND revoked_at IS NULL AND id<>${installationId}::uuid`);
        await tx.execute(sql`UPDATE push_installations SET revoked_at=clock_timestamp(), updated_at=clock_timestamp(),
            revocation_reason='token_reassigned'
          WHERE token_hash=${tokenHash} AND revoked_at IS NULL AND id<>${installationId}::uuid`);
        const saved = await tx.execute<{ updatedAt: Date }>(existing.rows.length
          ? sql`UPDATE push_installations SET session_id=${session.sessionId}::uuid, provider=${input.provider},
                platform=${input.platform}, token=${input.token}, token_hash=${tokenHash}, updated_at=clock_timestamp(),
                revoked_at=NULL, revocation_reason=NULL
              WHERE id=${installationId}::uuid AND user_id=${session.userId}::uuid RETURNING updated_at AS "updatedAt"`
          : sql`INSERT INTO push_installations(id,user_id,session_id,provider,platform,token,token_hash,created_at,updated_at)
              VALUES(${installationId}::uuid,${session.userId}::uuid,${session.sessionId}::uuid,${input.provider},
                ${input.platform},${input.token},${tokenHash},clock_timestamp(),clock_timestamp())
              RETURNING updated_at AS "updatedAt"`);
        if (saved.rows.length !== 1) throw new Error("Instalação de push não pôde ser gravada.");
        return { kind: "registered", installationId, updatedAt: new Date(saved.rows[0].updatedAt) };
      }, { isolationLevel: "read committed" });
    } catch (error) {
      if (uniqueViolation(error)) return { kind: "conflict" };
      throw error;
    }
  }

  /**
   * Desvinculação idempotente e silenciosa. Só a MESMA sessão que registrou desvincula: um DELETE atrasado
   * de uma sessão anterior nunca revoga o registro feito depois por outra sessão.
   */
  async unregister(installationId: string, session: MutationSession): Promise<void> {
    await mutationTransaction(this.database, session, async (tx) => {
      await tx.execute(sql`UPDATE push_installations SET revoked_at=clock_timestamp(), updated_at=clock_timestamp(),
          revocation_reason='unregistered'
        WHERE id=${installationId}::uuid AND user_id=${session.userId}::uuid AND session_id=${session.sessionId}::uuid
          AND revoked_at IS NULL`);
    }, { isolationLevel: "read committed" });
  }

  /**
   * Revalidação imediatamente anterior a cada tentativa de envio (§9): ocorrência ainda pendente, mesma
   * participação e destinatário, conta ativa, instalação ativa e sessão não revogada nem expirada.
   */
  async findDeliveryTarget(occurrence: StaffCallOccurrence): Promise<PushDeliveryTarget | null> {
    const recipient = sql`
      JOIN users u ON u.id=p.user_id AND u.is_active
      JOIN push_installations pi ON pi.user_id=p.user_id AND pi.revoked_at IS NULL
      JOIN sessions se ON se.id=pi.session_id AND se.user_id=pi.user_id AND se.revoked_at IS NULL
        AND se.expires_at > clock_timestamp()`;
    const result = occurrence.type === "station_called"
      ? await this.database.execute<{ installationId: string; token: string; tokenHash: string }>(sql`
          SELECT pi.id AS "installationId", pi.token, pi.token_hash AS "tokenHash"
          FROM service_sessions s
          JOIN queue_entries q ON q.id=s.queue_entry_id
          JOIN participations p ON p.id=q.participation_id
          ${recipient}
          WHERE s.id=${occurrence.serviceSessionId}::uuid AND s.status='pending'
            AND q.status='called' AND q.event_id=${occurrence.eventId}::uuid
            AND p.id=${occurrence.participationId}::uuid AND p.user_id=${occurrence.recipientUserId}::uuid
            AND p.status='active' AND p.current_queue_entry_id=q.id
          LIMIT 2`)
      : await this.database.execute<{ installationId: string; token: string; tokenHash: string }>(sql`
          SELECT pi.id AS "installationId", pi.token, pi.token_hash AS "tokenHash"
          FROM external_entry_calls c
          JOIN participations p ON p.id=c.participation_id AND p.event_id=c.event_id
          ${recipient}
          WHERE c.id=${occurrence.callId}::uuid AND c.status='pending' AND c.event_id=${occurrence.eventId}::uuid
            AND p.id=${occurrence.participationId}::uuid AND p.user_id=${occurrence.recipientUserId}::uuid
            AND p.status='waiting'
          LIMIT 2`);
    // Mais de uma linha violaria a instalação única por conta: não enviar a nenhuma.
    return result.rows.length === 1 ? result.rows[0] : null;
  }

  /**
   * Revoga por token inválido (DeviceNotRegistered) SOMENTE se a instalação ainda usa o mesmo token do
   * ticket: resposta antiga do provedor não desativa token atualizado nem transferido.
   */
  async revokeInvalidToken(installationId: string, tokenHash: string): Promise<boolean> {
    const result = await this.database.execute(sql`UPDATE push_installations SET revoked_at=clock_timestamp(),
        updated_at=clock_timestamp(), revocation_reason='device_not_registered'
      WHERE id=${installationId}::uuid AND token_hash=${tokenHash} AND revoked_at IS NULL RETURNING id`);
    return result.rows.length === 1;
  }
}
