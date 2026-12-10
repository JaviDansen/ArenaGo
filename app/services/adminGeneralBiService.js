import { validAudience, validAudienceDimension } from './adminAudienceService';
import { validBiDuration, validBiRanking, validBiRatings } from './adminBiService';

const root = '/admin/bi';
const count = value => Number.isSafeInteger(value) && value >= 0;
const date = /^\d{4}-\d{2}-\d{2}$/u;
const event = value => value && typeof value.id === 'string' && typeof value.name === 'string' &&
  typeof value.timezone === 'string' && date.test(value.startDate);
const eventMetrics = value => event(value) && count(value.arenaEntries) && count(value.completed) &&
  ((value.totalParticipations === undefined && value.uniqueParticipants === undefined) ||
    (count(value.totalParticipations) && count(value.uniqueParticipants) &&
      value.totalParticipations >= value.arenaEntries && value.uniqueParticipants <= value.totalParticipations)) &&
  validBiRatings(value.ratings) && validBiRanking(value.ranking) && value.ranking.length <= 3;
const eventDurations = event => (event.durationA === undefined && event.durationB === undefined) ||
  (validBiDuration(event.durationA) && validBiDuration(event.durationB));
const invalid = () => new Error('Resposta inválida do BI Geral.');
const audienceKeys = ['age','gender','education','games','marketKnowledge','marketInterest'];
const validAudienceDetails = value => value && audienceKeys.every(key => {
  const dimension = value[key];
  if (!validAudienceDimension(dimension)) return false;
  if (!dimension.available) return dimension.denominator === null;
  const { denominator, items } = dimension;
  return count(denominator) && denominator > 0 &&
    new Set(items.map(item => item.category)).size === items.length &&
    (key === 'games' || items.reduce((sum,item) => sum + item.count, 0) === denominator) &&
    items.every(item => item.count <= denominator &&
      Math.abs(item.percent - item.count * 100 / denominator) < 0.0001);
});

function validRankingBreakdown(item, events) {
  if (item.byEvent === undefined) return true;
  const ids = new Set(events.map(event => event.id));
  if (!Array.isArray(item.byEvent) || !item.byEvent.length ||
      !item.byEvent.every(row => row && ids.has(row.eventId) && count(row.completed)) ||
      new Set(item.byEvent.map(row => row.eventId)).size !== item.byEvent.length ||
      item.byEvent.reduce((sum,row) => sum + row.completed,0) !== item.completed) return false;
  return item.kind === 'template' ? item.eventId === null :
    item.kind === 'experience' && item.byEvent.length === 1 && item.byEvent[0].eventId === item.eventId;
}

export function validBiDate(value) {
  if (!date.test(value) || value.startsWith('0000')) return false;
  const instant = new Date(value + 'T00:00:00Z');
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0,10) === value;
}

export async function listGeneralBiEvents(client, period, search, offset, signal) {
  const query = Object.entries({ ...period, search, offset })
    .map(([key,value]) => key + '=' + encodeURIComponent(value)).join('&');
  const result = await client.get(root + '/events?' + query, { auth: true, signal });
  if (!Array.isArray(result?.items) || result.items.length > 30 || !result.items.every(event) ||
      !(result.nextOffset === null || result.nextOffset === offset + 30)) throw invalid();
  return result;
}

export async function getGeneralBi(client, request, signal) {
  const value = await client.post(root + '/report', request, { auth: true, signal });
  if (value?.mode !== request.mode || !Number.isFinite(Date.parse(value.observedAt)) ||
      !Array.isArray(value.events) || !value.events.every(eventMetrics) ||
      ['period','from','to'].some(key => value.period?.[key] !== request[key]) ||
      new Set(value.events.map(item => item.id)).size !== value.events.length ||
      (request.eventIds && (value.events.length !== request.eventIds.length ||
        value.events.some(item => !request.eventIds.includes(item.id))))) throw invalid();
  if (request.mode === 'overview' && (!count(value.arenaEntries) || !count(value.completed) ||
      !count(value.uniquePeople) || !validBiDuration(value.durationA) || !validBiDuration(value.durationB) ||
      !value.events.every(eventDurations) ||
      !validBiRanking(value.ranking) || !value.ranking.every(item => validRankingBreakdown(item,value.events)) ||
      !validBiRatings(value.ratings) || !validAudience(value.audience) ||
      (value.audienceDetails !== undefined && !validAudienceDetails(value.audienceDetails))))
    throw invalid();
  return value;
}

export async function getGeneralBiFile(client, report, format, signal) {
  const file = await client.post(root + '/export', { report, format }, { auth: true, signal });
  const mimeType = format === 'pdf' ? 'application/pdf' : 'text/csv';
  const name = new RegExp('^arenago-bi-' + report.mode + '-\\d{4}-\\d{2}-\\d{2}\\.' + format + '$', 'u');
  if (file?.mimeType !== mimeType || file.encoding !== 'base64' || !name.test(file.filename) ||
      typeof file.content !== 'string' || file.content.length === 0 || file.content.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/u.test(file.content)) throw invalid();
  return file;
}
