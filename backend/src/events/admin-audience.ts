import { sql } from 'drizzle-orm';
import { z } from 'zod';

const cell = z.object({ category: z.string(), label: z.string(), count: z.number().int().nonnegative(), percent: z.number().min(0).max(100) });
export const audienceDimension = z.discriminatedUnion('available', [
  z.object({ available: z.literal(true), items: z.array(cell).min(1) }),
  z.object({ available: z.literal(false), reason: z.enum(['NO_HISTORY', 'INSUFFICIENT_SAMPLE', 'INCOMPATIBLE_VERSION']) }),
]);
export const audienceSchema = z.object({ age: audienceDimension, gender: audienceDimension, games: audienceDimension });
export const commentPreviewSchema = z.array(z.object({ comment: z.string().refine(s => [...s].length <= 2000), rating: z.number().int().min(1).max(5), submittedAt: z.string().datetime() })).max(3);
export type AudienceAggregate = { dimension: string; category: string; label: string; n: number; denominator: number; incompatible: boolean };
/** Compatibility name retained; only integrity checks remain, never sample-size suppression. */
export function suppressAudienceDimension(counts: ReadonlyMap<string, number>, denominator: number) {
  if (!Number.isSafeInteger(denominator) || denominator < 0 ||
      [...counts.values()].some(n => !Number.isSafeInteger(n) || n < 0 || n > denominator))
    throw new Error('Invalid audience aggregate.');
  if (denominator === 0 || !counts.size || ![...counts.values()].some(n => n > 0)) return null;
  return [...counts].map(([category, n]) => ({ category, percent: n * 100 / denominator }));
}
export function discloseAudience(rows: readonly AudienceAggregate[]) {
  const dimension = (name: string) => {
    const group = rows.filter(r => r.dimension === name);
    const denominator = group[0]?.denominator ?? 0;
    if (group.some(r => r.denominator !== denominator || typeof r.incompatible !== 'boolean') ||
        new Set(group.map(r => r.category)).size !== group.length)
      throw new Error('Invalid audience aggregate.');
    const counts = new Map(group.map(r => [r.category, r.n]));
    const values = suppressAudienceDimension(counts, denominator);
    if (name !== 'games' && group.reduce((sum, r) => sum + r.n, 0) !== denominator)
      throw new Error('Invalid audience aggregate.');
    if (group.some(r => r.incompatible)) return { available: false as const, reason: 'INCOMPATIBLE_VERSION' as const };
    if (!values) return { available: false as const, reason: 'NO_HISTORY' as const };
    return { available: true as const, items: group.map(r => ({ category: r.category, label: r.label, count: r.n, percent: r.n * 100 / denominator })) };
  };
  return audienceSchema.parse({ age: dimension('age'), gender: dimension('gender'), games: dimension('games') });
}

/** Only grouped counts cross the SQL boundary. No profile fallback and no raw snapshots. */
export function audienceQuery(eventId: string) {
  return sql`WITH first_entry AS (
    SELECT DISTINCT ON (p.user_id) p.id FROM participations p
    WHERE p.event_id=${eventId}::uuid AND p.arena_entered_at IS NOT NULL
    ORDER BY p.user_id,p.arena_entered_at,p.id
  ), snapshots AS (
    SELECT s.* FROM first_entry p LEFT JOIN participation_profile_snapshots s ON s.participation_id=p.id
  ), compatibility AS (
    SELECT count(DISTINCT questionnaire_version_id)>1 OR coalesce(bool_or(answers->'schemaVersion' IS DISTINCT FROM '1'::jsonb),false) AS bad FROM snapshots WHERE participation_id IS NOT NULL
  ), categories(dimension,category,label) AS (VALUES
    ('age','under_18','Até 17 anos'),('age','18_24','18 a 24 anos'),('age','25_34','25 a 34 anos'),('age','35_plus','35 anos ou mais'),
    ('gender','Feminino','Feminino'),('gender','Masculino','Masculino'),('gender','Outro','Outro'),('gender','Prefiro não informar','Prefiro não informar')
  ), age_gender AS (
    SELECT s.participation_id,c.dimension,c.category,c.label FROM snapshots s JOIN categories c
    ON (c.dimension='age' AND s.age_band_at_event=c.category)
      OR (c.dimension='gender' AND s.answers->'schemaVersion'='1'::jsonb AND s.answers->>'gender'=c.category)
  ), valid_games AS (
    SELECT s.participation_id,s.games_snapshot FROM snapshots s
    WHERE jsonb_typeof(s.games_snapshot)='array' AND jsonb_array_length(CASE WHEN jsonb_typeof(s.games_snapshot)='array' THEN s.games_snapshot ELSE '[]'::jsonb END)>0
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s.games_snapshot)='array' THEN s.games_snapshot ELSE '[]'::jsonb END) g
      WHERE jsonb_typeof(g->'isCurated') IS DISTINCT FROM 'boolean' OR coalesce(g->>'gameId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
  ), selected_games AS (
    SELECT v.participation_id,g->>'gameId' AS category,min(g->>'name') AS label
    FROM valid_games v CROSS JOIN LATERAL jsonb_array_elements(v.games_snapshot) g WHERE g->>'isCurated'='true'
    GROUP BY v.participation_id,g->>'gameId'
  ), game_counts AS (
    SELECT category,min(label) AS label,count(*)::int AS n FROM selected_games GROUP BY category
  ) SELECT c.dimension,c.category,c.label,count(a.participation_id)::int AS n,
      (SELECT count(*)::int FROM age_gender d WHERE d.dimension=c.dimension) AS denominator,
      (c.dimension='gender' AND (SELECT bad FROM compatibility)) AS incompatible
    FROM categories c LEFT JOIN age_gender a ON a.dimension=c.dimension AND a.category=c.category GROUP BY c.dimension,c.category,c.label
    UNION ALL SELECT 'games',g.category,coalesce(g.label,'Jogo selecionado'),g.n,
      (SELECT count(*)::int FROM valid_games),(SELECT bad FROM compatibility) FROM game_counts g
    ORDER BY dimension,category`;
}
export function commentsQuery(eventId: string) {
  return sql`SELECT v.comment,v.rating,to_char(v.submitted_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "submittedAt"
    FROM evaluations v JOIN participations p ON p.id=v.participation_id
    WHERE p.event_id=${eventId}::uuid AND v.comment IS NOT NULL AND v.comment !~ '^[[:space:]]*$'
    ORDER BY v.submitted_at DESC,v.id DESC LIMIT 3`;
}
