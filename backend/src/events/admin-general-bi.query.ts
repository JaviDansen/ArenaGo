import { sql, type SQL } from 'drizzle-orm';
import { eventIsEffectivelyClosed } from './event-closure.projection';
import { BI_RANKING_LIMIT, type GeneralBiPeriod } from './admin-general-bi.dto';

const date = sql`(e.starts_at AT TIME ZONE e.timezone)::date`;
const today = sql`(t.at AT TIME ZONE e.timezone)::date`;
export const biClock = sql`transaction_timestamp()`;

export function uuidSet(ids: readonly string[]) {
  return sql`ARRAY[${sql.join(ids.map(id => sql`${id}::uuid`), sql`, `)}]::uuid[]`;
}

export function generalBiEligible(period: GeneralBiPeriod, clock: SQL = biClock) {
  const range = period.period === 'all' ? sql`true`
    : period.period === 'custom' ? sql`${date} BETWEEN ${period.from}::date AND ${period.to}::date`
    : sql`${date} BETWEEN ${period.period === '12m' ? sql`(${today}-interval '12 months')::date`
      : sql`${today}-${Number(period.period)-1}::int`} AND ${today}`;
  return sql`SELECT e.id,e.name,e.timezone,e.starts_at,${date} AS start_date
    FROM events e CROSS JOIN (SELECT ${clock} AS at) t
    WHERE ${eventIsEffectivelyClosed(sql`t.at`)} AND ${range}`;
}

const eventColumns = sql`id,name,timezone,to_char(start_date,'YYYY-MM-DD') AS "startDate"`;
export function generalBiEvents(period: GeneralBiPeriod, ids: readonly string[] | undefined, limit: number,
  offset = 0, search = '') {
  return sql`SELECT ${eventColumns} FROM (${generalBiEligible(period)}) e
    WHERE ${ids ? sql`id=ANY(${uuidSet(ids)})` : sql`true`}
      AND ${search ? sql`strpos(lower(name),lower(${search}))>0` : sql`true`}
    ORDER BY start_date,starts_at,id LIMIT ${limit} OFFSET ${offset}`;
}

