import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validId = value => typeof value === 'string' && UUID.test(value);

export function createParticipationActionStorage({ platformOS = Platform.OS, secureStore = SecureStore } = {}) {
  const web = new Map();
  let queue = Promise.resolve();
  const serialize = task => {
    const result = queue.then(task, task);
    queue = result.catch(() => {});
    return result;
  };
  const storageKey = (userId, kind) => {
    if (!validId(userId) || !['finish', 'cancel', 'evaluation', 'evaluation-edit'].includes(kind)) throw new Error('Intenção inválida.');
    return `arenago.participation.${kind}.intent.${userId.toLowerCase()}`;
  };
  const available = async () => {
    if (typeof secureStore.getItemAsync !== 'function' || typeof secureStore.setItemAsync !== 'function'
        || typeof secureStore.deleteItemAsync !== 'function'
        || (typeof secureStore.isAvailableAsync === 'function' && !await secureStore.isAvailableAsync())) {
      throw new Error('Armazenamento seguro indisponível. Operação bloqueada.');
    }
  };
  const validIntent = (intent, userId, kind) => intent?.userId === userId && intent.kind === kind
    && validId(intent.participationId) && validId(intent.key)
    && (kind === 'evaluation-edit' ? validId(intent.evaluationId) && validStoredEditPayload(intent.payload)
      : kind === 'finish' || kind === 'cancel' ? intent.payload === null : Number.isInteger(intent.payload?.rating)
      && intent.payload.rating >= 1 && intent.payload.rating <= 5
      && (intent.payload.comment === null || typeof intent.payload.comment === 'string'));
  async function read(userId, kind) {
    const key = storageKey(userId, kind);
    if (platformOS !== 'web') await available();
    const raw = platformOS === 'web' ? web.get(key) ?? null : await secureStore.getItemAsync(key);
    if (raw === null) return null;
    let intent;
    try { intent = JSON.parse(raw); } catch { throw new Error('Intenção armazenada inválida.'); }
    if (!validIntent(intent, userId, kind)) throw new Error('Intenção armazenada inválida.');
    return intent;
  }
  async function write(intent) {
    if (!validIntent(intent, intent?.userId, intent?.kind)) throw new Error('Intenção inválida.');
    const key = storageKey(intent.userId, intent.kind);
    if (platformOS === 'web') web.set(key, JSON.stringify(intent));
    else { await available(); await secureStore.setItemAsync(key, JSON.stringify(intent)); }
  }
  return {
    get(userId, kind) { return serialize(() => read(userId, kind)); },
    set(intent) { return serialize(() => write(intent)); },
    reserve(intent) { return serialize(async () => {
      const previous = await read(intent.userId, intent.kind);
      if (previous) return previous;
      await write(intent);
      return intent;
    }); },
    clear(userId, kind, expectedKey) {
      return serialize(async () => {
        const intent = await read(userId, kind);
        if (!intent || intent.key !== expectedKey) return;
        const key = storageKey(userId, kind);
        if (platformOS === 'web') web.delete(key);
        else await secureStore.deleteItemAsync(key);
      });
    },
  };
}

export const defaultParticipationActionStorage = createParticipationActionStorage();

const uncertain = error => Boolean(error?.outcomeUnknown || error?.isNetworkError || error?.code === 'IDEMPOTENCY_IN_PROGRESS'
  || [502, 504].includes(error?.status));
// Código emitido pela validação HTTP antes de chamar o escritor; um status genérico não é prova.
const rejectedBeforeWrite = error => !uncertain(error) && error?.status === 400 && error?.code === 'VALIDATION_ERROR';
const stale = () => new Error('A sessão mudou. Consulte novamente antes de continuar.');
const invalid = () => new Error('O servidor retornou uma resposta inválida. Consulte novamente antes de repetir.');

export function validEvaluationComment(comment) {
  if (comment === null) return true;
  if (typeof comment !== 'string' || comment.includes('\0')) return false;
  const characters = Array.from(comment);
  return characters.length <= 2000 && !characters.some(character => character.length === 1
    && character.charCodeAt(0) >= 0xd800 && character.charCodeAt(0) <= 0xdfff);
}

