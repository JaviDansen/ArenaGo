import { adminEventPath } from './adminEventsService';

const audienceKeys = ['age', 'gender', 'education', 'games', 'marketKnowledge', 'marketInterest'];

export function validAudienceDimension(value) {
  if (value?.available === false) return ['NO_HISTORY', 'INSUFFICIENT_SAMPLE', 'INCOMPATIBLE_VERSION'].includes(value.reason);
  return value?.available === true && Array.isArray(value.items) && value.items.length > 0 && value.items.every(row =>
    row && typeof row.category === 'string' && typeof row.label === 'string' && Number.isSafeInteger(row.count) && row.count >= 0 &&
    Number.isFinite(row.percent) && row.percent >= 0 && row.percent <= 100);
}
export function validAudience(value, games = true) {
  return value && ['age', 'gender', ...(games ? ['games'] : [])].every(key => validAudienceDimension(value[key]));
}
export async function getAdminEventAudience(client, eventId) {
  const result = await client.get(`${adminEventPath(eventId)}/audience`, { auth: true });
  const invalid = () => new Error('Resposta do perfil do público inválida.');
  if (result?.eventId !== eventId) throw invalid();
  return Object.fromEntries(audienceKeys.map(key => {
    const dimension = result.audience?.[key];
    if (!validAudienceDimension(dimension)) throw invalid();
    const { available, denominator } = dimension;
    if (!available) {
      if (denominator !== null) throw invalid();
      return [key, { available, denominator, reason: dimension.reason }];
    }
    if (!Number.isSafeInteger(denominator) || denominator <= 0 ||
        dimension.items.some(item => item.count > denominator)) throw invalid();
    return [key, { available, denominator, items: dimension.items.map(({ category, label, count, percent }) =>
      ({ category, label, count, percent })) }];
  }));
}
export function validComment(row) {
  return row && typeof row.comment === 'string' &&
    row.comment.trim().length > 0 && [...row.comment].length <= 2000 && Number.isInteger(row.rating) && row.rating >= 1 && row.rating <= 5 &&
    typeof row.submittedAt === 'string' && Number.isFinite(Date.parse(row.submittedAt));
}
export function validComments(value) {
  return Array.isArray(value) && value.length <= 3 && value.every(validComment);
}
