import { sql, type SQL } from "drizzle-orm";

// Uses the same event row as ingress and scheduling. No status or date supplied by the client is authoritative.
export function stationCanBeRemoved(at: SQL, stationId: SQL, experienceId: SQL) {
  return sql`e.status='scheduled' AND e.closure_requested_at IS NULL
    AND e.closure_mode IS NULL AND e.admin_deadline_at IS NULL AND ${at}<e.starts_at
    AND NOT EXISTS(SELECT 1 FROM participations p WHERE p.event_id=e.id)
    AND NOT EXISTS(SELECT 1 FROM service_sessions ss WHERE ss.station_id=${stationId} AND ss.experience_id=${experienceId})`;
}
