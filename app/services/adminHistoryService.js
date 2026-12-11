import { validAudience, validComments, validComment } from './adminAudienceService';
import { adminEventPath, adminIdentifier } from './adminEventsService';
import { validBiDuration, validBiRatings, validBiRanking, validUniqueParticipants } from './adminBiService';

const count = value => Number.isSafeInteger(value) && value >= 0;
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const invalid = () => new Error('Resposta do Histórico inválida.');
const validCursor = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,512}$/.test(value);
const commentPageSize = 20;

function closedEvent(event) {
  if (event?.effectivePhase !== 'closed' || typeof event.name !== 'string' || !event.name.trim() ||
      typeof event.timezone !== 'string' || !event.timezone.trim() ||
      ![event.startsAt, event.officialEndsAt, event.closedAt].every(date)) throw invalid();
  const { id, name, timezone, effectivePhase, startsAt, officialEndsAt, closedAt } = event;
  return { id: adminIdentifier(id), name, timezone, effectivePhase, startsAt, officialEndsAt, closedAt };
}

export async function listAdminHistory(client, { search = '', period = 'all', cursor = null } = {}) {
  const params = [['period', period], ['search', search.trim()], ['cursor', cursor]]
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
  const result = await client.get(`/admin/events/history?${params}`, { auth: true });
  if (!Array.isArray(result?.items) || !(result.nextCursor === null || validCursor(result.nextCursor))) throw invalid();
  const items = result.items.map(item => {
    const { participations, uniqueParticipants, evaluationCount, evaluationMean } = item;
    if (!count(participations) || !validUniqueParticipants(uniqueParticipants, participations) || !count(evaluationCount) ||
        (evaluationCount === 0 ? evaluationMean !== null :
          !Number.isFinite(evaluationMean) || evaluationMean < 1 || evaluationMean > 5)) throw invalid();
    return { ...closedEvent(item), participations, uniqueParticipants: uniqueParticipants ?? null, evaluationCount, evaluationMean };
  });
  return { items, nextCursor: result.nextCursor };
}

export async function getAdminHistorySummary(client, eventId) {
  const result = await client.get(`${adminEventPath(eventId)}/summary`, { auth: true });
  const event = closedEvent(result?.event);
  const { scheduledDurationSeconds, closedEarly } = result.event;
  const { observedAt, overview, ranking, ratings, durationA, audience, comments } = result;
  if (event.id !== eventId || !date(observedAt) || typeof closedEarly !== 'boolean' ||
      !Number.isFinite(scheduledDurationSeconds) || scheduledDurationSeconds < 0 ||
      !count(overview?.participations) || !validUniqueParticipants(overview.uniqueParticipants, overview.participations) ||
      !count(overview.completed) || !validBiRanking(ranking) ||
      ranking.reduce((sum, row) => sum + row.completed, 0) !== overview.completed ||
      !validBiRatings(ratings) || !validBiDuration(durationA) || !validAudience(audience, false) || !validComments(comments)) throw invalid();
  return { event: { ...event, scheduledDurationSeconds, closedEarly }, observedAt,
    overview: { ...overview, uniqueParticipants: overview.uniqueParticipants ?? null }, ranking, ratings, durationA, audience, comments };
}

export async function listAdminHistoryComments(client, eventId, cursor = null) {
  if (cursor !== null && !validCursor(cursor)) throw invalid();
  const query = `limit=${commentPageSize}${cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`}`;
  const result = await client.get(`${adminEventPath(eventId)}/comments?${query}`, { auth: true });
  if (result?.eventId !== eventId || !Array.isArray(result.items) ||
      result.items.length > commentPageSize || !result.items.every(validComment) ||
      !(result.nextCursor === null || result.items.length === commentPageSize && validCursor(result.nextCursor))) throw invalid();
  return { nextCursor: result.nextCursor,
    items: result.items.map(({ comment, rating, submittedAt }) => ({ comment, rating, submittedAt })) };
}
