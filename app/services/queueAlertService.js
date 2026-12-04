export function defaultVibrate() {
  try {
    const rn = require('react-native');
    rn?.Vibration?.vibrate?.(500);
  } catch {
    // Falha silenciosa caso o dispositivo não suporte vibração
  }
}

/** Limite de ocorrências lembradas: a deduplicação nunca cresce sem limite (PARTICIPANTE-02, §6). */
export const CALL_ALERT_MEMORY_LIMIT = 200;

/**
 * Memória de alertas de chamada. Sem React e sem módulos nativos: pode ser compartilhada por todas as
 * telas e pelas notificações (polling, push em primeiro plano, retomada), para que a mesma ocorrência
 * nunca vibre duas vezes ao trocar de tela. Conjuntos com ordem de inserção e despejo do mais antigo.
 */
export function createCallAlertMemory({ limit = CALL_ALERT_MEMORY_LIMIT } = {}) {
  const max = Number.isSafeInteger(limit) && limit > 0 ? limit : CALL_ALERT_MEMORY_LIMIT;
  const alerted = new Set();
  const initialized = new Set();
  const remember = (set, key) => {
    set.delete(key);
    set.add(key);
    while (set.size > max) set.delete(set.values().next().value);
  };
  return {
    hasAlerted: (key) => alerted.has(key),
    markAlerted: (key) => remember(alerted, key),
    isInitialized: (key) => initialized.has(key),
    markInitialized: (key) => remember(initialized, key),
    /** Logout/troca de conta: nenhum contexto anterior sobrevive. */
    clear() { alerted.clear(); initialized.clear(); },
    get size() { return alerted.size + initialized.size; },
  };
}

/** Instância única do aplicativo (telas, contexto de participação e notificações). */
export const sharedCallAlertMemory = createCallAlertMemory();

/**
 * Identidade de uma ocorrência: SOMENTE identificadores oficiais (`serviceSessionId` da chamada para a
 * estação, `callId` da chamada externa), nunca nome de estação, posição ou experiência. O escopo inclui
 * conta, sessão (quando conhecida), epoch local e participação.
 */
export function callAlertKey(identity, participationId, occurrence) {
  if (!identity?.userId || identity.epoch === null || identity.epoch === undefined || !participationId) return null;
  if (!occurrence || !['station', 'external'].includes(occurrence.kind) || typeof occurrence.id !== 'string'
      || !occurrence.id) return null;
  return `${identity.userId}:${identity.sessionId ?? '-'}:${identity.epoch}:${participationId}:${occurrence.kind}:${occurrence.id}`;
}

const participationKey = (identity, participationId) =>
  `${identity.userId}:${identity.sessionId ?? '-'}:${identity.epoch}:${participationId}`;

/**
 * Núcleo comum das chamadas externa e interna. Vibra no máximo uma vez por ocorrência; carga inicial,
 * retomada e segundo plano registram a ocorrência sem vibrar (política aprovada contra vibração
 * retroativa). O aviso visual da chamada vigente nunca depende deste retorno.
 */
export function createCallAlertCoordinator({
  memory = createCallAlertMemory(),
  vibrate = defaultVibrate,
  isAppActive = () => true,
} = {}) {
  function observe({ identity, participationId, occurrence, isInitial = false, isResuming = false,
    suppressVibration = false }) {
    if (!identity?.userId || identity.epoch === null || identity.epoch === undefined || !participationId) return false;
    const partKey = participationKey(identity, participationId);
    if (!occurrence) {
      if (isInitial) memory.markInitialized(partKey);
      return false;
    }
    const key = callAlertKey(identity, participationId, occurrence);
    if (!key) return false;
    const active = typeof isAppActive === 'function' ? isAppActive() : true;
    if (!active || isInitial || isResuming || suppressVibration || !memory.isInitialized(partKey)) {
      memory.markInitialized(partKey);
      memory.markAlerted(key);
      return false;
    }
    if (memory.hasAlerted(key)) return false;
    memory.markAlerted(key);
    try {
      vibrate();
    } catch {
      // Aviso visual preservado mesmo se vibração falhar
    }
    return true;
  }
  return { observe, memory };
}

/**
 * Gerenciador de alertas locais para novas chamadas na fila da Arena.
 * Garante uma única vibração por nova chamada, sem repetições periódicas,
 * sem vibração em segundo plano, sem vibração retroativa ao retomar do segundo plano
 * e com isolamento estrito por usuário, sessão e participação.
 * PARTICIPANTE-02: `memory` compartilhada evita nova vibração da mesma ocorrência ao trocar de tela.
 */
export function createQueueAlertManager({
  getIdentity,
  vibrate = defaultVibrate,
  isAppActive = () => true,
  memory = createCallAlertMemory(),
} = {}) {
  const core = createCallAlertCoordinator({ memory, vibrate, isAppActive });
  const identityNow = () => (typeof getIdentity === 'function' ? getIdentity() : null);

  function checkAndAlert({
    queueEntry,
    participationId,
    isInitial = false,
    isResuming = false,
    suppressVibration = false,
  }) {
    const identity = identityNow();
    const called = queueEntry?.status === 'called' && typeof queueEntry.serviceSessionId === 'string'
      && queueEntry.serviceSessionId;
    return core.observe({ identity, participationId, isInitial, isResuming, suppressVibration,
      occurrence: called ? { kind: 'station', id: queueEntry.serviceSessionId } : null });
  }

  return {
    checkAndAlert,
    reset() { memory.clear(); },
    hasAlerted(callKey) { return memory.hasAlerted(callKey); },
  };
}

/**
 * Chamada externa (fila de entrada): observa os snapshots oficiais da participação. Somente
 * `externalEntryCall.status === 'pending'` com `callId` oficial; o recebimento não equivale à
 * confirmação de entrada pelo Staff.
 */
export function createExternalCallAlertObserver({ memory = sharedCallAlertMemory, vibrate = defaultVibrate,
  isAppActive = () => true } = {}) {
  const core = createCallAlertCoordinator({ memory, vibrate, isAppActive });
  let resuming = false;
  const seen = new Set();
  return {
    observeSnapshot(snapshot) {
      if (!snapshot || snapshot.status !== 'ready' || !snapshot.userId || snapshot.epoch === null
          || snapshot.epoch === undefined) return false;
      const participation = snapshot.participation;
      if (!participation?.id) return false;
      const identity = { userId: snapshot.userId, epoch: snapshot.epoch, sessionId: snapshot.sessionId ?? null };
      const call = participation.status === 'waiting' && participation.externalEntryCall?.status === 'pending'
        && participation.externalEntryCall.participationId === participation.id
        ? participation.externalEntryCall : null;
      const scope = participationKey(identity, participation.id);
      const isInitial = !seen.has(scope);
      seen.add(scope);
      if (seen.size > CALL_ALERT_MEMORY_LIMIT) seen.delete(seen.values().next().value);
      const isResuming = resuming;
      resuming = false;
      return core.observe({ identity, participationId: participation.id, isInitial, isResuming,
        occurrence: call ? { kind: 'external', id: call.callId } : null });
    },
    /** Saída para segundo plano: a próxima leitura não vibra retroativamente. */
    markResuming() { resuming = true; },
    reset() { seen.clear(); resuming = false; },
  };
}
