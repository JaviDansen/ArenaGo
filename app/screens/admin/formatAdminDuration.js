export function formatAdminDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return 'Sem dados';
  if (seconds > 0 && seconds < 1) return 'Menos de 1 s';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total % 3600 / 60);
  return hours ? `${hours} h ${minutes} min` : minutes ? `${minutes} min` : `${total} s`;
}