// Leitura compatível com intenções anteriores à R1, inclusive comentário rejeitável pelo DTO.
// Elas ainda podem receber rejeição definitiva e ter sua chave liberada com segurança.
function validStoredEditPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const keys = Object.keys(payload);
  return keys.length > 0 && keys.every(key => ['rating', 'comment'].includes(key))
    && (!Object.hasOwn(payload, 'rating') || Number.isInteger(payload.rating) && payload.rating >= 1 && payload.rating <= 5)
    && (!Object.hasOwn(payload, 'comment') || (payload.comment === null || typeof payload.comment === 'string')
      && Array.from(payload.comment ?? '').length <= 2000);
}

export function validEditPayload(payload) {
  return validStoredEditPayload(payload)
    && (!Object.hasOwn(payload, 'comment') || validEvaluationComment(payload.comment));
}

export function changedEvaluationPayload(evaluation, rating, comment) {
  const permissions = evaluation.permissions;
  const payload = {};
  if (permissions.canEditRating && rating !== evaluation.rating) payload.rating = rating;
  const original = evaluation.comment ?? '';
  if ((permissions.canEditComment || permissions.canAddFirstComment) && comment !== original) {
    // Como no DTO: só texto totalmente vazio vira null; conteúdo significativo não é aparado.
    const changed = comment.trim() === '' ? null : comment;
    if (changed !== evaluation.comment) payload.comment = changed;
  }
  return payload;
}

export function parseFinishedParticipation(body, participationId) {
  const value = body?.participation;
  if (value?.id !== participationId || !validId(value.eventId) || value.status !== 'finished'
      || value.finishReason !== 'voluntary' || !Number.isSafeInteger(value.completedServicesCount)
      || typeof value.evaluationEligibility?.eligible !== 'boolean'
      || typeof value.evaluationEligibility?.hasSubmitted !== 'boolean') throw invalid();
  return value;
}

export function parseSubmittedEvaluation(body, participationId) {
  const value = body?.evaluation;
  if (!validId(value?.id) || value.participationId !== participationId
      || !Number.isInteger(value.rating) || value.rating < 1 || value.rating > 5
      || !(value.comment === null || typeof value.comment === 'string')) throw invalid();
  return value;
}

export function describeParticipationActionError(error, kind) {
  if (error?.message === 'A sessão mudou. Consulte novamente antes de continuar.') return error.message;
  if (error?.code === 'EVALUATION_ALREADY_SUBMITTED') return 'Esta participação já foi avaliada. Atualize o histórico.';
  if (error?.code === 'EVALUATION_EDIT_WINDOW_CLOSED') return 'O prazo de edição terminou. Atualize a avaliação para conferir as opções disponíveis.';
  if (error?.code === 'COMMENT_ALREADY_ADDED') return 'O primeiro comentário já foi registrado. Atualize a avaliação.';
  if (error?.code === 'EVALUATION_NOT_ELIGIBLE' || error?.code === 'EVALUATION_SUBMISSION_EXPIRED') return 'Esta participação não está mais elegível para avaliação.';
  if (error?.code === 'PARTICIPATION_NOT_ACTIVE') return 'A participação já não está ativa. Atualize sua situação.';
  if (error?.status === 401 || error?.status === 403) return 'Sua sessão não permite esta operação. Entre novamente.';
  if (error?.status === 404) return 'Participação não encontrada nesta conta.';
  if (uncertain(error)) return `Não foi possível confirmar ${kind === 'finish' || kind === 'cancel' ? 'a saída' : 'o envio'}. Confira ou repita a mesma tentativa; nenhuma nova chave será criada.`;
  return error?.message || 'Operação não confirmada. Atualize e tente novamente.';
}

