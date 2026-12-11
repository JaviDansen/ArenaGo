import { sql } from "drizzle-orm";
import { pgTable, uuid, text, char, varchar, bigint, timestamp, foreignKey, uniqueIndex, check } from "drizzle-orm/pg-core";
import { users } from "./identity.schema";
import { sessions } from "./access.schema";

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
export const pushInstallations = pgTable("push_installations", {
  id: uuid("id").primaryKey(), userId: uuid("user_id").notNull(), sessionId: uuid("session_id").notNull(),
  secretHash: char("secret_hash", { length: 64 }).notNull(), token: text("token").notNull(),
  tokenHash: char("token_hash", { length: 64 }).notNull(), platform: varchar("platform", { length: 7 }).notNull(),
  projectId: uuid("project_id").notNull(), revision: bigint("revision", { mode: "bigint" }).notNull(),
  bindingId: uuid("binding_id").notNull(), status: varchar("status", { length: 7 }).notNull(),
  createdAt: instant("created_at").notNull(), updatedAt: instant("updated_at").notNull(),
}, t => [
  foreignKey({ name: "fk_push_installations_user", columns: [t.userId], foreignColumns: [users.id] }),
  foreignKey({ name: "fk_push_installations_session", columns: [t.sessionId, t.userId], foreignColumns: [sessions.id, sessions.userId] }),
  uniqueIndex("uq_push_installations_active_user").on(t.userId).where(sql`${t.status}='active'`),
  uniqueIndex("uq_push_installations_active_token").on(t.tokenHash).where(sql`${t.status}='active'`),
  check("ck_push_installations_status", sql`${t.status} IN ('active','revoked')`),
  check("ck_push_installations_platform", sql`${t.platform} IN ('android','ios')`),
  check("ck_push_installations_revision", sql`${t.revision}>0 AND ${t.revision}<=9007199254740991`),
  check("ck_push_installations_hashes", sql`${t.secretHash} ~ '^[0-9a-f]{64}$' AND ${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
  check("ck_push_installations_token", sql`${t.token} ~ '^(Expo|Exponent)PushToken\\[[A-Za-z0-9_-]+\\]$' AND length(${t.token})<=256`),
  check("ck_push_installations_time", sql`${t.updatedAt}>=${t.createdAt}`),
]);