// Counts are grouped before joining, so each rating, participation and completed service contributes once.
export function generalBiMetrics(ids: readonly string[], overview: boolean) {
  const ratingJson = (counts: SQL, predicate: SQL) => sql`(
    SELECT jsonb_build_object('count',coalesce(sum(n),0),
      'mean',sum(stars*n)::numeric/nullif(sum(n),0),
      'distribution',(SELECT jsonb_agg(jsonb_build_object('stars',k,'count',coalesce(c.n,0),
        'percent',coalesce(100.0*c.n/nullif((SELECT sum(n) FROM ${counts} WHERE ${predicate}),0),0)) ORDER BY k)
        FROM generate_series(1,5) k LEFT JOIN ${counts} c ON c.stars=k AND ${predicate}))
    FROM ${counts} WHERE ${predicate})`;
  const ranking = overview ? sql`, group_events AS (
    SELECT coalesce(x.template_id,x.id) AS id,
      CASE WHEN x.template_id IS NOT NULL THEN 'template' ELSE 'experience' END AS kind,
      CASE WHEN x.template_id IS NOT NULL THEN g.name ELSE x.name END AS name,
      x.event_id, CASE WHEN x.template_id IS NULL THEN x.event_name END AS event_name,
      coalesce(sum(r.n),0) AS n
    FROM experiences_in_scope x LEFT JOIN local_rank r ON x.id=r.id
    LEFT JOIN experience_templates g ON g.id=x.template_id
    GROUP BY 1,2,3,4,5
  ), global_rank AS (
    SELECT id,kind,name,
      CASE WHEN kind='experience' THEN event_id END AS origin_id,event_name,
      sum(n) AS n,
      jsonb_agg(jsonb_build_object('eventId',event_id,'completed',n) ORDER BY event_id) AS by_event
    FROM group_events GROUP BY 1,2,3,4,5 HAVING sum(n)>0
  ), duration_a AS (
    SELECT p.event_id,extract(epoch FROM (max(s.resolved_at)-p.arena_entered_at)) AS seconds
    FROM people p JOIN queue_entries q ON q.participation_id=p.id
    JOIN completed s ON s.queue_entry_id=q.id AND s.event_id=p.event_id
    WHERE p.arena_entered_at IS NOT NULL AND s.resolved_at IS NOT NULL
    GROUP BY p.id,p.event_id,p.arena_entered_at HAVING max(s.resolved_at)>=p.arena_entered_at
  ), duration_b AS (
    SELECT event_id,extract(epoch FROM (finished_at-arena_entered_at)) AS seconds FROM people
    WHERE status='finished' AND finish_reason='voluntary'
      AND arena_entered_at IS NOT NULL AND finished_at>=arena_entered_at
  ), duration_a_by_event AS (
    SELECT event_id,avg(seconds) AS mean,count(*) AS n FROM duration_a GROUP BY event_id
  ), duration_b_by_event AS (
    SELECT event_id,avg(seconds) AS mean,count(*) AS n FROM duration_b GROUP BY event_id
  ), global_notes AS (SELECT stars,sum(n)::bigint AS n FROM notes GROUP BY stars)` : sql``;
  const eventDurations = overview ? sql`,
    'totalParticipations',coalesce(pc.total,0),'uniqueParticipants',coalesce(pc.unique_people,0),
    'durationA',jsonb_build_object('meanSeconds',da.mean,'population',coalesce(da.n,0)),
    'durationB',jsonb_build_object('meanSeconds',db.mean,'population',coalesce(db.n,0))` : sql``;
  const durationJoins = overview ? sql`
    LEFT JOIN (SELECT event_id,count(*) AS total,count(DISTINCT user_id) AS unique_people
      FROM people GROUP BY event_id) pc ON pc.event_id=e.id
    LEFT JOIN duration_a_by_event da ON da.event_id=e.id
    LEFT JOIN duration_b_by_event db ON db.event_id=e.id` : sql``;
  return sql`WITH selected AS MATERIALIZED (
    SELECT id,name FROM events WHERE id=ANY(${uuidSet(ids)})
  ), people AS MATERIALIZED (
    SELECT p.id,p.event_id,p.user_id,p.arena_entered_at,p.finished_at,p.status,p.finish_reason
    FROM participations p JOIN selected e ON e.id=p.event_id
  ), experiences_in_scope AS MATERIALIZED (
    SELECT x.id,x.name,x.event_id,x.experience_template_id AS template_id,e.name AS event_name
    FROM experiences x JOIN selected e ON e.id=x.event_id
  ), completed AS MATERIALIZED (
    SELECT s.experience_id,s.queue_entry_id,s.resolved_at,x.event_id
    FROM service_sessions s JOIN experiences_in_scope x ON x.id=s.experience_id
    WHERE s.status='completed'
  ), entries AS (
    SELECT event_id,count(*) AS n FROM people WHERE arena_entered_at IS NOT NULL GROUP BY event_id
  ), local_rank AS (
    SELECT s.event_id,x.id,x.name,count(*) AS n FROM completed s
    JOIN experiences_in_scope x ON x.id=s.experience_id GROUP BY s.event_id,x.id,x.name
  ), local_top AS (
    SELECT *,sum(n) OVER (PARTITION BY event_id) AS total,
      row_number() OVER (PARTITION BY event_id ORDER BY n DESC,id) AS position FROM local_rank
  ), local_summary AS (
    SELECT event_id,max(total) AS total,
      jsonb_agg(jsonb_build_object('id',id,'name',name,'completed',n,'percent',100.0*n/total) ORDER BY position) AS ranking
    FROM local_top WHERE position<=3 GROUP BY event_id
  ), notes AS (
    SELECT p.event_id,v.rating AS stars,count(*) AS n FROM evaluations v
    JOIN people p ON p.id=v.participation_id WHERE v.rating BETWEEN 1 AND 5 GROUP BY p.event_id,v.rating
  )
  ${ranking}
  SELECT coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'arenaEntries',coalesce(a.n,0),
    'completed',coalesce(l.total,0),'ranking',coalesce(l.ranking,'[]'::jsonb),
    'ratings',${ratingJson(sql`notes`,sql`event_id=e.id`)}${eventDurations}))
    FROM selected e LEFT JOIN entries a ON a.event_id=e.id LEFT JOIN local_summary l ON l.event_id=e.id
    ${durationJoins}),'[]'::jsonb) AS events
  ${overview ? sql`,jsonb_build_object(
    'arenaEntries',(SELECT coalesce(sum(n),0) FROM entries),
    'uniquePeople',(SELECT count(DISTINCT user_id) FROM people WHERE arena_entered_at IS NOT NULL),
    'completed',(SELECT count(*) FROM completed),
    'ratings',${ratingJson(sql`global_notes`,sql`true`)},
    'durationA',(SELECT jsonb_build_object('meanSeconds',avg(seconds),'population',count(*)) FROM duration_a),
    'durationB',(SELECT jsonb_build_object('meanSeconds',avg(seconds),'population',count(*)) FROM duration_b),
    'ranking',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'kind',kind,'name',name,
      'eventId',origin_id,'eventName',event_name,'completed',n,'percent',100.0*n/total,
      'byEvent',by_event) ORDER BY n DESC,kind,id)
      FROM (SELECT *,sum(n) OVER () AS total FROM global_rank ORDER BY n DESC,kind,id LIMIT ${BI_RANKING_LIMIT+1}) r),'[]'::jsonb)
  ) AS overview` : sql``}`;
}
