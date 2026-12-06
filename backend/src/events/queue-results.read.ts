import { sql } from "drizzle-orm";
import type { DatabaseTransactionExecutor } from "../database/database-executor";
import type { RecentParticipationQueueResult } from "./queue-state.types";

export const RECENT_QUEUE_RESULT_LIMIT = 20;

/** Read-only projection over persisted resolutions, within the queue snapshot. */
export async function readRecentQueueResults(tx: DatabaseTransactionExecutor, owner: {
  id: string; eventId: string; currentId: string | null;
}, userId: string): Promise<RecentParticipationQueueResult[]> {
  const result = await tx.execute<RecentParticipationQueueResult & Record<string, unknown>>(sql`
    WITH recent AS MATERIALIZED (
      SELECT q.id, q.experience_id, q.queue_order, q.closed_at, q.close_reason
      FROM queue_entries q
      WHERE q.participation_id=${owner.id} AND q.event_id=${owner.eventId}
        AND q.status='closed' AND q.close_reason IN ('completed','absent','staff_queue_removed')
      ORDER BY q.closed_at DESC, q.id DESC
      LIMIT ${RECENT_QUEUE_RESULT_LIMIT}
    )
    SELECT r.id AS "queueEntryId", r.experience_id AS "experienceId", x.name AS "experienceName",
      CASE r.close_reason WHEN 'staff_queue_removed' THEN 'staff_removed' ELSE r.close_reason END AS kind,
      CASE WHEN r.close_reason='completed' THEN t.label END AS "stationLabel",
      CASE WHEN r.close_reason='absent' AND s.status='absent' AND s.resolved_at=r.closed_at
        AND successor.id IS NOT NULL THEN CASE WHEN EXISTS (
        SELECT 1 FROM idempotency_operations op
        WHERE op.actor_user_id=s.resolved_by_user_id AND op.operation='absent_service_session'
          AND op.status='completed' AND op.http_status=200 AND op.result_reference=s.id
          AND op.result_payload->'requeued'='true'::jsonb
          AND op.result_payload#>>'{serviceSession,id}'=s.id::text
          AND op.result_payload#>>'{serviceSession,status}'='absent'
          AND op.result_payload#>>'{previousQueueEntry,id}'=r.id::text
          AND op.result_payload#>>'{previousQueueEntry,closeReason}'='absent'
          AND op.result_payload#>>'{newQueueEntry,id}'=successor.id::text
          AND op.result_payload#>>'{newQueueEntry,status}'='waiting'
          AND op.result_payload#>>'{newQueueEntry,queueOrder}'=successor.queue_order::text
      ) THEN successor.id END END AS "requeuedEntryId"
    FROM recent r
    JOIN participations p ON p.id=${owner.id} AND p.user_id=${userId} AND p.event_id=${owner.eventId}
    JOIN experiences x ON x.id=r.experience_id AND x.event_id=p.event_id
    LEFT JOIN service_sessions s ON s.queue_entry_id=r.id AND s.experience_id=r.experience_id
    LEFT JOIN stations t ON t.id=s.station_id AND t.experience_id=r.experience_id
    LEFT JOIN queue_entries successor ON successor.id=${owner.currentId}::uuid
      AND successor.participation_id=p.id AND successor.event_id=p.event_id
      AND successor.experience_id=r.experience_id AND successor.status='waiting'
      AND successor.queue_order>r.queue_order AND successor.entered_at>=r.closed_at
    WHERE (r.close_reason='completed' AND s.status='completed' AND s.resolved_at=r.closed_at AND t.id IS NOT NULL)
      OR (r.close_reason='absent' AND s.status='absent' AND s.resolved_at=r.closed_at)
      OR (r.close_reason='staff_queue_removed' AND (s.id IS NULL
        OR (s.status='canceled' AND s.cancel_reason='staff_queue_removed' AND s.resolved_at=r.closed_at)))
    ORDER BY r.closed_at, r.id
  `);
  return result.rows;
}
