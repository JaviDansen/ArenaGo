import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DRIZZLE_DATABASE } from "../database/database.module";
import type * as schema from "../database/schema";
import type { StaffCallOccurrence } from "../staff-notifications/staff-call-publisher";

export interface PushDestination extends Record<string, unknown> {
  installationId: string; bindingId: string; tokenHash: string; token: string; ttl: number;
}
@Injectable()
export class PushCallEligibility {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly database: NodePgDatabase<typeof schema>, private readonly projectId: string) {}
  async current(o: StaffCallOccurrence): Promise<PushDestination | null> {
    const pending = o.type === "station_called"
      ? sql`EXISTS(SELECT 1 FROM service_sessions c JOIN queue_entries q ON q.id=c.queue_entry_id
          WHERE c.id=${o.serviceSessionId}::uuid AND c.status='pending' AND q.status='called'
          AND q.id=p.current_queue_entry_id AND q.participation_id=p.id AND q.event_id=p.event_id
          AND p.status='active' AND c.called_at>=${o.calledAt}::timestamptz
          AND c.called_at<${o.calledAt}::timestamptz+interval '1 millisecond')`
      : sql`EXISTS(SELECT 1 FROM external_entry_calls c WHERE c.id=${o.callId}::uuid AND c.status='pending'
          AND c.participation_id=p.id AND c.event_id=p.event_id AND p.status='waiting'
          AND c.called_at=${o.calledAt}::timestamptz)`;
    const result = await this.database.execute<PushDestination>(sql`SELECT i.id AS "installationId",i.binding_id AS "bindingId",
      i.token_hash AS "tokenHash",i.token,
      floor(extract(epoch FROM (${o.calledAt}::timestamptz+interval '120 seconds'-clock_timestamp())))::integer AS ttl
      FROM participations p JOIN users u ON u.id=p.user_id
      JOIN events e ON e.id=p.event_id
      JOIN push_installations i ON i.user_id=u.id AND i.status='active' AND i.project_id=${this.projectId}::uuid
      JOIN sessions s ON s.id=i.session_id AND s.user_id=u.id
      WHERE p.id=${o.participationId}::uuid AND p.event_id=${o.eventId}::uuid AND p.user_id=${o.recipientUserId}::uuid
        AND u.is_active=true AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()
        AND (s.admin_2fa_verified_at IS NOT NULL OR NOT EXISTS(SELECT 1 FROM user_roles r WHERE r.user_id=u.id
          AND r.role='admin' AND r.event_id IS NULL AND r.revoked_at IS NULL))
        AND e.status<>'closed' AND e.starts_at<=clock_timestamp() AND e.operational_deadline_at>clock_timestamp()
        AND (e.admin_deadline_at IS NULL OR e.admin_deadline_at>clock_timestamp())
        AND ${o.calledAt}::timestamptz<=clock_timestamp()
        AND ${o.calledAt}::timestamptz+interval '120 seconds'>clock_timestamp() AND ${pending}`);
    const row = result.rows[0];
    return row && row.ttl > 0 ? row : null;
  }
}
