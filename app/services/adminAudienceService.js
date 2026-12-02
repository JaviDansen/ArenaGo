export function validAudienceDimension(value) {
  if (value?.available === false) return ['NO_HISTORY', 'INSUFFICIENT_SAMPLE', 'INCOMPATIBLE_VERSION'].includes(value.reason);
  return value?.available === true && Array.isArray(value.items) && value.items.length > 0 && value.items.every(row =>
    typeof row.category === 'string' && typeof row.label === 'string' && Number.isSafeInteger(row.count) && row.count >= 0 &&
    Number.isFinite(row.percent) && row.percent >= 0 && row.percent <= 100);
}
export function validAudience(value, games = true) {
  return value && ['age', 'gender', ...(games ? ['games'] : [])].every(key => validAudienceDimension(value[key]));
}
export function validComments(value) {
  return Array.isArray(value) && value.length <= 3 && value.every(row => typeof row.comment === 'string' &&
    row.comment.trim().length > 0 && [...row.comment].length <= 2000 && Number.isInteger(row.rating) && row.rating >= 1 && row.rating <= 5 &&
    typeof row.submittedAt === 'string' && Number.isFinite(Date.parse(row.submittedAt)));
}
