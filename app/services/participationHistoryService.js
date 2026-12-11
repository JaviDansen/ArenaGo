/** Leitura do histórico real do ArenaGo. Não cria ou altera participações. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS = new Set(['waiting', 'active', 'finished', 'canceled']);

function validInstant(value) {
  return value === null || (typeof value === 'string' && Number.isFinite(Date.parse(value)));
}

export function validateHistoryItem(item) {
  return Boolean(
    item && typeof item === 'object' && !Array.isArray(item)
    && UUID.test(item.participationId)
    && item.event && UUID.test(item.event.id)
    && typeof item.event.name === 'string'
    && item.event.name.trim().length > 0
    && STATUS.has(item.status)
    && typeof item.joinedAt === 'string' && validInstant(item.joinedAt)
    && validInstant(item.arenaEnteredAt)
    && validInstant(item.finishedAt)
    && Number.isSafeInteger(item.completedServicesCount)
    && item.completedServicesCount >= 0
    && item.evaluation && typeof item.evaluation.eligible === 'boolean'
    && typeof item.evaluation.submitted === 'boolean'
    && typeof item.evaluation.pending === 'boolean'
  );
}

export function parseHistoryResponse(body) {
  if (!body || !Array.isArray(body.items)
      || !(body.nextCursor === null || (typeof body.nextCursor === 'string' && body.nextCursor.length > 0))
      || !body.items.every(validateHistoryItem)) {
    throw new Error('O servidor retornou um histórico de participações inválido.');
  }
  const seen = new Set();
  const items = body.items.filter(item => {
    if (seen.has(item.participationId)) return false;
    seen.add(item.participationId);
    return true;
  });
  return { items, nextCursor: body.nextCursor };
}

export function mergeHistoryItems(previous, incoming) {
  const unique = new Map();
  for (const item of [...previous, ...incoming]) {
    if (!unique.has(item.participationId)) unique.set(item.participationId, item);
  }
  return Array.from(unique.values());
}

export function toParticipationCardItem(item) {
  return {
    ...item,
    id: item.participationId,
    enteredAt: item.arenaEnteredAt ?? item.joinedAt,
    exitedAt: item.finishedAt,
  };
}

export async function fetchParticipationHistory(client, {
  limit = 20, cursor = null, timeoutMs, deadlineMs, signal, isRequestCurrent, completedOnly = false,
} = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new Error('Limite do histórico inválido.');
  }
  const query = `?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}${completedOnly ? '&completedOnly=true' : ''}`;
  return parseHistoryResponse(await client.get(`/participations/history${query}`, {
    auth: true, ...(timeoutMs === undefined ? {} : { timeoutMs }),
    ...(deadlineMs === undefined ? {} : { deadlineMs }),
    ...(signal === undefined ? {} : { signal }),
    ...(isRequestCurrent === undefined ? {} : { isRequestCurrent }),
  }));
}

/** Nome oficial da participação corrente, sem cache entre contas/sessões/eventos. */
export async function fetchCurrentArenaEventName(client, participationId, eventId, { isCurrent = () => true } = {}) {
  if (!UUID.test(participationId) || !UUID.test(eventId)) throw new Error('Identidade da participação inválida.');
  let cursor = null;
  const seen = new Set();
  do {
    if (!isCurrent()) return null;
    const page = await fetchParticipationHistory(client, { limit: 50, cursor });
    if (!isCurrent()) return null;
    const item = page.items.find(value => value.participationId === participationId);
    if (item) {
      if (item.event.id !== eventId || item.status !== 'active') throw new Error('Evento da participação não confirmado.');
      return item.event.name;
    }
    cursor = page.nextCursor;
    if (cursor && seen.has(cursor)) throw new Error('Cursor de histórico repetido.');
    if (cursor) seen.add(cursor);
  } while (cursor);
  throw new Error('Nome do evento indisponível.');
}

