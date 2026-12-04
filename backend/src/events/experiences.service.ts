import { Inject, Injectable } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DRIZZLE_DATABASE } from "../database/database.module";
import * as schema from "../database/schema";
import { EventsService } from "./events.service";
import type { EventExperiencesResult, ExperienceState } from "./experiences.types";

interface ExperienceRow extends Record<string, unknown> {
  id: string;
  name: string;
  iconKey: string | null;
  queueAcceptingEntries: boolean;
  waitingCount: string;
  personalCompletedCount: string;
  stationId: string | null;
  stationLabel: string | null;
  stationAvailable: boolean | null;
  stationCompletedCount: string | null;
}

const COUNT = /^\d+$/;
/** Contagem PostgreSQL serializada como texto; rejeita valor fora do contrato numérico seguro. */
function safeCount(value: unknown, message: string): number {
  if (typeof value !== "string" || !COUNT.test(value) || !Number.isSafeInteger(Number(value))) throw new Error(message);
  return Number(value);
}

/** Visão operacional interna E06 para participantes ativos; não expõe rota HTTP. */
@Injectable()
export class ExperiencesService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly database: NodePgDatabase<typeof schema>,
    @Inject(EventsService) private readonly eventsService: EventsService,
  ) {}

  /**
   * Consulta experiências do evento para um userId fornecido por chamador confiável.
   *
   * @remarks Titularidade, disponibilidade, estações e contagens usam o mesmo snapshot
   * REPEATABLE READ READ ONLY, sem locks de linha. Não substitui autenticação HTTP.
   * A observação pode ficar desatualizada após sua obtenção: E07 deve revalidar acesso,
   * cortes e capacidade dentro da própria mutação transacional. Nenhum FIFO é alterado.
   */
  async getEventExperiences(userId: string, eventId: string): Promise<EventExperiencesResult> {
    return this.database.transaction(async (tx): Promise<EventExperiencesResult> => {
      const [access] = await tx.select({
        observedAtMs: sql<number>`(EXTRACT(EPOCH FROM statement_timestamp()) * 1000)::double precision`,
      }).from(schema.participations).where(and(
        eq(schema.participations.userId, userId),
        eq(schema.participations.eventId, eventId),
        eq(schema.participations.status, "active"),
      )).limit(1);

      // Não consultar nem divulgar detalhes do evento antes de verificar titularidade.
      if (!access) return { kind: "access_denied" };
      const observedAt = new Date(access.observedAtMs);
      if (!Number.isFinite(access.observedAtMs) || !Number.isFinite(observedAt.getTime())) {
        throw new Error("PostgreSQL não retornou um instante válido para observar as experiências.");
      }

      const availability = await this.eventsService.evaluateEventAvailabilityById(eventId, observedAt, tx);
      if (!availability.eventExists) return { kind: "access_denied" };

      // Agrupar antes de juntar estações evita multiplicar a contagem por estação.
      // Consultas em número constante, independentemente do total de experiências.
      // PARTICIPANTE-02: conclusões contam sessões `completed` (não pessoas, entradas ou chamadas),
      // agregadas por estação antes do join; pending/absent/canceled ficam fora.
      const result = await tx.execute<ExperienceRow>(sql`
        WITH waiting_counts AS (
          SELECT experience_id, count(*)::text AS waiting_count
          FROM queue_entries
          WHERE event_id = ${eventId} AND status = 'waiting'
          GROUP BY experience_id
        ), completed_by_station AS (
          SELECT ss.station_id, count(*)::text AS completed_count
          FROM service_sessions ss
          JOIN experiences ex ON ex.id = ss.experience_id
          WHERE ex.event_id = ${eventId} AND ss.status = 'completed'
          GROUP BY ss.station_id
        ), personal_completed AS (
          SELECT ss.experience_id, count(*)::text AS completed_count
          FROM service_sessions ss
          JOIN queue_entries qe ON qe.id = ss.queue_entry_id AND qe.experience_id = ss.experience_id
          JOIN participations p ON p.id = qe.participation_id AND p.event_id = qe.event_id
          WHERE p.user_id = ${userId} AND p.event_id = ${eventId}
            AND qe.event_id = ${eventId} AND ss.status = 'completed'
          GROUP BY ss.experience_id
        )
        SELECT e.id, e.name, t.icon_key AS "iconKey", e.queue_accepting_entries AS "queueAcceptingEntries",
          COALESCE(q.waiting_count, '0') AS "waitingCount",
          COALESCE(pc.completed_count, '0') AS "personalCompletedCount",
          s.id AS "stationId", s.label AS "stationLabel",
          (s.availability = 'available') AS "stationAvailable",
          CASE WHEN s.id IS NULL THEN NULL ELSE COALESCE(c.completed_count, '0') END AS "stationCompletedCount"
        FROM experiences e
        LEFT JOIN experience_templates t ON t.id = e.experience_template_id
        LEFT JOIN waiting_counts q ON q.experience_id = e.id
        LEFT JOIN personal_completed pc ON pc.experience_id = e.id
        LEFT JOIN stations s ON s.experience_id = e.id
        LEFT JOIN completed_by_station c ON c.station_id = s.id
        WHERE e.event_id = ${eventId}
        ORDER BY e.id ASC, s.id ASC
      `);

      const experiences = new Map<string, ExperienceState>();
      for (const row of result.rows) {
        let experience = experiences.get(row.id);
        if (!experience) {
          experience = {
            id: row.id,
            name: row.name,
            iconKey: row.iconKey ?? null,
            acceptingNewQueueEntries: false,
            waitingCount: safeCount(row.waitingCount, "A contagem da fila interna excede o contrato numérico seguro ou é inválida."),
            completedCount: 0,
            personalCompletedCount: safeCount(row.personalCompletedCount, "A contagem individual de atendimentos é inválida."),
            stations: [],
          };
          experiences.set(row.id, experience);
        }
        if (row.stationId !== null) {
          const completedCount = safeCount(row.stationCompletedCount,
            "A contagem de atendimentos concluídos excede o contrato numérico seguro ou é inválida.");
          // Total da experiência = soma das estações: station_id é NOT NULL e a FK composta
          // (station_id, experience_id) impede sessão de estação de outra experiência.
          if (!Number.isSafeInteger(experience.completedCount + completedCount)) {
            throw new Error("A contagem de atendimentos concluídos excede o contrato numérico seguro ou é inválida.");
          }
          experience.completedCount += completedCount;
          experience.stations.push({
            id: row.stationId,
            label: row.stationLabel!,
            available: row.stationAvailable === true,
            completedCount,
          });
          if (availability.eventAcceptingNewEntries && row.queueAcceptingEntries && row.stationAvailable) {
            experience.acceptingNewQueueEntries = true;
          }
        }
      }
      const states = [...experiences.values()];
      return {
        kind: "ok",
        eventId,
        observedAt,
        acceptingNewQueueEntries: states.some((experience) => experience.acceptingNewQueueEntries),
        experiences: states,
      };
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
  }
}