/** Persiste a chave antes do POST. Uma resposta incerta mantém a intenção para replay seguro. */
export function createParticipationActionCoordinator({ client, storage = defaultParticipationActionStorage,
  createKey = () => Crypto.randomUUID(), isCurrent = () => true }) {
  const check = () => { if (!isCurrent()) throw stale(); };
  async function intentFor(userId, kind, participationId, payload) {
    check();
    const intent = kind === 'evaluation' && !payload
      ? await storage.get(userId, kind)
      : await storage.reserve({ userId, kind, participationId, payload, key: createKey() });
    check();
    if (!intent) throw new Error('Não há avaliação pendente para conferir.');
    if (intent.participationId !== participationId) throw new Error('Há outra operação pendente nesta conta.');
    if (kind === 'evaluation' && !intent.payload) throw new Error('Não há avaliação pendente para conferir.');
    if (kind === 'evaluation' && payload && JSON.stringify(intent.payload) !== JSON.stringify(payload)) {
      throw new Error('Há um envio anterior pendente. Confira a tentativa anterior antes de mudar a avaliação.');
    }
    return intent;
  }
  async function readFinish(participationId) {
    const body = await client.get(`/participations/${participationId}`, { auth: true });
    if (body?.participation?.id !== participationId || !['finished', 'canceled'].includes(body.participation.status)) return null;
    return body.participation;
  }
  async function readEvaluation(participationId) {
    const body = await client.get(`/participations/${participationId}/evaluation`, { auth: true });
    return body?.evaluation ? parseSubmittedEvaluation(body, participationId) : null;
  }
  async function finish(userId, participationId) {
    if (!validId(userId) || !validId(participationId)) throw new Error('Participação inválida.');
    check();
    const previous = await storage.get(userId, 'finish');
    check();
    if (previous && previous.participationId !== participationId) {
      const terminal = await readFinish(previous.participationId);
      check();
      if (terminal) await storage.clear(userId, 'finish', previous.key);
    }
    const intent = await intentFor(userId, 'finish', participationId, null);
    try {
      check();
      const result = parseFinishedParticipation(await client.post(`/participations/${participationId}/finish`, {},
        { auth: true, headers: { 'Idempotency-Key': intent.key }, outcomeUnknownOnNetworkError: true }), participationId);
      check();
      await storage.clear(userId, 'finish', intent.key);
      return result;
    } catch (error) {
      if (!isCurrent()) throw stale();
      if (uncertain(error) || ['PARTICIPATION_NOT_ACTIVE', 'EVENT_OPERATION_ENDED'].includes(error?.code)) {
        try {
          const result = await readFinish(participationId);
          check();
          if (result) { await storage.clear(userId, 'finish', intent.key); return result; }
        } catch (readError) { if (!isCurrent()) throw stale(); if (readError?.status === 401 || readError?.status === 403) throw readError; }
      }
      throw error;
    }
  }
  async function submit(userId, participationId, payload = null) {
    if (!validId(userId) || !validId(participationId)) throw new Error('Participação inválida.');
    if (payload && (!Number.isInteger(payload.rating) || payload.rating < 1 || payload.rating > 5
        || !validEvaluationComment(payload.comment))) throw new Error('Avaliação inválida.');
    check();
    const previous = await storage.get(userId, 'evaluation');
    check();
    // Reservar antes do POST, sem criar intenção nova para uma leitura que falhou.
    const intent = previous || payload === null ? await intentFor(userId, 'evaluation', participationId, payload) : null;
    // Leituras têm seu próprio domínio de falha: erro de GET não prova rejeição do POST anterior.
    check();
    const eligibility = await client.get(`/participations/${participationId}/evaluation-eligibility`, { auth: true });
    check();
    if (eligibility?.participationId !== participationId || typeof eligibility.eligible !== 'boolean'
        || typeof eligibility.submitted !== 'boolean' || typeof eligibility.pending !== 'boolean') throw invalid();
    if (eligibility.submitted) {
      const existing = await readEvaluation(participationId);
      check();
      if (existing) { if (intent) await storage.clear(userId, 'evaluation', intent.key); return existing; }
      throw invalid();
    }
    if (!eligibility.eligible || !eligibility.pending) {
      throw new Error(intent ? 'Esta participação não está mais elegível para avaliação. A tentativa armazenada foi preservada.'
        : 'Esta participação não está mais elegível para avaliação.');
    }
    const writeIntent = intent ?? await intentFor(userId, 'evaluation', participationId, payload);
    let body;
    try {
      check();
      body = await client.post(`/participations/${participationId}/evaluation`, writeIntent.payload,
        { auth: true, headers: { 'Idempotency-Key': writeIntent.key }, outcomeUnknownOnNetworkError: true });
    } catch (error) {
      if (!isCurrent()) throw stale();
      if (rejectedBeforeWrite(error)) await storage.clear(userId, 'evaluation', writeIntent.key);
      if (uncertain(error) || error?.code === 'EVALUATION_ALREADY_SUBMITTED') {
        try {
          const existing = await readEvaluation(participationId);
          check();
          if (existing) { await storage.clear(userId, 'evaluation', writeIntent.key); return existing; }
        } catch (readError) { if (!isCurrent()) throw stale(); if (readError?.status === 401 || readError?.status === 403) throw readError; }
      }
      throw error;
    }
    check();
    const result = parseSubmittedEvaluation(body, participationId);
    await storage.clear(userId, 'evaluation', writeIntent.key);
    return result;
  }
  async function edit(userId, participationId, evaluationId, payload = null) {
    if (!validId(userId) || !validId(participationId) || !validId(evaluationId)
      || payload !== null && !validEditPayload(payload)) throw new Error('Avaliação inválida.');
    check();
    const intent = payload === null ? await storage.get(userId, 'evaluation-edit')
      : await storage.reserve({ userId, kind: 'evaluation-edit', participationId, evaluationId, payload, key: createKey() });
    check();
    if (!intent || intent.participationId !== participationId || intent.evaluationId !== evaluationId) {
      throw new Error('Há outra edição pendente nesta conta ou não há tentativa para conferir.');
    }
    if (payload !== null && JSON.stringify(payload) !== JSON.stringify(intent.payload)) {
      throw new Error('Confira a edição anterior antes de mudar os dados.');
    }
    let body;
    try {
      body = await client.patch(`/evaluations/${evaluationId}`, intent.payload,
        { auth: true, headers: { 'Idempotency-Key': intent.key }, outcomeUnknownOnNetworkError: true });
    } catch (error) {
      check();
      if (rejectedBeforeWrite(error) || !uncertain(error)
        && ['EVALUATION_EDIT_WINDOW_CLOSED', 'COMMENT_ALREADY_ADDED'].includes(error?.code)) {
        await storage.clear(userId, 'evaluation-edit', intent.key);
      }
      // Sem inferência por GET nem nova chave: replay conserva a intenção e os prazos originais.
      throw error;
    }
    check();
    const result = parseSubmittedEvaluation(body, participationId);
    if (result.id !== evaluationId) throw invalid();
    await storage.clear(userId, 'evaluation-edit', intent.key);
    return result;
  }
  async function cancel(userId, participationId) {
    if (!validId(userId) || !validId(participationId)) throw new Error('Participação inválida.');
    check();
    const previous = await storage.get(userId, 'cancel');
    check();
    if (previous && previous.participationId !== participationId) {
      const old = await client.get(`/participations/${previous.participationId}`, { auth: true });
      check();
      if (old?.participation?.id === previous.participationId && ['canceled', 'finished'].includes(old.participation.status)) {
        await storage.clear(userId, 'cancel', previous.key);
      }
    }
    const intent = await intentFor(userId, 'cancel', participationId, null);
    try {
      const body = await client.post(`/participations/${participationId}/cancel`, {},
        { auth: true, headers: { 'Idempotency-Key': intent.key }, outcomeUnknownOnNetworkError: true });
      check();
      const result = body?.participation;
      if (result?.id !== participationId || result.status !== 'canceled'
        || result.finishReason !== 'external_wait_withdrawal') throw invalid();
      await storage.clear(userId, 'cancel', intent.key);
      return result;
    } catch (error) {
      check();
      if (uncertain(error) || ['PARTICIPATION_NOT_WAITING', 'EVENT_OPERATION_ENDED'].includes(error?.code)) {
        try {
          const body = await client.get(`/participations/${participationId}`, { auth: true });
          check();
          const value = body?.participation;
          if (value?.id === participationId && ['active', 'finished', 'canceled'].includes(value.status)) {
            await storage.clear(userId, 'cancel', intent.key);
            return value;
          }
        } catch (readError) { check(); if ([401, 403].includes(readError?.status)) throw readError; }
      }
      throw error;
    }
  }
  return { finish, cancel, submit, edit, pending: (userId, kind) => storage.get(userId, kind) };
}
