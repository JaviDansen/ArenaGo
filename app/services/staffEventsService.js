const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = new Set(['scheduled', 'open', 'closing', 'closed']);
const PHASES = new Set(['scheduled', 'open', 'closing', 'closed', 'not_ready']);
const UTC_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;

function isUtcInstant(value) {
  if (typeof value !== 'string' || !UTC_INSTANT.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 19) === value.slice(0, 19);
}

export const staffEventPhase = (event) => event.effectivePhase ?? event.status;

// UTC com fração de largura fixa permite ordenar sem perder os microssegundos do PostgreSQL.
const instantKey = (value) => `${value.slice(0, 19)}.${value.slice(20, -1).padEnd(6, '0')}`;
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const compareId = (a, b) => compare(a.id.toLowerCase(), b.id.toLowerCase());

function compareInstants(a, b, direction) {
  if (a && b) return direction * compare(instantKey(a), instantKey(b));
  return Number(!a) - Number(!b);
}

function operationPriority(event) {
  const phase = staffEventPhase(event);
  return phase === 'open' || phase === 'closing' ? 0 : 1;
}

export function groupStaffEvents(events) {
  const active = [];
  const closed = [];
  for (const event of events) {
    (staffEventPhase(event) === 'closed' ? closed : active).push(event);
  }
  active.sort((a, b) => operationPriority(a) - operationPriority(b)
    || compareInstants(a.startsAt, b.startsAt, 1) || compareId(a, b));
  closed.sort((a, b) => compareInstants(a.effectiveClosedAt, b.effectiveClosedAt, -1) || compareId(a, b));
  return { active, closed };
}

export function parseStaffEvents(body) {
  if (!body || !Array.isArray(body.events)) throw new Error('Resposta inválida de eventos Staff.');
  const ids = new Set();
  return body.events.map((event) => {
    if (!event || typeof event.id !== 'string' || !UUID.test(event.id) || ids.has(event.id.toLowerCase()) ||
        typeof event.name !== 'string' || !event.name.trim() || !STATUSES.has(event.status) ||
        (event.effectivePhase !== undefined && !PHASES.has(event.effectivePhase)) ||
        (event.startsAt !== undefined && !isUtcInstant(event.startsAt)) ||
        (event.effectiveClosedAt != null && !isUtcInstant(event.effectiveClosedAt)) ||
        (event.timezone !== undefined && (typeof event.timezone !== 'string' || !event.timezone.trim()))) {
      throw new Error('Resposta inválida de eventos Staff.');
    }
    ids.add(event.id.toLowerCase());
    return { id: event.id, name: event.name, status: event.status,
      ...(event.timezone === undefined ? {} : { timezone: event.timezone.trim() }),
      ...(event.effectivePhase === undefined ? {} : { effectivePhase: event.effectivePhase }),
      ...(event.startsAt === undefined ? {} : { startsAt: event.startsAt }),
      ...(event.effectiveClosedAt === undefined ? {} : { effectiveClosedAt: event.effectiveClosedAt }) };
  });
}

export async function fetchStaffEvents(client) {
  return parseStaffEvents(await client.get('/staff/events', { auth: true }));
}

const empty = () => ({ identity: null, status: 'idle', events: [], selected: null, error: null, accessLocked: false });
const sameIdentity = (a, b) => Boolean(a && b && a.userId === b.userId &&
  a.epoch === b.epoch && a.revision === b.revision);
const eventsErrorKind = (error) => (
  error?.status === 401
    ? 'session'
    : error?.status === 403
      ? 'denied'
      : (error?.isNetworkError || error?.isTimeout)
        ? 'network'
        : 'unavailable'
);
const isRecoverableEventsError = (kind) => kind === 'network' || kind === 'unavailable';

// A identidade é consultada novamente antes de publicar cada resposta ou aceitar uma seleção.
export function createStaffEventsStore({ client, getIdentity }) {
  let state = empty();
  let generation = 0;
  let silentFlight = false;
  let revokedKind = null;
  const listeners = new Set();
  const publish = (next) => { state = next; listeners.forEach((listener) => listener(state)); };
  const isCurrent = (identity = state.identity) => sameIdentity(identity, state.identity) &&
    sameIdentity(identity, getIdentity());

  function lockAuthorization(kind, identity) {
    if (!isCurrent(identity)) return;
    const authError = kind === 'session' ? 'session' : 'denied';
    generation += 1;
    silentFlight = false;
    revokedKind = authError;
    publish({ ...state, status: 'error', events: [], selected: null, error: authError, accessLocked: true });
  }

  function setIdentity(identity) {
    generation += 1;
    silentFlight = false;
    revokedKind = null;
    publish(identity ? { ...empty(), identity, status: 'loading' } : empty());
  }

  async function refresh() {
    const identity = state.identity;
    if (!isCurrent(identity)) return;
    const requestGeneration = ++generation;
    silentFlight = false;
    publish({ ...state, status: 'loading', events: [], selected: null, error: null, accessLocked: Boolean(revokedKind) });
    try {
      const events = await fetchStaffEvents(client);
      if (requestGeneration !== generation || !isCurrent(identity)) return;
      revokedKind = null;
      publish({ ...state, status: 'ready', events, selected: null, error: null, accessLocked: false });
    } catch (error) {
      if (!isCurrent(identity)) return;
      const kind = eventsErrorKind(error);
      if (kind === 'session' || kind === 'denied') {
        lockAuthorization(kind, identity);
        return;
      }
      if (requestGeneration !== generation) return;
      publish({ ...state, status: 'error', events: [], selected: null, error: kind, accessLocked: Boolean(revokedKind) });
    }
  }

  async function refreshSilent() {
    const canRetry = !revokedKind && state.status === 'error' && isRecoverableEventsError(state.error);
    if (silentFlight || !isCurrent() || revokedKind || (state.status !== 'ready' && !canRetry)) return;
    const identity = state.identity, requestGeneration = generation, wasReady = state.status === 'ready';
    silentFlight = true;
    try {
      const events = await fetchStaffEvents(client);
      if (requestGeneration !== generation || !isCurrent(identity) || revokedKind) return;
      const selected = state.selected ? events.find(item => item.id === state.selected.id) ?? null : null;
      publish({ ...state, status: 'ready', events, selected, error: null, accessLocked: false });
    } catch (error) {
      if (!isCurrent(identity)) return;
      const kind = eventsErrorKind(error);
      if (kind === 'session' || kind === 'denied') {
        lockAuthorization(kind, identity);
        return;
      }
      if (requestGeneration !== generation || revokedKind) return;
      if (wasReady) {
        publish({ ...state, error: 'stale' });
      } else {
        publish({ ...state, status: 'error', events: [], selected: null, error: kind, accessLocked: false });
      }
    } finally {
      if (requestGeneration === generation) silentFlight = false;
    }
  }

  function select(eventId) {
    if (!isCurrent() || revokedKind || state.accessLocked || state.status !== 'ready') return false;
    const event = state.events.find((item) => item.id === eventId);
    if (!event) return false;
    publish({ ...state, selected: event });
    return true;
  }

  function clearSelection() {
    if (state.selected) publish({ ...state, selected: null });
  }

  return { getSnapshot: () => state, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    setIdentity, refresh, refreshSilent, select, clearSelection, isCurrent };
}
