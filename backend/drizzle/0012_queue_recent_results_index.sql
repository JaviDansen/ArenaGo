-- Read-only participant result projection: equality by participation and latest resolutions.
CREATE INDEX "ix_queue_entries_participation_closed" ON "queue_entries" USING btree ("participation_id","closed_at" DESC,"id" DESC) WHERE "status" = 'closed' AND "close_reason" IN ('completed','absent','staff_queue_removed');
--> statement-breakpoint
-- Locate only successful absence receipts for this resolver and service session.
CREATE INDEX "ix_idempotency_absence_receipt" ON "idempotency_operations" USING btree ("actor_user_id","result_reference") WHERE "operation" = 'absent_service_session' AND "status" = 'completed' AND "http_status" = 200;
