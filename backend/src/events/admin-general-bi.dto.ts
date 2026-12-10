import { z } from 'zod';
import { operationUuid } from '../common/http/operation-validation';
import { eventBiSchema } from './admin-bi';
import type { discloseGeneralAudienceDetails } from './admin-audience';

export const BI_EVENT_LIMIT = 250;
export const BI_RANKING_LIMIT = 2000;
const date = z.iso.date().refine(value => value >= '0001-01-01');

const periodFields = {
  period: z.enum(['30', '90', '12m', 'all', 'custom']).default('90'),
  from: date.optional(),
  to: date.optional(),
};

function validRange(value: { period: string; from?: string; to?: string }) {
  return value.period === 'custom'
    ? Boolean(value.from && value.to && value.from <= value.to)
    : value.from === undefined && value.to === undefined;
}

const ids = z.array(operationUuid).min(1).max(BI_EVENT_LIMIT)
  .refine(values => new Set(values).size === values.length);

const overview = z.object({ ...periodFields, mode: z.literal('overview'), eventIds: ids.optional() }).strict();
const comparison = z.object({ ...periodFields, mode: z.literal('comparison'),
  eventIds: ids.refine(values => values.length >= 2 && values.length <= 3) }).strict();
export const generalBiRequest = z.discriminatedUnion('mode', [overview, comparison]).refine(validRange);
export const generalBiExportRequest = z.object({
  report: generalBiRequest,
  format: z.enum(['pdf', 'csv']),
}).strict();

const offset = z.string().regex(/^(0|[1-9]\d{0,6})$/).transform(Number).default(0);
export const generalBiEventsRequest = z.object({
  ...periodFields,
  search: z.string().trim().max(160).default(''),
  offset,
}).strict().refine(validRange);

export type GeneralBiRequest = z.infer<typeof generalBiRequest>;
export type GeneralBiPeriod = Pick<GeneralBiRequest, 'period' | 'from' | 'to'>;
export type GeneralBiEventsRequest = z.infer<typeof generalBiEventsRequest>;

const count = eventBiSchema.shape.overview.shape.arenaEntries;
export const generalBiEvent = z.object({
  id: operationUuid,
  name: z.string(),
  timezone: z.string(),
  startDate: date,
});
export const generalBiRanking = eventBiSchema.shape.ranking.element.extend({
  kind: z.enum(['template', 'experience']),
  eventId: operationUuid.nullable(),
  eventName: z.string().nullable(),
  byEvent: z.array(z.object({ eventId: operationUuid, completed: count })).min(1).max(BI_EVENT_LIMIT).optional(),
});
export const generalBiEventMetrics = generalBiEvent.extend({
  arenaEntries: count,
  completed: count,
  ratings: eventBiSchema.shape.ratings,
  ranking: eventBiSchema.shape.ranking.max(3),
});

const durations = {
  durationA: eventBiSchema.shape.durationA,
  durationB: eventBiSchema.shape.durationB,
};
export const generalBiOverviewEventMetrics = generalBiEventMetrics.extend({
  ...durations, totalParticipations: count.optional(), uniqueParticipants: count.optional(),
});

export const generalBiOverviewMetrics = z.object({
  arenaEntries: count, completed: count, uniquePeople: count,
  ratings: eventBiSchema.shape.ratings,
  ...durations,
  ranking: z.array(generalBiRanking).max(BI_RANKING_LIMIT),
});
export type GeneralBiReport = {
  observedAt: string;
  period: GeneralBiPeriod;
} & (
  { mode: 'comparison'; events: z.infer<typeof generalBiEventMetrics>[] } |
  ({ mode: 'overview'; events: z.infer<typeof generalBiOverviewEventMetrics>[];
    audience: z.infer<typeof eventBiSchema.shape.audience>;
    audienceDetails?: ReturnType<typeof discloseGeneralAudienceDetails> } &
    z.infer<typeof generalBiOverviewMetrics>)
);
