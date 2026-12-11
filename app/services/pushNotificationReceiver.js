import { parseArenaQueue } from './arenaQueueService';

const uuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
export function parsePushSignal(data) {
  if (!data || data.v !== 1 || !['external_entry_called', 'station_called'].includes(data.type)
      || !uuid(data.occurrenceId) || Object.keys(data).some(k => !['v', 'type', 'occurrenceId'].includes(k))) return null;
  return { v: 1, type: data.type, occurrenceId: data.occurrenceId };
}

/** Push é apenas sinal. Nenhum payload cria participação/chamada no cliente. */
export function createPushNotificationReceiver({ client, getIdentity, alerts, onVerifiedCall = () => {} }) {
  let generation = 0;
  return {
    cancel() { generation++; },
    async receive(data, { opened = false, cold = false } = {}) {
      const signal = parsePushSignal(data), identity = getIdentity();
      if (!signal || !identity) return false;
      const currentGeneration = ++generation;
      const current = () => {
        const next = getIdentity();
        return currentGeneration === generation && next?.userId === identity.userId && next?.epoch === identity.epoch
          && next?.sessionId === identity.sessionId;
      };
      try {
        const body = await client.get('/participations/current', { auth: true, isRequestCurrent: current });
        if (!current()) return false;
        const p = body?.participation;
        if (!uuid(p?.id) || !uuid(p?.eventId)) return false;
        let queueEntry = null;
        if (signal.type === 'external_entry_called') {
          const call = p.externalEntryCall;
          if (p.status !== 'waiting' || call?.kind !== 'external_entry' || call.status !== 'pending'
              || call.callId !== signal.occurrenceId || call.participationId !== p.id || call.eventId !== p.eventId) return false;
        } else {
          if (p.status !== 'active') return false;
          const queue = await client.get(`/participations/${p.id}/queue`, { auth: true, isRequestCurrent: current });
          if (!current()) return false;
          queueEntry = parseArenaQueue(queue, p.id);
          if (queueEntry?.status !== 'called' || queueEntry.serviceSessionId !== signal.occurrenceId) return false;
        }
        if (!current()) return false;
        alerts.observe({ identity, participationId: p.id,
          occurrence: { kind: signal.type === 'station_called' ? 'station' : 'external', id: signal.occurrenceId },
          isResuming: cold || opened });
        await onVerifiedCall({ participation: p, queueEntry, opened, isCurrent: current });
        return current();
      } catch { return false; }
    },
  };
}
