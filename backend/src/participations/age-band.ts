/** Civil birthday policy: a Feb 29 birthday completes a year on March 1 in non-leap years. */
export function ageBandAtParticipation(birth: unknown, instant: string, timezone: string): string | null {
  if (typeof birth !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(birth)) return null;
  const date = new Date(`${birth}T12:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== birth) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(instant));
    const part = (name: string) => Number(parts.find(p => p.type === name)?.value);
    const [year, month, day] = birth.split('-').map(Number);
    const age = part('year') - year - (part('month') < month || part('month') === month && part('day') < day ? 1 : 0);
    if (!Number.isInteger(age) || age < 0) return null;
    return age < 18 ? 'under_18' : age < 25 ? '18_24' : age < 35 ? '25_34' : '35_plus';
  } catch { return null; }
}
