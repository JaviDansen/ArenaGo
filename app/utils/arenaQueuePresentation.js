/**
 * Textos da tela real da Arena (PARTICIPANTE-02A). Somente apresentação: os números vêm
 * sempre do servidor (já validados em `arenaQueueService`) e nada aqui é calculado ou inventado.
 */

const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

/** Memória do episódio de Arena; a primeira leitura nunca notifica histórico anterior. */
export function createArenaResultFeedback() {
  let scope = null, initialized = false, seen = new Set(), unread = [];
  const next = key => key === scope ? unread[0] ?? null : null;
  return {
    select(key) {
      if (key === scope) return;
      scope = key; initialized = false; seen = new Set(); unread = [];
    },
    observe(key, results) {
      if (key !== scope) return null;
      if (!Array.isArray(results)) return next(key);
      const byId = new Map(results.map(item => [item.queueEntryId, item]));
      unread = unread.map(item => item.kind === 'absent'
        ? { ...item, requeuedEntryId: byId.get(item.queueEntryId)?.requeuedEntryId ?? null } : item);
      for (const item of results) {
        if (seen.has(item.queueEntryId)) continue;
        seen.add(item.queueEntryId);
        if (initialized) unread.push(item);
      }
      initialized = true;
      return next(key);
    },
    next,
    dismiss(key, id) {
      if (key === scope && unread[0]?.queueEntryId === id) unread.shift();
      return next(key);
    },
  };
}

export function describeArenaResult(result, currentEntry) {
  if (result.kind === 'completed') return {
    title: 'Experiência concluída!', message: `O atendimento da experiência ${result.experienceName} foi concluído.`,
    detail: `Estação: ${result.stationLabel}`, action: 'Continuar explorando', icon: 'check',
  };
  if (result.kind === 'absent') return {
    title: 'Você perdeu sua vez!', message: `Você não compareceu à chamada de ${result.experienceName}.`,
    detail: result.requeuedEntryId && currentEntry?.id === result.requeuedEntryId
      && currentEntry.status === 'waiting' && currentEntry.experienceId === result.experienceId
      ? 'Você voltou ao fim da fila.' : null,
    action: 'Entendi', icon: 'alert',
  };
  if (result.kind === 'staff_removed') return {
    title: 'Você foi removido da fila', message: `A equipe do evento removeu você da fila de ${result.experienceName}.`,
    action: 'Entendi', icon: 'door',
  };
  return null;
}

/** Contagem oficial de espera, sem indicar que há uma estação livre. */
export function formatWaitingCount(count) {
  if (!isCount(count)) return null;
  if (count === 0) return 'Fila vazia';
  return `${count} ${count === 1 ? 'pessoa' : 'pessoas'} aguardando`;
}

/** Posição ordinal recebida do servidor ("1º", "12º"); nunca estimada. */
export function formatQueuePosition(position) {
  if (!Number.isSafeInteger(position) || position < 1) return null;
  return `${position}º`;
}

/** "1 experiência", "3 experiências". */
export function formatExperienceCount(count) {
  if (!isCount(count)) return null;
  return `${count} ${count === 1 ? 'experiência' : 'experiências'}`;
}

/**
 * PARTICIPANTE-02: atendimentos concluídos do evento (sessões `completed` informadas pelo servidor).
 * Não são conquistas do titular. Ausente ou inválido → null (métrica oculta, nunca "0" inventado).
 */
export function formatCompletedCount(count) {
  if (!isCount(count)) return null;
  return `${count} ${count === 1 ? 'atendimento concluído' : 'atendimentos concluídos'}`;
}

/** Disponibilidade configurada pela equipe; não significa "livre agora" nem "ocupada". */
export function formatStationAvailability(available) {
  if (typeof available !== 'boolean') return null;
  return available ? 'Disponível' : 'Indisponível';
}

/** "Estação A · Disponível · 5 concluídos"; sem contagem real, só nome e disponibilidade. */
export function formatStationLine(station) {
  const availability = formatStationAvailability(station?.available);
  if (typeof station?.label !== 'string' || !availability) return null;
  const parts = [station.label, availability];
  if (isCount(station.completedCount)) {
    parts.push(`${station.completedCount} ${station.completedCount === 1 ? 'concluído' : 'concluídos'}`);
  }
  return parts.join(' · ');
}

/** Resumo compacto para quando a pessoa já está em uma fila: "2 estações · 1 disponível". */
export function formatStationSummary(stations) {
  if (!Array.isArray(stations) || stations.length === 0) return null;
  const available = stations.filter((station) => station?.available === true).length;
  return `${stations.length} ${stations.length === 1 ? 'estação' : 'estações'} · ${available} ${available === 1 ? 'disponível' : 'disponíveis'}`;
}

/**
 * PARTICIPANTE-02 (§3): horário da última observação confirmada ("14:32"), exibido somente junto do
 * aviso de desatualização. Usa o fuso do evento quando informado; sem ele, o do aparelho. Fuso informado
 * mas desconhecido cai em UTC explícito ("14:32 UTC"), nunca no do aparelho silenciosamente.
 */
export function formatConfirmedAt(iso, timeZone) {
  if (typeof iso !== 'string') return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const options = { hour: '2-digit', minute: '2-digit', hour12: false };
  let zone = 'UTC';
  if (typeof timeZone === 'string' && timeZone.trim()) {
    try { new Intl.DateTimeFormat('pt-BR', { timeZone }).format(0); zone = timeZone; } catch { zone = 'UTC'; }
  }
  const time = new Intl.DateTimeFormat('pt-BR', zone ? { ...options, timeZone: zone } : options)
    .format(new Date(ms)).replace(/^24:/, '00:');
  return zone === 'UTC' ? `${time} UTC` : time;
}
