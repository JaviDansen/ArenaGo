/**
 * Textos da tela real da Arena (PARTICIPANTE-02A). Somente apresentação: os números vêm
 * sempre do servidor (já validados em `arenaQueueService`) e nada aqui é calculado ou inventado.
 */

const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

/** "0 pessoas aguardando", "1 pessoa aguardando", "2 pessoas aguardando". */
export function formatWaitingCount(count) {
  if (!isCount(count)) return null;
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