/** Só devolve o item real quando ambas as leituras confirmam avaliação pendente. */
export async function fetchPendingEvaluationHistoryItem(client, participationId, { isCurrent = () => true } = {}) {
  if (!UUID.test(participationId)) throw new Error('Identificador de participação inválido.');
  if (!isCurrent()) return null;
  const eligibility = await client.get(`/participations/${participationId}/evaluation-eligibility`, { auth: true });
  if (!isCurrent()) return null;
  if (eligibility?.participationId !== participationId || typeof eligibility.eligible !== 'boolean'
      || typeof eligibility.submitted !== 'boolean' || typeof eligibility.pending !== 'boolean') {
    throw new Error('O servidor retornou uma elegibilidade inválida.');
  }
  if (!eligibility.eligible || eligibility.submitted || !eligibility.pending) return null;

  let cursor = null;
  const seenCursors = new Set();
  do {
    if (!isCurrent()) return null;
    const page = await fetchParticipationHistory(client, { limit: 50, cursor });
    if (!isCurrent()) return null;
    const item = page.items.find(entry => entry.participationId === participationId);
    if (item) {
      return item.status === 'finished' && item.evaluation.eligible
        && item.evaluation.pending && !item.evaluation.submitted ? item : null;
    }
    cursor = page.nextCursor;
    if (cursor && seenCursors.has(cursor)) throw new Error('O servidor retornou um cursor de histórico repetido.');
    if (cursor) seenCursors.add(cursor);
  } while (cursor);
  return null;
}

/** Retomada C-04/D09: pendências antigas não substituem a finalização indicada. */
export async function fetchReturnEvaluationHistoryItem(client, returned, { isCurrent = () => true } = {}) {
  const recent = returned?.recentFinalization;
  if (recent === null) return null;
  if (!recent || !UUID.test(recent.participationId) || !UUID.test(recent.eventId)
      || typeof recent.finishedAt !== 'string' || !validInstant(recent.finishedAt)
      || !['admin_immediate', 'admin_controlled_external_wait_closed',
        'automatic_operational_deadline', 'automatic_admin_deadline'].includes(recent.finishReason)
      || !Array.isArray(returned.pendingEvaluationParticipationIds)) {
    throw new Error('O servidor retornou uma finalização recente inválida.');
  }
  if (!returned.pendingEvaluationParticipationIds.includes(recent.participationId)) return null;
  const item = await fetchPendingEvaluationHistoryItem(client, recent.participationId, { isCurrent });
  if (!item || !isCurrent()) return null;
  if (item.event.id !== recent.eventId || item.finishedAt !== recent.finishedAt
      || item.finishReason !== recent.finishReason || item.completedServicesCount < 1) {
    throw new Error('O histórico não confirmou a finalização recente.');
  }
  // pending é calculado pelo relógio do backend; não arbitrar prazo no aparelho.
  return item;
}

export async function fetchParticipationEvaluation(client, participationId) {
  if (!UUID.test(participationId)) throw new Error('Identificador de participação inválido.');
  const body = await client.get(`/participations/${participationId}/evaluation`, { auth: true });
  const evaluation = body?.evaluation;
  if (!evaluation || evaluation.participationId !== participationId || !UUID.test(evaluation.id)
      || !Number.isInteger(evaluation.rating) || evaluation.rating < 1 || evaluation.rating > 5
      || !(evaluation.comment === null || typeof evaluation.comment === 'string')) {
    throw new Error('O servidor retornou uma avaliação inválida.');
  }
  return evaluation;
}

export async function fetchCompletedExperiences(client, participationId) {
  if (!UUID.test(participationId)) throw new Error('Identificador de participação inválido.');
  const body = await client.get(`/participations/${participationId}/completed-experiences`, { auth: true });
  const seen = new Set();
  if (body?.participationId !== participationId || !Array.isArray(body.items)) throw new Error('Atendimentos inválidos.');
  for (const item of body.items) {
    if (!UUID.test(item?.id) || seen.has(item.id) || !UUID.test(item.experienceId) || !UUID.test(item.stationId)
      || typeof item.experienceName !== 'string' || !item.experienceName.trim()
      || typeof item.stationLabel !== 'string' || !item.stationLabel.trim()
      || typeof item.calledAt !== 'string' || typeof item.completedAt !== 'string'
      || !validInstant(item.calledAt) || !validInstant(item.completedAt)) throw new Error('Atendimentos inválidos.');
    seen.add(item.id);
  }
  return body.items;
}

export async function fetchParticipationHistoryItem(client, participationId, { isCurrent = () => true } = {}) {
  if (!UUID.test(participationId)) throw new Error('Identificador de participação inválido.');
  let cursor = null;
  const seen = new Set();
  do {
    if (!isCurrent()) return null;
    const page = await fetchParticipationHistory(client, { limit: 50, cursor });
    if (!isCurrent()) return null;
    const item = page.items.find(value => value.participationId === participationId);
    if (item) return item;
    cursor = page.nextCursor;
    if (cursor && seen.has(cursor)) throw new Error('Cursor de histórico repetido.');
    if (cursor) seen.add(cursor);
  } while (cursor);
  throw new Error('Participação indisponível nesta conta.');
}
