import { fetchStaffEntrySummary, fetchStaffExperiences, fetchStaffQueue, fetchStaffStations } from './staffOperationsService';

const same = (a, b) => Boolean(a && b && a.eventId === b.eventId && a.userId === b.userId &&
  a.epoch === b.epoch && a.revision === b.revision);
const empty = () => ({
  context: null,
  accessStatus: 'unknown',
  accessLocked: false,
  verifyingAccess: false,
  accessUncertain: false,
  stationStatus: 'idle', stations: [], experienceQueues: null, stationError: null,
  experienceStatus: 'idle', experiences: [], experienceError: null,
  entryStatus: 'idle', entry: null, entryError: null,
  experienceId: null, queueStatus: 'idle', queue: null, queueError: null,
});
const errorKind = (error) => error?.status === 401 ? 'session' :
  (error?.status === 403 || error?.status === 404) ? 'denied' : (error?.isNetworkError || error?.isTimeout) ? 'network' : 'unavailable';
const isRecoverableError = (kind) => kind === 'network' || kind === 'unavailable';

// Um resumo presente é o conjunto completo de experiências; legado null não é catálogo vazio.
export function staffExperienceCatalogSignature(st) {
  if (!st.context || st.accessLocked || st.verifyingAccess || st.accessUncertain
      || st.stationStatus !== 'ready' || st.experienceStatus !== 'ready'
      || st.stationError === 'stale') return null;
  const known = new Set(st.experiences.map(exp => (exp.id ?? exp.experienceId).toLowerCase()));
  const references = new Set(st.stations.map(item => item.experienceId.toLowerCase()));
  const complete = Array.isArray(st.experienceQueues);
  const queueIds = new Set((st.experienceQueues ?? []).map(item => item.experienceId.toLowerCase()));
  for (const id of queueIds) references.add(id);
  const missing = [...references].some(id => !known.has(id));
  const removed = complete && [...known].some(id => !queueIds.has(id));
  if (!missing && !removed) return null;
  return JSON.stringify([st.context.userId, st.context.eventId, st.context.epoch, st.context.revision,
    [...known].sort(), [...references].sort(), complete ? [...queueIds].sort() : null]);
}

