import { sql } from 'drizzle-orm';
import type { DatabaseTransactionExecutor } from '../database/database-executor';

const thresholds = [[18, 'under_18'], [25, '18_24'], [35, '25_34']] as const;
const oldestBand = '35_plus';

/** Chamado antes do relógio decisivo. Compartilha o lock dos leitores e serializa com a edição do perfil. */
export async function lockProfilesForEntry(tx: DatabaseTransactionExecutor, userIds: readonly string[]) {
  if (!userIds.length) return;
  await tx.execute(sql`
    SELECT u.id FROM users u WHERE u.id = ANY(${sql.param(userIds)}::uuid[])
    ORDER BY u.id FOR SHARE OF u
  `);
}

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
    return thresholds.find(([limit]) => age < limit)?.[1] ?? oldestBand;
  } catch { return null; }
}

/** Complete only the age field for the participations just admitted by the caller's transaction. */
export async function captureDeferredEntryAgeBands(tx: DatabaseTransactionExecutor, participationIds: readonly string[]) {
  if (!participationIds.length) return;
  const bands = thresholds.map(([limit, category]) => sql`WHEN age_years < ${limit} THEN ${category}::varchar`);
  await tx.execute(sql`
    WITH ages AS (
      SELECT p.id, CASE WHEN isfinite(pr.birth_date) AND pr.birth_date <= civil.entered_on
        THEN EXTRACT(YEAR FROM age(civil.entered_on::timestamp, pr.birth_date::timestamp)) END AS age_years
      FROM participations p
      JOIN events e ON e.id = p.event_id
      JOIN profiles pr ON pr.user_id = p.user_id
      CROSS JOIN LATERAL (SELECT (p.arena_entered_at AT TIME ZONE e.timezone)::date AS entered_on) civil
      WHERE p.id = ANY(${sql.param(participationIds)}::uuid[])
        AND p.status = 'active' AND p.arena_entered_at IS NOT NULL
    )
    UPDATE participation_profile_snapshots s
    SET age_band_at_event = CASE ${sql.join(bands, sql` `)} ELSE ${oldestBand}::varchar END
    FROM ages a
    WHERE s.participation_id = a.id AND s.age_band_at_event IS NULL AND a.age_years IS NOT NULL
  `);
}
