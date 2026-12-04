import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ProblemException } from '../common/errors/problem.exception';
import { DRIZZLE_DATABASE } from '../database/database.module';
import type { DatabaseTransactionExecutor } from '../database/database-executor';
import type * as schema from '../database/schema';
import { audienceForEvents, discloseAudience, discloseGeneralAudienceDetails, type AudienceAggregate } from './admin-audience';
import { authorizeConfigurationRead, type ConfigurationActor } from './admin-configuration-query.service';
import { executeConfiguration } from './admin-configuration.problem';
import {
  BI_EVENT_LIMIT, BI_RANKING_LIMIT, generalBiEvent, generalBiEventMetrics, generalBiOverviewEventMetrics,
  generalBiOverviewMetrics,
  type GeneralBiEventsRequest, type GeneralBiReport, type GeneralBiRequest,
} from './admin-general-bi.dto';
import { generalBiEvents, generalBiMetrics, uuidSet } from './admin-general-bi.query';

export function generalBiProblem(code: string, detail: string, status = 400) {
  return new ProblemException({ status, code, typeSlug: 'admin-bi', title: 'BI Geral', detail });
}

@Injectable()
export class AdminGeneralBiService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly database: NodePgDatabase<typeof schema>) {}

  private read<T>(actor: ConfigurationActor, work: (tx: DatabaseTransactionExecutor) => Promise<T>) {
    return this.database.transaction(async tx => {
      await executeConfiguration(() => authorizeConfigurationRead(tx, actor));
      return work(tx);
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' }).catch(error => {
      if (error instanceof ProblemException) throw error;
      throw new Error('ADMIN_GENERAL_BI_READ_FAILED', { cause: error });
    });
  }

  events(actor: ConfigurationActor, page: GeneralBiEventsRequest) {
    return this.read(actor, async tx => {
      const size = 30;
      const { rows } = await tx.execute(generalBiEvents(page, undefined, size+1, page.offset, page.search));
      return {
        items: rows.slice(0,size).map(row => generalBiEvent.parse(row)),
        nextOffset: rows.length > size ? page.offset+size : null,
      };
    });
  }

  report(actor: ConfigurationActor, request: GeneralBiRequest): Promise<GeneralBiReport> {
    return this.read(actor, async tx => {
      const { mode, eventIds, ...period } = request;
      const { rows } = await tx.execute(generalBiEvents(period, eventIds, BI_EVENT_LIMIT+1));
      const identification = rows.map(row => generalBiEvent.parse(row));
      if (eventIds && identification.length !== eventIds.length)
        throw generalBiProblem('BI_INELIGIBLE_EVENTS', 'Selecione apenas eventos encerrados dentro do período.');
      if (identification.length > BI_EVENT_LIMIT)
        throw generalBiProblem('BI_SCOPE_TOO_LARGE', 'Reduza o período ou selecione até 250 eventos.', 422);
      const ids = identification.map(event => event.id);
      const { rows: [clock] } = await tx.execute<{ observedAt: string }>(sql`
        SELECT to_char(transaction_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "observedAt"`);
      const { rows: [metrics] } = await tx.execute<{
        events: ({ id: string } & Record<string, unknown>)[];
        overview?: { ranking?: unknown[] };
      }>(generalBiMetrics(ids, mode === 'overview'));
      const byId = new Map(metrics.events.map(row => [row.id, row]));
      const eventRows = identification.map(event => ({ ...byId.get(event.id), ...event }));
      const report = { period, observedAt: clock.observedAt };
      if (mode === 'comparison') return { ...report, mode, events: eventRows.map(row => generalBiEventMetrics.parse(row)) };
      const events = eventRows.map(row => generalBiOverviewEventMetrics.parse(row));
      if ((metrics.overview?.ranking?.length ?? 0) > BI_RANKING_LIMIT)
        throw generalBiProblem('BI_SCOPE_TOO_LARGE', 'Reduza o conjunto para até 2.000 itens de ranking.', 422);
      const overview = generalBiOverviewMetrics.parse(metrics.overview);
      const audienceRows = (await tx.execute<AudienceAggregate>(
        audienceForEvents(sql`p.event_id=ANY(${uuidSet(ids)})`, true))).rows;
      return { ...report, ...overview, mode, events, audience: discloseAudience(audienceRows),
        audienceDetails: discloseGeneralAudienceDetails(audienceRows) };
    });
  }
}
