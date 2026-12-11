import { audienceQuery, audienceForEvents, discloseAudience, discloseGeneralAudienceDetails, commentsQuery, type AudienceAggregate } from './admin-audience';
import { commentPageRow, encodeCommentCursor, eventComment, eventCommentsPageQuery, type EventCommentsPage } from './admin-event-details';
import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DRIZZLE_DATABASE } from "../database/database.module";
import type { DatabaseTransactionExecutor } from "../database/database-executor";
import type * as schema from "../database/schema";
import { configurationEventViewSchema,parseConfigurationExperienceRow,configurationOperationViewSchema,configurationStationViewSchema,configurationStaffMember,encodeConfigurationCursor,type ConfigurationPage } from "./admin-configuration.dto";
import { configurationEventView,configurationProjection,experienceSelection,readinessView,stationProjection,type ConfigurationRow } from "./admin-configuration.projection";
import { stationCanBeRemoved } from "./admin-station-removal";
import { failConfiguration } from "./admin-configuration.problem";
import { eventBiQuery, eventBiSchema } from './admin-bi';
import { closedEventIdentificationQuery, closedEventsPageQuery, encodeHistoryCursor, historyCard, historySummary, type HistoryPage } from './admin-event-history';

export interface ConfigurationActor {userId:string;sessionId:string}
export async function authorizeConfigurationRead(tx:DatabaseTransactionExecutor,actor:ConfigurationActor){
  const row=(await tx.execute<{active:boolean;admin:boolean;valid:boolean;revoked:boolean;expired:boolean;secondFactor:boolean;emailVerified:boolean}>(sql`
    SELECT u.is_active AS active,EXISTS(SELECT 1 FROM user_roles r WHERE r.user_id=u.id AND r.role='admin' AND r.event_id IS NULL AND r.revoked_at IS NULL) AS admin,
      s.id IS NOT NULL AS valid,s.revoked_at IS NOT NULL AS revoked,s.expires_at<=clock_timestamp() AS expired,s.admin_2fa_verified_at IS NOT NULL AS "secondFactor",
      u.email_verified_at IS NOT NULL AS "emailVerified"
    FROM users u LEFT JOIN sessions s ON s.id=${actor.sessionId}::uuid AND s.user_id=u.id WHERE u.id=${actor.userId}::uuid`)).rows[0];
  if(!row?.active)failConfiguration('account_inactive');if(!row.admin)failConfiguration('admin_required');if(!row.valid)failConfiguration('invalid_session');
  if(row.revoked)failConfiguration('session_revoked');if(row.expired)failConfiguration('session_expired');if(!row.secondFactor)failConfiguration('admin_2fa_required');
  return row;
}
@Injectable()
export class AdminConfigurationQueryService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly database:NodePgDatabase<typeof schema>){}
  comments(actor: ConfigurationActor, eventId: string, page: EventCommentsPage) {
    return this.snapshot(actor, async tx => {
      if (!(await tx.execute(sql`SELECT id FROM events WHERE id=${eventId}::uuid`)).rows.length) failConfiguration('resource_not_found');
      const rows = (await tx.execute(eventCommentsPageQuery(eventId, page))).rows.map(row => commentPageRow.parse(row));
      const selected = rows.slice(0, page.limit), last = selected.at(-1);
      return { eventId, items: selected.map(row => eventComment.parse(row)),
        nextCursor: rows.length > page.limit && last ? encodeCommentCursor(eventId, last.submittedAt, last.id) : null };
    });
  }
  audience(actor: ConfigurationActor, eventId: string) {
    return this.snapshot(actor, async tx => {
      if (!(await tx.execute(sql`SELECT id FROM events WHERE id=${eventId}::uuid`)).rows.length) failConfiguration('resource_not_found');
      const rows = (await tx.execute<AudienceAggregate>(audienceForEvents(sql`p.event_id=${eventId}::uuid`, true))).rows;
      return { eventId, audience: discloseGeneralAudienceDetails(rows) };
    });
  }
  bi(actor: ConfigurationActor, eventId: string) {
    return this.snapshot(actor, async tx => {
      const row = (await tx.execute<ConfigurationRow>(configurationProjection(sql`e.id=${eventId}::uuid`))).rows[0];
      if (!row) failConfiguration('resource_not_found');
      const metrics = (await tx.execute<{ metrics: Record<string, unknown> }>(eventBiQuery(eventId))).rows[0].metrics;
      return eventBiSchema.parse({ ...metrics,
        event: { id: row.id, name: row.name, timezone: row.timezone, effectivePhase: row.effectivePhase },
        observedAt: row.observedAt, audience: discloseAudience((await tx.execute<AudienceAggregate>(audienceQuery(eventId))).rows) });
    });
  }
  history(actor: ConfigurationActor, page: HistoryPage) {
    return this.snapshot(actor, async tx => {
      const { rows } = await tx.execute(closedEventsPageQuery(page));
      const items = rows.slice(0, page.limit).map(row => historyCard.parse(row));
      const last = items.at(-1);
      return { items, nextCursor: rows.length > page.limit && last ? encodeHistoryCursor(last.closedAt, last.id) : null };
    });
  }
  summary(actor: ConfigurationActor, eventId: string) {
    return this.snapshot(actor, async tx => {
      const { rows: [event] } = await tx.execute(closedEventIdentificationQuery(eventId));
      if (!event) failConfiguration('resource_not_found');
      const { rows: [{ metrics }] } = await tx.execute<{ metrics: Record<string, unknown> }>(eventBiQuery(eventId));
      const audience = discloseAudience((await tx.execute<AudienceAggregate>(audienceQuery(eventId))).rows);
      const comments = (await tx.execute(commentsQuery(eventId))).rows;
      return historySummary.parse({ ...metrics, event, observedAt: event.observedAt, audience: { age: audience.age, gender: audience.gender }, comments });
    });
  }
  private snapshot<T>(actor:ConfigurationActor,read:(tx:DatabaseTransactionExecutor)=>Promise<T>,requireVerifiedEmail=false){return this.database.transaction(async tx=>{
    const account=await authorizeConfigurationRead(tx,actor);
    if(requireVerifiedEmail && !account.emailVerified)failConfiguration('actor_email_unverified');
    return read(tx);
  },{isolationLevel:'repeatable read',accessMode:'read only'});}
  events(actor:ConfigurationActor,page:ConfigurationPage){return this.snapshot(actor,async tx=>{
    const after=page.cursor?sql`(e.created_at,e.id)<(${page.cursor.createdAt}::timestamptz,${page.cursor.id}::uuid)`:sql`true`;
    // strpos treats %, _ and backslashes literally. Values remain bound parameters.
    const search=page.search?sql`(strpos(lower(regexp_replace(btrim(e.name), '[[:space:]]+', ' ', 'g')),lower(${page.search}))>0
      OR strpos(lower(e.access_code_normalized),lower(${page.search}))>0)`:sql`true`;
    const query=configurationProjection(sql`${after} AND ${search} AND ${page.statusStored?sql`e.status=${page.statusStored}::varchar(20)`:sql`true`}`);
    const rows=(await tx.execute<ConfigurationRow>(sql`SELECT * FROM (${query}) p WHERE ${page.phase?sql`p."effectivePhase"=${page.phase}::text`:sql`true`}
      AND ${page.excludeClosed?sql`p."effectivePhase"<>'closed'`:sql`true`}
      ORDER BY "createdAt" DESC,id DESC LIMIT ${page.limit+1}`)).rows,visible=rows.slice(0,page.limit),last=visible.at(-1);
    return {items:visible.map(r=>configurationEventViewSchema.parse(configurationEventView(r))),nextCursor:rows.length>page.limit&&last?encodeConfigurationCursor(last.createdAt,last.id):null};
  });}
  event(actor:ConfigurationActor,eventId:string){return this.snapshot(actor,async tx=>{
    const row=(await tx.execute<ConfigurationRow>(configurationProjection(sql`e.id=${eventId}::uuid`))).rows[0];if(!row)failConfiguration('resource_not_found');
    return {event:configurationEventViewSchema.parse(configurationEventView(row))};
  });}
  readiness(actor:ConfigurationActor,eventId:string){return this.snapshot(actor,async tx=>{
    const row=(await tx.execute<ConfigurationRow>(configurationProjection(sql`e.id=${eventId}::uuid`))).rows[0];if(!row)failConfiguration('resource_not_found');
    // Parse do DTO fechado também verifica instantes antes de formar a visão reduzida.
    configurationEventViewSchema.parse(configurationEventView(row));
    return {eventId:row.id,statusStored:row.statusStored,effectivePhase:row.effectivePhase,...readinessView(row),acceptingNewParticipations:row.acceptingNewParticipations,observedAt:row.observedAt};
  });}
  experiences(actor:ConfigurationActor,eventId:string){return this.snapshot(actor,async tx=>{
    if(!(await tx.execute(sql`SELECT id FROM events WHERE id=${eventId}::uuid`)).rows.length)failConfiguration('resource_not_found');
    const experiences=(await tx.execute(sql`${experienceSelection} WHERE event_id=${eventId}::uuid ORDER BY id`)).rows.map(parseConfigurationExperienceRow);
    const stations=(await tx.execute(sql`${stationProjection(stationCanBeRemoved(sql`statement_timestamp()`,sql`s.id`,sql`s.experience_id`))}
      JOIN experiences x ON x.id=s.experience_id JOIN events e ON e.id=x.event_id
      WHERE x.event_id=${eventId}::uuid ORDER BY s.id`)).rows.map(({canRemove,...row})=>({
        ...configurationStationViewSchema.parse(row),canRemove:canRemove===true,
      }));
    const grouped=new Map<string,typeof stations>();for(const s of stations){const group=grouped.get(s.experienceId)??[];group.push(s);grouped.set(s.experienceId,group);}
    return {eventId,items:experiences.map(x=>({...x,stations:grouped.get(x.id)??[]}))};
  });}
  staff(actor: ConfigurationActor, eventId: string) {
    return this.snapshot(actor, async tx => {
      const event = await tx.execute(sql`SELECT id FROM events WHERE id=${eventId}::uuid`);
      if (!event.rows.length) failConfiguration("resource_not_found");
      const { rows } = await tx.execute(sql`
        SELECT r.id AS "grantId", u.id AS "userId", u.name, u.email,
          to_char(r.granted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "grantedAt",
          (u.is_active AND u.email_verified_at IS NOT NULL) AS eligible
        FROM user_roles r JOIN users u ON u.id = r.user_id
        WHERE r.event_id = ${eventId}::uuid AND r.role = 'staff' AND r.revoked_at IS NULL
        ORDER BY r.granted_at ASC, r.id ASC`);
      return { eventId, items: rows.map(row => configurationStaffMember.parse(row)) };
    }, true);
  }
  operation(actor: ConfigurationActor, eventId: string) {
    return this.snapshot(actor, async tx => {
      const projection = configurationProjection(sql`e.id=${eventId}::uuid`);
      const { rows: [row] } = await tx.execute<ConfigurationRow & {
        activeParticipants: string;
        externalWaitingParticipants: string;
      }>(sql`
        SELECT p.*, counts.*
        FROM (${projection}) p
        CROSS JOIN LATERAL (
          SELECT count(*) FILTER (WHERE a.status='active')::text AS "activeParticipants",
            count(*) FILTER (WHERE a.status='waiting')::text AS "externalWaitingParticipants"
          FROM participations a
          WHERE a.event_id=p.id AND a.status IN ('active','waiting')
        ) counts`);
      if (!row) failConfiguration("resource_not_found");
      return configurationOperationViewSchema.parse({
        eventId: row.id, name: row.name, timezone: row.timezone, effectivePhase: row.effectivePhase,
        observedAt: row.observedAt, startsAt: row.startsAt,
        officialEndsAt: row.officialEndsAt, operationalDeadlineAt: row.operationalDeadlineAt,
        closureMode: row.closureMode, closureRequestedAt: row.closureRequestedAt, adminDeadlineAt: row.adminDeadlineAt,
        externalQueueEnabled: row.externalQueueEnabled,
        activeParticipants: /^\d+$/.test(row.activeParticipants) ? Number(row.activeParticipants) : NaN,
        externalWaitingParticipants: /^\d+$/.test(row.externalWaitingParticipants) ? Number(row.externalWaitingParticipants) : NaN,
        canSetExternalQueue: row.acceptingNewParticipations && row.effectivePhase === "open",
        canClose: ["scheduled", "not_ready", "open"].includes(row.effectivePhase)
          && row.closureMode === null && row.closureRequestedAt === null && row.adminDeadlineAt === null,
      });
    });
  }
}
