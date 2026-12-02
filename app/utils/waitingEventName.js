import { fetchParticipationHistory } from '../services/participationHistoryService';

// Até 500 registros; a consulta de um nome não deve percorrer todo o histórico.
export const WAITING_NAME_MAX_PAGES = 10;
export const WAITING_NAME_BUDGET_MS = 8000;

export async function fetchWaitingEventName(client, participationId, eventId, {
  expectedStatus, isCurrent, signal, pendingReads = new Map(), contextKey = '',
} = {}) {
  if (expectedStatus !== 'waiting' || typeof isCurrent !== 'function') {
    throw new Error('Contexto da espera inválido.');
  }
  const current = () => !signal?.aborted && isCurrent();
  const deadline = Date.now() + WAITING_NAME_BUDGET_MS;
  const consumer = { current: () => current() && Date.now() < deadline };
  let activeEntry;
  const releaseRead = () => {
    if (!activeEntry) return;
    activeEntry.consumers.delete(consumer);
    if (!activeEntry.isCurrent()) activeEntry.invalidate();
    activeEntry = null;
  };
  let timer;
  let abort;
  const interrupted = new Promise((_, reject) => {
    timer = setTimeout(() => {
      releaseRead();
      reject(new Error('Tempo de consulta esgotado.'));
    }, WAITING_NAME_BUDGET_MS);
    abort = () => {
      releaseRead();
      reject(new Error('Consulta invalidada.'));
    };
    signal?.addEventListener('abort', abort, { once: true });
  });
  try {
    let cursor = null;
    const seen = new Set();
    for (let pageNumber = 0; pageNumber < WAITING_NAME_MAX_PAGES; pageNumber += 1) {
      if (!current()) return null;
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error('Tempo de consulta esgotado.');
      // Compartilha apenas leituras ainda válidas; perder foco encerra a tentativa anterior.
      const readKey = JSON.stringify([contextKey, participationId, eventId, cursor]);
      let entry = pendingReads.get(readKey);
      if (entry && (entry.client !== client || !entry.isCurrent())) {
        entry.invalidate();
        entry = null;
      }
      if (!entry) {
        const controller = new AbortController();
        const consumers = new Set([consumer]);
        const readDeadline = deadline;
        entry = { client, consumers,
          isCurrent: () => !controller.signal.aborted && Date.now() < readDeadline
            && [...consumers].some(value => value.current()),
        };
        const thisEntry = entry;
        let expiryTimer;
        const release = () => {
          clearTimeout(expiryTimer);
          if (pendingReads.get(readKey) === thisEntry) pendingReads.delete(readKey);
        };
        const canceled = new Promise((_, reject) => {
          thisEntry.invalidate = () => {
            reject(new Error('Leitura expirada ou invalidada.'));
            controller.abort();
            release();
          };
        });
        pendingReads.set(readKey, entry);
        expiryTimer = setTimeout(thisEntry.invalidate, remaining);
        thisEntry.promise = Promise.race([fetchParticipationHistory(client, {
          limit: 50, cursor, deadlineMs: readDeadline, signal: controller.signal,
          isRequestCurrent: thisEntry.isCurrent,
        }), canceled]);
        thisEntry.promise.then(release, release);
      } else {
        entry.consumers.add(consumer);
      }
      activeEntry = entry;
      let page;
      try {
        page = await Promise.race([entry.promise, interrupted]);
      } finally {
        releaseRead();
      }
      if (!current()) return null;
      if (Date.now() >= deadline) throw new Error('Tempo de consulta esgotado.');
      const item = page.items.find(value => value.participationId === participationId);
      if (item) {
        if (item.event.id !== eventId || item.status !== expectedStatus) throw new Error('Evento indisponível.');
        return item.event.name;
      }
      cursor = page.nextCursor;
      if (!cursor) break;
      if (seen.has(cursor)) throw new Error('Cursor repetido.');
      seen.add(cursor);
    }
    throw new Error('Nome do evento indisponível dentro do limite de consulta.');
  } finally {
    releaseRead();
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
