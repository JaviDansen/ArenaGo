/** Operações de participante na fila interna; nunca altera a participação localmente. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (value) => typeof value === 'string' && UUID.test(value);
const invalid = (message) => new Error(message);

/** PARTICIPANTE-02: contagem opcional de atendimentos concluídos. Ausente (backend anterior) → null, nunca zero. */
function optionalCount(value, message) {
  if (value === undefined) return null;
  if (!Number.isSafeInteger(value) || value < 0) throw invalid(message);
  return value;
}

/**
 * Estações oficiais da experiência. `available` é disponibilidade configurada, não "livre agora".
 * `stations` ausente (backend anterior) → null; IDs de estação devem ser únicos em todo o catálogo.
 */
function parseStations(value, stationIds) {
  if (value === undefined) return null;
  if (!Array.isArray(value)) throw invalid('O servidor retornou estações inválidas.');
  return value.map((station) => {
    if (!isUuid(station?.id) || stationIds.has(station.id) || typeof station.label !== 'string' || !station.label.trim()
        || typeof station.available !== 'boolean') {
      throw invalid('O servidor retornou estações inválidas.');
    }
    stationIds.add(station.id);
    return { id: station.id, label: station.label, available: station.available,
      completedCount: optionalCount(station.completedCount, 'O servidor retornou estações inválidas.') };
  });
}

export function parseArenaExperiences(body, eventId) {
  if (!isUuid(eventId) || body?.eventId !== eventId || !Array.isArray(body.experiences)
      || typeof body.acceptingNewQueueEntries !== 'boolean') {
    throw invalid('O servidor retornou uma lista de experiências inválida.');
  }
  let observedAt = null;
  if (body.observedAt !== undefined) {
    if (typeof body.observedAt !== 'string' || !Number.isFinite(Date.parse(body.observedAt))) {
      throw invalid('O servidor retornou uma lista de experiências inválida.');
    }
    observedAt = body.observedAt;
  }
  const ids = new Set();
  const stationIds = new Set();
  const experiences = body.experiences.map((item) => {
    if (!isUuid(item?.id) || ids.has(item.id) || typeof item.name !== 'string' || !item.name.trim()
        || !Number.isSafeInteger(item.waitingCount) || item.waitingCount < 0
        || typeof item.acceptingNewQueueEntries !== 'boolean') {
      throw invalid('O servidor retornou experiências inválidas.');
    }
    ids.add(item.id);
    const stations = parseStations(item.stations, stationIds);
    let completedCount = optionalCount(item.completedCount, 'O servidor retornou experiências inválidas.');
    // Totais só são exibidos quando coerentes: experiência = soma das estações (todas com contagem).
    // Divergência ou estação sem contagem → métricas daquela experiência ocultas, sem fabricar valor.
    let stationsForDisplay = stations;
    if (completedCount !== null || stations?.some((s) => s.completedCount !== null)) {
      const coherent = stations !== null && completedCount !== null
        && stations.every((s) => s.completedCount !== null)
        && stations.reduce((sum, s) => sum + s.completedCount, 0) === completedCount;
      if (!coherent) {
        completedCount = null;
        stationsForDisplay = stations?.map((s) => ({ ...s, completedCount: null })) ?? null;
      }
    }
    return { id: item.id, name: item.name, iconKey: typeof item.iconKey === 'string' ? item.iconKey : null, waitingCount: item.waitingCount,
      acceptingNewQueueEntries: item.acceptingNewQueueEntries, completedCount, stations: stationsForDisplay,
      personalCompletedCount: optionalCount(item.personalCompletedCount, 'O servidor retornou experiências inválidas.') };
  });
  return { acceptingNewQueueEntries: body.acceptingNewQueueEntries, observedAt, experiences };
}