// O contexto é conferido novamente antes de publicar qualquer resultado.
export function createStaffDashboardStore({ client, getContext }) {
  let state = empty();
  let generation = 0;
  let stationGeneration = 0;
  let experienceGeneration = 0;
  let entryGeneration = 0;
  let queueGeneration = 0;
  let stationVerifyGeneration = 0;
  let silentStations = false, silentExperiences = false, silentQueue = false, silentEntry = false;
  let accessLocked = false;
  let verifyingAccess = false;
  let accessUncertain = false;
  let lockedKind = 'denied';
  let revalidationRound = 0;
  let revalidationPending = new Set();
  let revalidationOk = new Set();
  let revalidationErrors = new Map();
  let stagedPatch = {};
  let orphanCheckedSignatures = new Set();

  const listeners = new Set();
  const publish = (next) => { state = next; listeners.forEach((listener) => listener(state)); };
  const isCurrent = (candidate = state.context) => same(state.context, candidate) && same(state.context, getContext());

  function resetRevalidation() {
    revalidationPending = new Set();
    revalidationOk = new Set();
    revalidationErrors = new Map();
    stagedPatch = {};
  }

  function computeOrphanSignature(st = state) {
    return accessLocked ? null : staffExperienceCatalogSignature(st);
  }

  function recordOrphanVerification(orphanSigAtStart, nextState = state) {
    const orphanSigAfter = computeOrphanSignature(nextState);
    if (!orphanSigAfter) {
      orphanCheckedSignatures.clear();
    } else if (orphanSigAtStart && orphanSigAtStart === orphanSigAfter) {
      orphanCheckedSignatures.add(orphanSigAfter);
    }
  }

  function setContext(context) {
    generation += 1; stationGeneration += 1; experienceGeneration += 1; entryGeneration += 1; queueGeneration += 1;
    stationVerifyGeneration += 1;
    silentStations = false; silentExperiences = false; silentQueue = false; silentEntry = false;
    accessLocked = false;
    verifyingAccess = false;
    accessUncertain = false;
    lockedKind = 'denied';
    revalidationRound += 1;
    resetRevalidation();
    orphanCheckedSignatures.clear();
    publish(context ? {
      ...empty(),
      context,
      accessStatus: 'revalidating',
      accessLocked: false,
      verifyingAccess: false,
      accessUncertain: false,
      stationStatus: 'loading',
      experienceStatus: 'loading',
      entryStatus: 'loading',
    } : empty());
  }

  function denied(kind = 'denied') {
    stationGeneration += 1; experienceGeneration += 1; entryGeneration += 1; queueGeneration += 1;
    stationVerifyGeneration += 1;
    silentStations = false; silentExperiences = false; silentQueue = false; silentEntry = false;
    accessLocked = true;
    verifyingAccess = false;
    accessUncertain = false;
    lockedKind = kind === 'session' ? 'session' : 'denied';
    revalidationRound += 1;
    resetRevalidation();
    orphanCheckedSignatures.clear();
    publish({
      ...state,
      accessStatus: lockedKind,
      accessLocked: true,
      verifyingAccess: false,
      accessUncertain: false,
      stationStatus: 'error', stationError: lockedKind, stations: [], experienceQueues: null,
      experienceStatus: 'error', experienceError: lockedKind, experiences: [],
      entryStatus: 'error', entryError: lockedKind, entry: null,
      experienceId: null, queueStatus: 'idle', queue: null, queueError: null,
    });
  }

  function reportAccessDenied(kind = 'denied') {
    if (!isCurrent()) return;
    denied(kind);
  }

  function settleRevalidationRound() {
    if (revalidationErrors.size === 0 && revalidationOk.size > 0) {
      const resolved = { ...stagedPatch };
      accessLocked = false;
      verifyingAccess = false;
      accessUncertain = false;
      lockedKind = 'denied';
      resetRevalidation();
      const nextState = {
        ...state,
        ...resolved,
        accessStatus: 'granted',
        accessLocked: false,
        verifyingAccess: false,
        accessUncertain: false,
      };
      if (!computeOrphanSignature(nextState)) {
        orphanCheckedSignatures.clear();
      }
      publish(nextState);
      return;
    }

    const patch = {
      accessStatus: accessLocked ? lockedKind : 'revalidating',
      accessLocked,
      verifyingAccess: false,
      accessUncertain,
      stations: [], experienceQueues: null,
      experiences: [],
      entry: null,
      experienceId: null,
      queueStatus: 'idle',
      queue: null,
      queueError: null,
    };
    const fallbackError = accessLocked ? lockedKind : 'unavailable';
    if (revalidationOk.has('stations') || revalidationErrors.has('stations') || state.stationStatus === 'loading') {
      patch.stationStatus = 'error';
      patch.stationError = revalidationErrors.get('stations') ?? fallbackError;
    }
    if (revalidationOk.has('experiences') || revalidationErrors.has('experiences') || state.experienceStatus === 'loading') {
      patch.experienceStatus = 'error';
      patch.experienceError = revalidationErrors.get('experiences') ?? fallbackError;
    }
    if (revalidationOk.has('entry') || revalidationErrors.has('entry') || state.entryStatus === 'loading') {
      patch.entryStatus = 'error';
      patch.entryError = revalidationErrors.get('entry') ?? fallbackError;
    }
    resetRevalidation();
    publish({
      ...state,
      ...patch,
    });
  }

  function beginRevalidation(domain, loadingPatch) {
    const barrier = accessLocked || accessUncertain;
    if (!barrier) {
      publish({
        ...state,
        ...loadingPatch,
        accessStatus: state.accessStatus === 'unknown' ? 'revalidating' : state.accessStatus,
        accessLocked: false,
        verifyingAccess: false,
        accessUncertain: false,
      });
      return revalidationRound;
    }
    if (revalidationPending.size === 0) {
      revalidationRound += 1;
      resetRevalidation();
    } else {
      revalidationOk.delete(domain);
      revalidationErrors.delete(domain);
    }
    revalidationPending.add(domain);
    const round = revalidationRound;
    publish({
      ...state,
      ...loadingPatch,
      accessStatus: 'revalidating',
      accessLocked,
      verifyingAccess: false,
      accessUncertain,
    });
    return round;
  }

  function finishRevalidationSuccess(domain, round, successPatch) {
    const barrier = accessLocked || accessUncertain;
    if (!barrier) {
      publish({
        ...state,
        ...successPatch,
        accessStatus: 'granted',
        accessLocked: false,
        verifyingAccess: false,
        accessUncertain: false,
      });
      return;
    }
    if (round !== revalidationRound) return;
    revalidationPending.delete(domain);
    revalidationOk.add(domain);
    Object.assign(stagedPatch, successPatch);
    if (revalidationPending.size > 0) {
      publish({
        ...state,
        accessStatus: 'revalidating',
        accessLocked,
        verifyingAccess: false,
        accessUncertain,
      });
      return;
    }
    settleRevalidationRound();
  }

  function finishRevalidationError(domain, round, kind, errorPatch) {
    const barrier = accessLocked || accessUncertain;
    if (!barrier) {
      publish({ ...state, ...errorPatch });
      return;
    }
    if (round !== revalidationRound) return;
    revalidationPending.delete(domain);
    revalidationErrors.set(domain, kind);
    stagedPatch = {};
    if (revalidationPending.size > 0) {
      publish({
        ...state,
        ...errorPatch,
        accessStatus: 'revalidating',
        accessLocked,
        verifyingAccess: false,
        accessUncertain,
      });
      return;
    }
    settleRevalidationRound();
  }

  async function refreshEntryControl() {
    if (!isCurrent()) return;
    const context = state.context, revision = generation, request = ++entryGeneration;
    silentEntry = false;
    const round = beginRevalidation('entry', { entryStatus: 'loading', entryError: null, entry: null });
    try {
      const entry = await fetchStaffEntrySummary(client, context.eventId);
      if (revision !== generation || request !== entryGeneration || !isCurrent(context)) return;
      finishRevalidationSuccess('entry', round, { entryStatus: 'ready', entry, entryError: null });
    } catch (error) {
      if (revision !== generation || !isCurrent(context)) return;
      const kind = errorKind(error);
      if (kind === 'denied' || kind === 'session') return denied(kind);
      if (request !== entryGeneration) return;
      finishRevalidationError('entry', round, kind, { entryStatus: 'error', entryError: kind, entry: null });
    }
  }

  async function pollEntryControl() {
    const canRetry = state.entryStatus === 'error' && isRecoverableError(state.entryError);
    if (silentEntry || accessLocked || verifyingAccess || accessUncertain || !isCurrent() || (state.entryStatus !== 'ready' && !canRetry)) return;
    const context = state.context, revision = generation, request = entryGeneration;
    const hadReady = state.entryStatus === 'ready';
    silentEntry = true;
    try {
      const entry = await fetchStaffEntrySummary(client, context.eventId);
      if (revision === generation && request === entryGeneration && isCurrent(context) && !accessLocked && !verifyingAccess && !accessUncertain) {
        publish({ ...state, entryStatus: 'ready', entry, entryError: null, accessStatus: 'granted', accessLocked: false, verifyingAccess: false, accessUncertain: false });
      }
    } catch (error) {
      if (revision !== generation || !isCurrent(context)) return;
      const kind = errorKind(error);
      if (kind === 'denied' || kind === 'session') return denied(kind);
      if (request !== entryGeneration || accessLocked || verifyingAccess || accessUncertain) return;
      if (hadReady) publish({ ...state, entryError: 'stale' });
      else publish({ ...state, entryStatus: 'error', entryError: kind, entry: null });
    } finally {
      if (revision === generation && request === entryGeneration) silentEntry = false;
    }
  }

  async function refreshExperiences() {
    if (!isCurrent()) return;
    const context = state.context, revision = generation, request = ++experienceGeneration;
    silentExperiences = false;
    queueGeneration += 1;
    silentQueue = false;
    orphanCheckedSignatures.clear();
    const orphanSigAtStart = computeOrphanSignature(state);
    const round = beginRevalidation('experiences', {
      experienceStatus: 'loading', experienceError: null, experiences: [],
      experienceId: null, queueStatus: 'idle', queue: null, queueError: null,
    });
    try {
      const { experiences } = await fetchStaffExperiences(client, context.eventId);
      if (revision !== generation || request !== experienceGeneration || !isCurrent(context)) return;
      finishRevalidationSuccess('experiences', round, { experienceStatus: 'ready', experiences, experienceError: null });
      if (!accessLocked && !accessUncertain) {
        recordOrphanVerification(orphanSigAtStart, state);
      }
    } catch (error) {
      if (revision !== generation || !isCurrent(context)) return;
      const kind = errorKind(error);
      if (kind === 'denied' || kind === 'session') return denied(kind);
      if (request !== experienceGeneration) return;
      finishRevalidationError('experiences', round, kind, { experienceStatus: 'error', experienceError: kind, experiences: [] });
    }
  }

  async function pollExperiences() {
    const canRetry = state.experienceStatus === 'error' && isRecoverableError(state.experienceError);
    if (silentExperiences || accessLocked || verifyingAccess || accessUncertain || !isCurrent() || (state.experienceStatus !== 'ready' && !canRetry)) return false;
    const context = state.context, revision = generation, request = experienceGeneration;
    const hadReady = state.experienceStatus === 'ready';
    const orphanSigAtStart = computeOrphanSignature(state);
    silentExperiences = true;
    try {
      const { experiences } = await fetchStaffExperiences(client, context.eventId);
      if (revision === generation && request === experienceGeneration && isCurrent(context) && !accessLocked && !verifyingAccess && !accessUncertain) {
        const nextState = { ...state, experienceStatus: 'ready', experiences, experienceError: null, accessStatus: 'granted', accessLocked: false, verifyingAccess: false, accessUncertain: false };
        recordOrphanVerification(orphanSigAtStart, nextState);
        publish(nextState);
        return true;
      }
      return false;
    } catch (error) {
      if (revision !== generation || !isCurrent(context)) return false;
      const kind = errorKind(error);
      if (kind === 'denied' || kind === 'session') {
        denied(kind);
        return false;
      }
      if (request !== experienceGeneration || accessLocked || verifyingAccess || accessUncertain) return false;
      if (hadReady) publish({ ...state, experienceError: 'stale' });
      else publish({ ...state, experienceStatus: 'error', experienceError: kind, experiences: [] });
      return false;
    } finally {
      if (revision === generation && request === experienceGeneration) silentExperiences = false;
    }
  }

  function syncOrphanExperiences() {
    if (silentExperiences || accessLocked || verifyingAccess || accessUncertain || !isCurrent() || state.experienceStatus === 'loading') {
      return Promise.resolve(false);
    }
    const sig = computeOrphanSignature(state);
    if (!sig) {
      orphanCheckedSignatures.clear();
      return Promise.resolve(false);
    }
    if (orphanCheckedSignatures.has(sig)) {
      return Promise.resolve(false);
    }
    if (state.experienceError === 'stale') {
      return Promise.resolve(false);
    }
    return pollExperiences();
  }

  async function refreshStations() {
    if (!isCurrent()) return;
    const previous = !accessLocked && !verifyingAccess && !accessUncertain
      && state.accessStatus === 'granted' && state.stationStatus === 'ready'
      ? { stations: state.stations, experienceQueues: state.experienceQueues } : null;
    const context = state.context, revision = generation, request = ++stationGeneration;
    silentStations = false;
    queueGeneration += 1;
    silentQueue = false;
    const round = beginRevalidation('stations', {
      stationStatus: 'loading', stationError: null, stations: [], experienceQueues: null,
      experienceId: null, queueStatus: 'idle', queue: null, queueError: null,
    });
    try {
      const { stations, experienceQueues } = await fetchStaffStations(client, context.eventId);
      if (revision !== generation || request !== stationGeneration || !isCurrent(context)) return;
      finishRevalidationSuccess('stations', round, { stationStatus: 'ready', stations, experienceQueues, stationError: null });
      if (!accessLocked && !accessUncertain && !computeOrphanSignature(state)) {
        orphanCheckedSignatures.clear();
      }
    } catch (error) {
      if (revision !== generation || !isCurrent(context)) return;
      const kind = errorKind(error);
      if (kind === 'denied' || kind === 'session') return denied(kind);
      if (request !== stationGeneration) return;
      if (previous && round === revalidationRound && !accessLocked && !verifyingAccess && !accessUncertain
          && isRecoverableError(kind)) {
        finishRevalidationError('stations', round, kind, {
          stationStatus: 'ready', stationError: 'stale', ...previous,
        });
        return;
      }
      finishRevalidationError('stations', round, kind, { stationStatus: 'error', stationError: kind, stations: [], experienceQueues: null });
    }
  }

  async function pollStations() {
    const canRetry = state.stationStatus === 'error' && isRecoverableError(state.stationError);
    if (silentStations || accessLocked || verifyingAccess || accessUncertain || !isCurrent() || (state.stationStatus !== 'ready' && !canRetry)) return;
    const context = state.context, revision = generation, request = stationGeneration;
    const hadReady = state.stationStatus === 'ready';
    silentStations = true;
    try {
      const { stations, experienceQueues } = await fetchStaffStations(client, context.eventId);
      if (revision === generation && request === stationGeneration && isCurrent(context) && !accessLocked && !verifyingAccess && !accessUncertain) {
        const nextState = { ...state, stationStatus: 'ready', stations, experienceQueues, stationError: null, accessStatus: 'granted', accessLocked: false, verifyingAccess: false, accessUncertain: false };
        if (!computeOrphanSignature(nextState)) {
          orphanCheckedSignatures.clear();
        }
        publish(nextState);
      }
    } catch (error) {
      if (revision !== generation || !isCurrent(context)) return;
      const kind = errorKind(error);
      if (kind === 'denied' || kind === 'session') return denied(kind);
      if (request !== stationGeneration || accessLocked || verifyingAccess || accessUncertain) return;
      if (hadReady) publish({ ...state, stationError: 'stale' });
      else publish({ ...state, stationStatus: 'error', stationError: kind, stations: [], experienceQueues: null });
    } finally {
      if (revision === generation && request === stationGeneration) silentStations = false;
    }
  }

  async function verifyEventAccessFromQueue(context, revision) {
    try {
      // O 404 já bloqueou a fila. Esta leitura só verifica se a negativa vale para o evento.
      await fetchStaffStations(client, context.eventId);
    } catch (verifyError) {
      if (revision !== generation || !isCurrent(context)) return;
      const verifyKind = errorKind(verifyError);
      if (verifyKind === 'denied' || verifyKind === 'session') {
        denied(verifyKind);
      }
    }
  }

  async function refreshQueue(experienceId = state.experienceId) {
    if (!isCurrent() || accessLocked || verifyingAccess || accessUncertain || state.stationStatus !== 'ready' ||
        !state.stations.some((station) => station.experienceId === experienceId)) return;
    const context = state.context, revision = generation, request = ++queueGeneration;
    silentQueue = false;
    publish({ ...state, experienceId, queueStatus: 'loading', queue: null, queueError: null });
    try {
      const queue = await fetchStaffQueue(client, context.eventId, experienceId);
      if (revision !== generation || request !== queueGeneration || !isCurrent(context) || accessLocked || verifyingAccess || accessUncertain) return;
      publish({ ...state, queueStatus: 'ready', queue });
    } catch (error) {
      if (revision !== generation || !isCurrent(context)) return;
      const kind = errorKind(error);
      if (kind === 'session') return denied('session');
      if (request !== queueGeneration || state.experienceId !== experienceId || accessLocked || verifyingAccess || accessUncertain) return;
      if (error?.status === 403) return denied('denied');
      if (error?.status === 404) {
        publish({ ...state, queueStatus: 'error', queue: null, queueError: 'denied' });
        await verifyEventAccessFromQueue(context, revision);
        return;
      }
      publish({ ...state, queueStatus: 'error', queue: null, queueError: kind });
    }
  }

  async function pollQueue(experienceId = state.experienceId) {
    const canRetry = state.queueStatus === 'error' && isRecoverableError(state.queueError);
    if (silentQueue || accessLocked || verifyingAccess || accessUncertain || !isCurrent() || (state.queueStatus !== 'ready' && !canRetry) || state.experienceId !== experienceId) return;
    const context = state.context, revision = generation, request = queueGeneration, wasReady = state.queueStatus === 'ready';
    silentQueue = true;
    try {
      const queue = await fetchStaffQueue(client, context.eventId, experienceId);
      if (revision === generation && request === queueGeneration && isCurrent(context) && state.experienceId === experienceId && !accessLocked && !verifyingAccess && !accessUncertain)
        publish({ ...state, queueStatus: 'ready', queue, queueError: null });
    } catch (error) {
      if (revision !== generation || !isCurrent(context)) return;
      const kind = errorKind(error);
      if (kind === 'session') return denied('session');
      if (request !== queueGeneration || state.experienceId !== experienceId || accessLocked || verifyingAccess || accessUncertain) return;
      if (error?.status === 403) return denied('denied');
      if (error?.status === 404) {
        publish({ ...state, queueStatus: 'error', queue: null, queueError: 'denied' });
        await verifyEventAccessFromQueue(context, revision);
        return;
      }
      if (wasReady) publish({ ...state, queueError: 'stale' });
      else publish({ ...state, queueStatus: 'error', queue: null, queueError: kind });
    } finally {
      if (revision === generation && request === queueGeneration) silentQueue = false;
    }
  }

  function clearQueue() {
    queueGeneration += 1;
    silentQueue = false;
    if (!isCurrent()) return;
    if (state.experienceId === null && state.queueStatus === 'idle' && state.queue === null && state.queueError === null) return;
    publish({ ...state, experienceId: null, queueStatus: 'idle', queue: null, queueError: null });
  }

  async function verifyStationAccess({ stationId, experienceId } = {}) {
    if (!isCurrent()) {
      return { outcome: 'stale', kind: null };
    }
    if (accessLocked) {
      return { outcome: lockedKind === 'session' ? 'session' : 'event_denied', kind: lockedKind };
    }

    const originContext = state.context;
    const originRevision = generation;
    const verifyReq = ++stationVerifyGeneration;

    // Invalida leituras normais em voo e remove dados nominais em cache antes de confirmar o acesso ao evento.
    stationGeneration += 1;
    experienceGeneration += 1;
    entryGeneration += 1;
    queueGeneration += 1;
    silentStations = false;
    silentExperiences = false;
    silentEntry = false;
    silentQueue = false;
    orphanCheckedSignatures.clear();
    revalidationRound += 1;
    resetRevalidation();

    verifyingAccess = true;
    accessUncertain = true;
    publish({
      ...state,
      accessStatus: 'revalidating',
      accessLocked: false,
      verifyingAccess: true,
      accessUncertain: true,
      stationStatus: 'idle',
      stations: [], experienceQueues: null,
      stationError: null,
      experienceStatus: 'idle',
      experiences: [],
      experienceError: null,
      entryStatus: 'idle',
      entry: null,
      entryError: null,
      experienceId: null,
      queueStatus: 'idle',
      queue: null,
      queueError: null,
    });

    const isStillValid = () => (
      originRevision === generation
      && verifyReq === stationVerifyGeneration
      && isCurrent(originContext)
      && !accessLocked
    );

    try {
      // Verifica acesso ao evento via recurso de escopo de evento sem publicar sua lista como atualização normal do painel.
      await fetchStaffStations(client, originContext.eventId);
      if (!isStillValid()) {
        if (accessLocked && originRevision === generation && isCurrent(originContext)) {
          return { outcome: lockedKind === 'session' ? 'session' : 'event_denied', kind: lockedKind };
        }
        return { outcome: 'stale', kind: null };
      }
      verifyingAccess = false;
      accessUncertain = false;
      publish({
        ...state,
        accessStatus: 'granted',
        accessLocked: false,
        verifyingAccess: false,
        accessUncertain: false,
      });
      return { outcome: 'local_denied', kind: 'denied', stationId: stationId ?? null, experienceId: experienceId ?? null };
    } catch (verifyError) {
      if (originRevision !== generation || !isCurrent(originContext)) {
        return { outcome: 'stale', kind: null };
      }
      const verifyKind = errorKind(verifyError);
      if (verifyKind === 'denied' || verifyKind === 'session') {
        denied(verifyKind);
        return { outcome: verifyKind === 'session' ? 'session' : 'event_denied', kind: verifyKind };
      }
      if (verifyReq !== stationVerifyGeneration || accessLocked) {
        return { outcome: 'stale', kind: null };
      }
      verifyingAccess = false;
      accessUncertain = true;
      publish({
        ...state,
        accessStatus: 'revalidating',
        accessLocked: false,
        verifyingAccess: false,
        accessUncertain: true,
        stationStatus: 'error',
        stations: [], experienceQueues: null,
        stationError: verifyKind,
        experienceStatus: 'error',
        experiences: [],
        experienceError: verifyKind,
        entryStatus: 'error',
        entry: null,
        entryError: verifyKind,
        experienceId: null,
        queueStatus: 'idle',
        queue: null,
        queueError: null,
      });
      return { outcome: 'uncertain', kind: verifyKind };
    }
  }

  function refreshPanel() {
    if (!isCurrent()) return Promise.resolve();
    if (verifyingAccess) return Promise.resolve();
    if (accessLocked || accessUncertain) {
      revalidationRound += 1;
      resetRevalidation();
      orphanCheckedSignatures.clear();
    }
    return Promise.all([refreshStations(), refreshExperiences(), refreshEntryControl()]);
  }

  function revalidateOnReturn() {
    if (!isCurrent() || accessLocked || verifyingAccess) return Promise.resolve();
    if (accessUncertain) return refreshPanel();
    const tasks = [];
    if (state.stationStatus === 'ready' || isRecoverableError(state.stationError)) tasks.push(pollStations());
    else if (state.stationStatus !== 'loading') tasks.push(refreshStations());
    if (state.experienceStatus === 'ready' || isRecoverableError(state.experienceError)) tasks.push(pollExperiences());
    else if (state.experienceStatus !== 'loading') tasks.push(refreshExperiences());
    if (state.entryStatus === 'ready' || isRecoverableError(state.entryError)) tasks.push(pollEntryControl());
    else if (state.entryStatus !== 'loading') tasks.push(refreshEntryControl());
    return Promise.all(tasks);
  }

  return {
    getSnapshot: () => state,
    isCurrent,
    isAccessLocked: () => accessLocked && isCurrent(),
    setContext,
    reportAccessDenied,
    verifyStationAccess,
    refreshStations,
    refreshExperiences,
    syncOrphanExperiences,
    refreshEntryControl,
    refreshPanel,
    revalidateOnReturn,
    refreshQueue,
    pollStations,
    pollExperiences,
    pollEntryControl,
    pollQueue,
    clearQueue,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
