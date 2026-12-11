import { sql, type SQL } from "drizzle-orm";
import type { ConfigOperation } from "./admin-configuration.dto";
import { effectiveEventDeadline } from "./event-closure.projection";
import { stationCanBeRemoved } from "./admin-station-removal";

/** Todos os predicados temporais/históricos e o efeito usam o mesmo relógio após os locks. */
export function configurationMutation(operation:Exclude<ConfigOperation,'create_event'>,eventId:string,id:string,experienceId:string|undefined,body:Record<string,string|boolean|null|undefined>,template?:{id:string;name:string}):SQL{
  const stationWrite=operation==='create_station'||operation==='update_station';
  const allowed=sql`NOT f.ended AND (${stationWrite}::boolean OR NOT f.history) AND NOT f.label_conflict`;
  let write:SQL;
  if(operation==='create_experience'&&template)write=sql`INSERT INTO experiences(id,event_id,name,experience_template_id,queue_accepting_entries,last_queue_order,created_at,updated_at)
    SELECT ${id}::uuid,${eventId}::uuid,${template.name}::varchar(160),${template.id}::uuid,true,0,f.at,f.at FROM facts f WHERE ${allowed}
    ON CONFLICT (experience_template_id,event_id) WHERE experience_template_id IS NOT NULL DO NOTHING RETURNING id`;
  else if(operation==='create_experience')write=sql`INSERT INTO experiences(id,event_id,name,queue_accepting_entries,last_queue_order,created_at,updated_at)
    SELECT ${id}::uuid,${eventId}::uuid,${body.name}::varchar(160),true,0,f.at,f.at FROM facts f WHERE ${allowed} RETURNING id`;
  else if(operation==='create_station')write=sql`INSERT INTO stations(id,experience_id,label,availability,created_at,updated_at)
    SELECT ${id}::uuid,${experienceId}::uuid,${body.label}::varchar(120),'available',f.at,f.at FROM facts f WHERE ${allowed} RETURNING id`;
  else if(operation==='update_event'){
    const fields:SQL[]=[sql`updated_at=f.at`];
    if(body.name!==undefined)fields.push(sql`name=${body.name}::varchar(180)`);
    if(body.iconKey!==undefined)fields.push(sql`icon_key=${body.iconKey}::varchar(32)`);
    if(body.location!==undefined)fields.push(sql`location=${body.location}::varchar(240)`);
    write=sql`UPDATE events e SET ${sql.join(fields,sql`, `)} FROM facts f WHERE e.id=${id}::uuid AND ${allowed} RETURNING e.id`;
  }
  else if(operation==='update_experience')write=sql`UPDATE experiences x SET name=${body.name}::varchar(160),updated_at=f.at FROM facts f
    WHERE x.id=${id}::uuid AND x.event_id=${eventId}::uuid AND ${allowed} RETURNING x.id`;
  else if(operation==='remove_station')write=sql`DELETE FROM stations s USING facts f
    WHERE s.id=${id}::uuid AND s.experience_id=${experienceId}::uuid AND f.can_remove RETURNING s.id`;
  else write=sql`UPDATE stations s SET label=${body.label}::varchar(120),updated_at=f.at FROM facts f
    WHERE s.id=${id}::uuid AND s.experience_id=${experienceId}::uuid AND ${allowed} RETURNING s.id`;
  return sql`WITH decision AS MATERIALIZED (SELECT clock_timestamp() AS at),facts AS MATERIALIZED (
    SELECT d.at,(e.status='closed' OR ${effectiveEventDeadline()}<=d.at) AS ended,
      EXISTS(SELECT 1 FROM participations p WHERE p.event_id=e.id) AS history,
      (${operation==='remove_station' ? stationCanBeRemoved(sql`d.at`,sql`${id}::uuid`,sql`${experienceId}::uuid`) : sql`false`}) AS can_remove,
      (${stationWrite ? sql`EXISTS(SELECT 1 FROM stations s WHERE s.experience_id=${experienceId}::uuid
        AND s.id<>${id}::uuid AND s.label=${body.label})` : sql`false`}) AS label_conflict
    FROM events e CROSS JOIN decision d WHERE e.id=${eventId}::uuid
  ),written AS (${write}) SELECT f.ended,f.history,f.can_remove AS "canRemove",f.label_conflict AS "labelConflict",
    to_char(f.at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at,w.id AS "writtenId"
    FROM facts f LEFT JOIN written w ON true`;
}