export function parseArenaQueue(body, participationId) {
  if (!isUuid(participationId) || body?.participationId !== participationId
      || !Object.prototype.hasOwnProperty.call(body, 'currentQueueEntry')) {
    throw invalid('O servidor retornou um estado de fila inválido.');
  }
  const entry = body.currentQueueEntry;
  if (entry === null) return null;
  if (!isUuid(entry?.id) || !isUuid(entry.experienceId)
      || typeof entry.experienceName !== 'string' || !entry.experienceName.trim()
      || !['waiting', 'called'].includes(entry.status)
      || (entry.status === 'waiting' && (!Number.isSafeInteger(entry.position) || entry.position < 1))
      || (entry.status === 'called' && (!entry.serviceSession
        || !isUuid(entry.serviceSession.id) || entry.serviceSession.status !== 'pending'
        || !isUuid(entry.serviceSession.station?.id)
        || typeof entry.serviceSession.station.label !== 'string'))) {
    throw invalid('O servidor retornou uma entrada de fila inválida.');
  }
  return { id: entry.id, experienceId: entry.experienceId,
    experienceName: entry.experienceName, status: entry.status,
    position: entry.status === 'waiting' ? entry.position : null,
    stationLabel: entry.status === 'called' ? entry.serviceSession.station.label : null,
    stationId: entry.status === 'called' ? entry.serviceSession.station.id : null,
    serviceSessionId: entry.status === 'called' ? entry.serviceSession.id : null };
}

function optionalInstant(value, message) {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw invalid(message);
  return value;
}

/** Resultados oficiais, sem inferir causas a partir da entrada vigente. */
export function parseRecentQueueResults(value, currentEntry) {
  if (value === undefined) return null; // Compatibilidade com a API anterior à extensão.
  if (!Array.isArray(value) || value.length > 20) throw invalid('O servidor retornou resultados da fila inválidos.');
  const ids = new Set();
  let hasRequeue = false;
  return value.map(item => {
    if (!isUuid(item?.queueEntryId) || ids.has(item.queueEntryId) || item.queueEntryId === currentEntry?.id
      || !isUuid(item.experienceId) || typeof item.experienceName !== 'string' || !item.experienceName.trim()
      || !['completed', 'absent', 'staff_removed'].includes(item.kind)
      || (item.kind === 'completed' ? typeof item.stationLabel !== 'string' || !item.stationLabel.trim() : item.stationLabel !== null)
      || (item.requeuedEntryId !== null && (hasRequeue || item.kind !== 'absent' || !isUuid(item.requeuedEntryId)
        || currentEntry?.id !== item.requeuedEntryId || currentEntry.status !== 'waiting'
        || currentEntry.experienceId !== item.experienceId))) {
      throw invalid('O servidor retornou resultados da fila inválidos.');
    }
    ids.add(item.queueEntryId);
    if (item.requeuedEntryId !== null) hasRequeue = true;
    const { queueEntryId, experienceId, experienceName, kind, stationLabel, requeuedEntryId } = item;
    return { queueEntryId, experienceId, experienceName, kind, stationLabel, requeuedEntryId };
  });
}

/**
 * Catálogo e fila são lidos em paralelo, cada um com seu próprio instante oficial. `confirmedAt` é o
 * MAIS ANTIGO dos dois: só ele comprova a atualidade do conjunto exibido. Sem os dois instantes → null,
 * para nunca apresentar o horário do catálogo como prova da fila (PARTICIPANTE-02, §3).
 */
export async function fetchArenaState(client, { participationId, eventId }) {
  if (!isUuid(participationId) || !isUuid(eventId)) throw invalid('Participação ou evento inválido.');
  const [catalog, queue] = await Promise.all([
    client.get(`/events/${eventId}/experiences`, { auth: true }),
    client.get(`/participations/${participationId}/queue`, { auth: true }),
  ]);
  const parsedCatalog = parseArenaExperiences(catalog, eventId);
  const currentQueueEntry = parseArenaQueue(queue, participationId);
  const recentResults = parseRecentQueueResults(queue.recentResults, currentQueueEntry);
  const queueObservedAt = optionalInstant(queue.observedAt, 'O servidor retornou um estado de fila inválido.');
  const confirmedAt = parsedCatalog.observedAt && queueObservedAt
    ? (Date.parse(parsedCatalog.observedAt) <= Date.parse(queueObservedAt) ? parsedCatalog.observedAt : queueObservedAt)
    : null;
  return { ...parsedCatalog, currentQueueEntry, confirmedAt, recentResults };
}

