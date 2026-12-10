import { Inject, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DRIZZLE_DATABASE } from "../database/database.module";
import type { DatabaseTransactionExecutor } from "../database/database-executor";
import type * as schema from "../database/schema";
import { experienceTemplateNameIndex, experienceTemplateNameKey } from "../database/schema/experience-templates.schema";
import {
  completeIdempotencyOperationWithTx, createRequestFingerprint, reserveIdempotencyOperationWithTx,
} from "../participations/join-idempotency";
import { encodeConfigurationCursor } from "./admin-configuration.dto";
import { failConfiguration } from "./admin-configuration.problem";
import { authorizeConfigurationRead, type ConfigurationActor } from "./admin-configuration-query.service";
import { assertAdminSessionWithTx, authorizeGlobalAdminWithTx } from "./admin-operation-auth";
import { templateCounts, templateResponse, templateView, type TemplateMutation, type TemplatePage, type TemplateView } from "./admin-experience-templates.dto";

const operations = {
  create: "admin_create_experience_template",
  edit: "admin_edit_experience_template",
  archive: "admin_archive_experience_template",
  reactivate: "admin_reactivate_experience_template",
} as const;

function utc(value: SQL) {
  return sql`to_char(${value} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
}

const projection = sql`t.id, t.name, t.description, t.icon_key AS "iconKey",
  coalesce(to_jsonb(t)->'default_stations', '[]'::jsonb) AS "defaultStations",
  ${utc(sql`t.created_at`)} AS "createdAt", ${utc(sql`t.updated_at`)} AS "updatedAt",
  ${utc(sql`t.archived_at`)} AS "archivedAt"`;

type CountedTemplateRow = Omit<TemplateView, "linkedEventCount"> & { linkedEventCount: string };
const view = (row: CountedTemplateRow) => templateView.parse({ ...row, linkedEventCount: Number(row.linkedEventCount) });
const deny: Parameters<typeof authorizeGlobalAdminWithTx>[2] = ({ kind }) => failConfiguration(kind);

function searchFilter(search?: string) {
  return search ? sql`strpos(${experienceTemplateNameKey(sql`t.name`)},
    ${experienceTemplateNameKey(sql`${search}::text`)}) > 0` : sql`true`;
}

export function templateListQueries(page: TemplatePage) {
  const filter = searchFilter(page.search);
  const state = page.status === "active" ? sql`t.archived_at IS NULL` : sql`t.archived_at IS NOT NULL`;
  const after = page.cursor ? sql`(t.created_at, t.id) < (${page.cursor.createdAt}::timestamptz, ${page.cursor.id}::uuid)` : sql`true`;
  return {
    counts: sql`SELECT count(*) FILTER (WHERE t.archived_at IS NULL)::text AS active,
      count(*) FILTER (WHERE t.archived_at IS NOT NULL)::text AS archived
      FROM experience_templates t WHERE ${filter}`,
    items: sql`WITH page AS MATERIALIZED (
      SELECT t.* FROM experience_templates t WHERE ${filter} AND ${state} AND ${after}
      ORDER BY t.created_at DESC, t.id DESC LIMIT ${page.limit + 1}
    ), links AS (
      SELECT x.experience_template_id, count(DISTINCT x.event_id)::text AS total
      FROM experiences x JOIN page p ON p.id = x.experience_template_id GROUP BY x.experience_template_id
    ) SELECT ${projection}, coalesce(l.total, '0') AS "linkedEventCount"
    FROM page t LEFT JOIN links l ON l.experience_template_id = t.id ORDER BY t.created_at DESC, t.id DESC`,
  };
}

async function readTemplate(tx: DatabaseTransactionExecutor, id: string) {
  const { rows: [row] } = await tx.execute<CountedTemplateRow>(sql`SELECT ${projection},
    (SELECT count(DISTINCT x.event_id)::text FROM experiences x WHERE x.experience_template_id = t.id) AS "linkedEventCount"
    FROM experience_templates t WHERE t.id = ${id}::uuid`);
  if (!row) failConfiguration("resource_not_found");
  return view(row);
}

export function isTemplateNameConflict(error: unknown): boolean {
  // Drizzle can wrap a PostgreSQL error in a query error.
  for (let depth = 0; depth < 4 && typeof error === "object" && error !== null; depth++) {
    if ("code" in error && error.code === "23505") {
      return "constraint" in error && error.constraint === experienceTemplateNameIndex;
    }
    error = "cause" in error ? error.cause : undefined;
  }
  return false;
}

function auditFields(template: TemplateView) {
  const { name, description, iconKey, archivedAt, defaultStations } = template;
  return { name, description, iconKey, archivedAt, ...(defaultStations.length ? { defaultStations } : {}) };
}

type WriteInput = ConfigurationActor & TemplateMutation & { idempotencyKey: string; expiresAt: Date };

@Injectable()
export class AdminExperienceTemplatesService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly database: NodePgDatabase<typeof schema>) {}

  private snapshot<T>(actor: ConfigurationActor, read: (tx: DatabaseTransactionExecutor) => Promise<T>) {
    return this.database.transaction(async tx => {
      await authorizeConfigurationRead(tx, actor);
      return read(tx);
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
  }

  list(actor: ConfigurationActor, page: TemplatePage) {
    return this.snapshot(actor, async tx => {
      const queries = templateListQueries(page);
      const { rows: [totals] } = await tx.execute<{ active: string; archived: string }>(queries.counts);
      const counts = templateCounts.parse({ active: Number(totals?.active), archived: Number(totals?.archived) });
      const { rows } = await tx.execute<CountedTemplateRow>(queries.items);
      const items = rows.slice(0, page.limit).map(view);
      const last = items.at(-1);
      return { items, nextCursor: rows.length > page.limit && last ? encodeConfigurationCursor(last.createdAt, last.id) : null, counts };
    });
  }

  detail(actor: ConfigurationActor, id: string) {
    return this.snapshot(actor, async tx => ({ template: await readTemplate(tx, id) }));
  }

  async mutate(input: WriteInput) {
    const operation = operations[input.action];
    const httpStatus = input.action === "create" ? 201 : 200;
    try {
      return await this.database.transaction(async tx => {
        // Global catalog writes never lock events or their operational experiences.
        await authorizeGlobalAdminWithTx(tx, input, deny);
        const intent = await reserveIdempotencyOperationWithTx(tx, {
          actorUserId: input.userId, operation, idempotencyKey: input.idempotencyKey, expiresAt: input.expiresAt,
          requestHash: createRequestFingerprint(operation, { v: 1, id: input.id ?? null, body: input.body }),
        });
        await assertAdminSessionWithTx(tx, input, deny);
        if (intent.kind === "request_conflict" || intent.kind === "in_progress") failConfiguration(intent.kind);
        if (intent.kind === "replay") {
          const body = templateResponse.parse(intent.resultPayload);
          if (intent.httpStatus !== httpStatus || body.template.id !== intent.resultReference ||
              (input.id !== undefined && body.template.id !== input.id)) throw new Error("Invalid template replay.");
          return { kind: "replay" as const, body };
        }

        const id = input.id ?? randomUUID();
        let before: TemplateView | null = null;
        if (input.action !== "create") {
          const locked = await tx.execute(sql`SELECT id FROM experience_templates WHERE id = ${id}::uuid FOR UPDATE`);
          await assertAdminSessionWithTx(tx, input, deny);
          if (!locked.rows.length) failConfiguration("resource_not_found");
          before = await readTemplate(tx, id);
        }

        const changed = await this.write(tx, input, id, before);
        await assertAdminSessionWithTx(tx, input, deny);
        const template = !changed && before ? before : await readTemplate(tx, id);
        const body = { template };
        if (changed) {
          const reason = input.action === "archive" || input.action === "reactivate" ? input.body.reason : undefined;
          const audit = await tx.execute(sql`INSERT INTO audit_logs
            (id, actor_user_id, event_id, origin, category, action, reason, metadata, occurred_at)
            VALUES (${randomUUID()}::uuid, ${input.userId}::uuid, NULL, 'user', 'experience_template',
              ${operation}, ${reason ?? null},
              ${JSON.stringify({ objectId: id, before: before && auditFields(before), after: auditFields(template) })}::jsonb,
              ${template.updatedAt}::timestamptz) RETURNING id`);
          if (audit.rows.length !== 1) throw new Error("Invalid template audit.");
        }
        await completeIdempotencyOperationWithTx(tx, intent.operationId, { httpStatus, resultReference: id, resultPayload: body });
        await assertAdminSessionWithTx(tx, input, deny);
        return { kind: changed ? "changed" as const : "unchanged" as const, body };
      }, { isolationLevel: "read committed" });
    } catch (error) {
      if (isTemplateNameConflict(error)) {
        // The failed transaction has rolled back. The index wait can outlast the session.
        await this.snapshot(input, async () => {});
        failConfiguration("template_name_taken");
      }
      throw error;
    }
  }

  private async write(tx: DatabaseTransactionExecutor, input: WriteInput, id: string, before: TemplateView | null) {
    let command: SQL;
    if (input.action === "create") {
      const { name, description, iconKey, defaultStations } = input.body;
      command = sql`WITH decision AS MATERIALIZED (SELECT clock_timestamp() AS at)
        INSERT INTO experience_templates (id, name, description, icon_key, created_at, updated_at, archived_at
          ${defaultStations?.length ? sql`, default_stations` : sql.empty()})
        SELECT ${id}::uuid, ${name}, ${description ?? null}, ${iconKey}, at, at, NULL
          ${defaultStations?.length ? sql`, ${JSON.stringify(defaultStations)}::jsonb` : sql.empty()} FROM decision RETURNING id`;
    } else {
      if (!before) throw new Error("Template lock missing.");
      if (input.action === "edit") {
        if (before.archivedAt !== null) failConfiguration("template_archived");
        const name = input.body.name ?? before.name;
        const description = input.body.description === undefined ? before.description : input.body.description;
        const iconKey = input.body.iconKey ?? before.iconKey;
        const labels = input.body.defaultStations;
        const stationsChanged = labels !== undefined && JSON.stringify(labels) !== JSON.stringify(before.defaultStations);
        if (name === before.name && description === before.description && iconKey === before.iconKey && !stationsChanged) return false;
        command = sql`UPDATE experience_templates SET name = ${name}, description = ${description}, icon_key = ${iconKey},
          ${stationsChanged ? sql`default_stations = ${JSON.stringify(labels)}::jsonb,` : sql.empty()}
          updated_at = clock_timestamp() WHERE id = ${id}::uuid RETURNING id`;
      } else {
        const archive = input.action === "archive";
        if (archive === (before.archivedAt !== null)) return false;
        command = sql`WITH decision AS MATERIALIZED (SELECT clock_timestamp() AS at)
          UPDATE experience_templates SET archived_at = ${archive ? sql`d.at` : sql`NULL`}, updated_at = d.at
          FROM decision d WHERE id = ${id}::uuid RETURNING id`;
      }
    }
    const { rows } = await tx.execute<{ id: string }>(command);
    if (rows.length !== 1 || rows[0].id !== id) throw new Error("Invalid template mutation.");
    return true;
  }
}