export function describeArenaError(error) {
  if (error?.isTimeout || error?.isNetworkError) return 'Conexão instável. Atualize para conferir o estado real da fila.';
  if (error?.status === 401 || error?.status === 403) return 'Sua sessão não permite a operação. Entre novamente.';
  if (error?.code === 'EVENT_REGISTRATION_CLOSED' || error?.code === 'EXPERIENCE_QUEUE_CLOSED')
    return 'A entrada nesta fila está encerrada.';
  if (error?.code === 'ALREADY_IN_INTERNAL_QUEUE') return 'Você já está em uma fila. Atualize o estado.';
  if (error?.code === 'PARTICIPATION_NOT_ACTIVE') return 'Sua participação não está mais ativa. Atualize a Arena.';
  if (error?.code === 'IDEMPOTENCY_KEY_REUSED') return 'A tentativa não pode ser repetida com outra intenção. Consulte o suporte.';
  if (error?.code === 'EVENT_OPERATION_ENDED') return 'O período de operação do evento terminou.';
  if (error?.code === 'IDEMPOTENCY_IN_PROGRESS') return 'A solicitação anterior ainda está em processamento. Confira em instantes.';
  return 'Não foi possível concluir a operação. Atualize para verificar o estado.';
}

/** Feedback neutro: a entrada sumiu, mas nada comprova que foi pela retirada (conclusão, ausência, remoção…). */
export const QUEUE_LEFT_NEUTRAL_MESSAGE = 'Você não está mais nesta fila.';
export const QUEUE_WITHDRAWN_MESSAGE = 'Você saiu da fila e continua na Arena. Quando quiser, entre em outra fila.';

/** Respostas da retirada que encerram a intenção sem que a retirada tenha ocorrido. */
const WITHDRAWAL_REJECTED = new Set(['QUEUE_ENTRY_NOT_CURRENT', 'PARTICIPATION_NOT_ACTIVE', 'EVENT_OPERATION_ENDED',
  'RESOURCE_NOT_FOUND', 'IDEMPOTENCY_REQUEST_CONFLICT']);

/** Somente o corpo oficial (ou seu replay idempotente) comprova a retirada daquela entrada exata. */
function isOfficialWithdrawal(body, participationId, queueEntryId, experienceId) {
  return Boolean(body) && body.participationId === participationId && body.queueEntryId === queueEntryId
    && body.experienceId === experienceId && body.status === 'closed'
    && typeof body.closedAt === 'string' && Number.isFinite(Date.parse(body.closedAt));
}

/** Armazenamento volátil usado apenas quando nenhum armazenamento persistente foi injetado (testes). */
function createVolatileIntentStorage() {
  const values = new Map();
  return {
    async get(userId) { return values.get(userId) ?? null; },
    async set(intent) { values.set(intent.userId, { ...intent }); },
    async clear(userId, expectedKey) { if (values.get(userId)?.key === expectedKey) values.delete(userId); },
  };
}

/**
 * Coordena intenção persistida antes de POST, validação de estado antes do POST e reconciliação
 * por GET depois dele. Se a resposta for incerta, preserva a mesma chave para um retry seguro.
 * A storage é sempre por userId (nunca tokens). A validação de titularidade é do backend.
 *
 * PARTICIPANTE-02 (Bloco B): ingresso e retirada compartilham uma única operação em voo (exclusão
 * mútua). Os resultados distinguem `state` (relido oficialmente após a operação; null se a releitura
 * falhou) de `lastKnown` (estado anterior, nunca apresentado como confirmado depois da operação).
 */
export function createArenaQueueCoordinator({ client, storage, withdrawalStorage, createKey, isCurrent = () => true }) {
  let flight = null;
  const withdrawals = withdrawalStorage ?? createVolatileIntentStorage();
  const requireContext = (c) => {
    if (!isUuid(c?.userId) || !isUuid(c?.eventId) || !isUuid(c?.participationId))
      throw invalid('Contexto de participação inválido.');
  };
  const alive = () => { if (!isCurrent()) throw invalid('A sessão foi alterada. Atualize a Arena.'); };
  const busy = () => Promise.resolve({ kind: 'busy', state: null, lastKnown: null });
  function track(kind, target, pending) {
    flight = { kind, target, promise: pending };
    return pending.finally(() => { if (flight?.promise === pending) flight = null; });
  }

  async function read(context) {
    requireContext(context);
    alive();
    const state = await fetchArenaState(client, context);
    alive();
    let intent = await storage.get(context.userId);
    alive();
    if (intent && (!isUuid(intent.participationId) || !isUuid(intent.experienceId)
      || !isUuid(intent.key) || intent.userId !== context.userId)) {
      throw invalid('Existe uma intenção de fila local inválida. Não crie outra entrada.');
    }
    if (state.currentQueueEntry && intent?.participationId === context.participationId
        && intent.experienceId === state.currentQueueEntry.experienceId) {
      await storage.clear(context.userId, intent.key);
      alive();
      intent = null;
    }
    let withdrawal = await withdrawals.get(context.userId);
    alive();
    if (withdrawal && (!isUuid(withdrawal.participationId) || !isUuid(withdrawal.queueEntryId)
      || !isUuid(withdrawal.key) || withdrawal.userId !== context.userId)) {
      throw invalid('Existe uma saída de fila local inválida. Atualize antes de qualquer operação.');
    }
    let withdrawalOutcome = null;
    // A intenção só vale para a entrada exata. Entrada que deixou de ser a corrente (ou intenção de outra
    // participação desta conta) encerra a intenção SEM afirmar sucesso: a causa pode ser conclusão,
    // ausência, remoção, encerramento ou a própria retirada.
    if (withdrawal && (withdrawal.participationId !== context.participationId
        || state.currentQueueEntry?.id !== withdrawal.queueEntryId)) {
      await withdrawals.clear(context.userId, withdrawal.key);
      alive();
      if (withdrawal.participationId === context.participationId) withdrawalOutcome = 'entry_gone';
      withdrawal = null;
    }
    return { ...state, pendingIntent: intent, pendingWithdrawal: withdrawal, withdrawalOutcome };
  }

  function join(context, experienceId) {
    if (flight) return flight.kind === 'join' && flight.target === experienceId ? flight.promise : busy();
    const pending = (async () => {
      requireContext(context);
      if (!isUuid(experienceId)) throw invalid('Experiência inválida.');
      const before = await read(context);
      if (before.currentQueueEntry) return { kind: 'already', state: before };
      // Retirada com resultado desconhecido bloqueia qualquer ingresso até ser conferida.
      if (before.pendingWithdrawal) return { kind: 'pending_withdrawal', state: before };
      const currentIntent = before.pendingIntent;
      if (currentIntent && (currentIntent.participationId !== context.participationId
          || currentIntent.experienceId !== experienceId)) {
        return { kind: 'pending_other', state: before };
      }
      const choice = before.experiences.find((x) => x.id === experienceId);
      if (!choice) throw invalid('Experiência não disponível neste evento.');
      if (!before.acceptingNewQueueEntries || !choice.acceptingNewQueueEntries) {
        return { kind: 'closed', state: before };
      }
      let intent = currentIntent;
      if (!intent) {
        const key = createKey();
        if (!isUuid(key)) throw invalid('Não foi possível criar uma chave de operação segura.');
        intent = { userId: context.userId, participationId: context.participationId,
          experienceId, key };
        alive();
        await storage.set(intent); // Persistir ANTES da chamada de rede.
      }
      alive();
      let apiError = null;
      try {
        await client.post(`/participations/${context.participationId}/queue-entries`,
          { experienceId }, { auth: true, headers: { 'Idempotency-Key': intent.key },
            outcomeUnknownOnNetworkError: true });
      } catch (error) { apiError = error; }
      // Uma resposta 2xx sem formato esperado não significa falha: sempre confirmar por GET.
      let after = null;
      try { after = await read(context); }
      catch (readError) {
        if (!apiError) apiError = readError;
      }
      alive();
      if (after?.currentQueueEntry?.experienceId === experienceId) {
        return { kind: 'confirmed', state: after };
      }
      // PARTICIPANTE-02 (§3): sem releitura oficial, `state` é null; `before` nunca volta como confirmado.
      return { kind: 'unconfirmed', state: after, lastKnown: { ...before, pendingIntent: intent },
        message: apiError ? describeArenaError(apiError) :
          'Não foi possível confirmar a entrada. Confira o estado antes de tentar novamente.' };
    })();
    return track('join', experienceId, pending);
  }

  /**
   * C-15: retirada voluntária da entrada corrente EXATA, iniciada só por ação explícita. Nunca é
   * repetida automaticamente; um resultado desconhecido mantém a intenção e a chave para a recuperação.
   */
  function withdraw(context, queueEntryId) {
    if (flight) return flight.kind === 'withdraw' && flight.target === queueEntryId ? flight.promise : busy();
    const pending = (async () => {
      requireContext(context);
      if (!isUuid(queueEntryId)) throw invalid('Entrada de fila inválida.');
      const before = await read(context);
      if (before.pendingIntent) return { kind: 'pending_join', state: before };
      if (before.currentQueueEntry?.id !== queueEntryId) {
        // Outra entrada (ou nenhuma) é a corrente: nada é enviado e a entrada nova é preservada.
        return { kind: 'entry_gone', state: before };
      }
      let intent = before.pendingWithdrawal;
      if (!intent) {
        const key = createKey();
        if (!isUuid(key)) throw invalid('Não foi possível criar uma chave de operação segura.');
        intent = { userId: context.userId, participationId: context.participationId, queueEntryId, key };
        alive();
        await withdrawals.set(intent); // Persistir ANTES da chamada de rede.
      }
      alive();
      let body = null;
      let apiError = null;
      try {
        body = await client.post(`/participations/${context.participationId}/queue-entries/${queueEntryId}/withdraw`,
          undefined, { auth: true, headers: { 'Idempotency-Key': intent.key }, outcomeUnknownOnNetworkError: true });
      } catch (error) { apiError = error; }
      alive(); // Resposta de outra sessão/conta não é aplicada.
      const official = !apiError && isOfficialWithdrawal(body, context.participationId, queueEntryId, before.currentQueueEntry.experienceId);
      const rejected = Boolean(apiError) && WITHDRAWAL_REJECTED.has(apiError.code);
      if (official || rejected) {
        await withdrawals.clear(context.userId, intent.key);
        alive();
      }
      let after = null;
      try { after = await read(context); } catch { /* `state` null: estado anterior fica apenas como último conhecido. */ }
      alive();
      const lastKnown = { ...before, pendingWithdrawal: official || rejected ? null : intent };
      if (official) return { kind: 'withdrawn', state: after, lastKnown };
      const gone = after && after.currentQueueEntry?.id !== queueEntryId;
      if (rejected && apiError.code === 'QUEUE_ENTRY_NOT_CURRENT') return { kind: 'entry_gone', state: after, lastKnown };
      if (rejected) return { kind: 'rejected', state: after, lastKnown, message: describeArenaError(apiError) };
      if (gone) return { kind: 'entry_gone', state: after, lastKnown };
      return { kind: 'unconfirmed', state: after, lastKnown,
        message: apiError ? describeArenaError(apiError)
          : 'Não foi possível confirmar a saída da fila. Confira antes de tentar novamente; a mesma solicitação será reutilizada.' };
    })();
    return track('withdraw', queueEntryId, pending);
  }

  return { read, join, withdraw };
}
