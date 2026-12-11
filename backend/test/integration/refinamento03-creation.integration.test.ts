import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { Pool, type PoolClient } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import * as schema from '../../src/database/schema';
import { AdminConfigurationService, type ConfigurationInput } from '../../src/events/admin-configuration.service';
import { AdminConfigurationQueryService } from '../../src/events/admin-configuration-query.service';
import { AdminExperienceTemplatesService } from '../../src/events/admin-experience-templates.service';
import { assertAdminRoleManagementTestDatabaseUrls } from './admin-role-management-db-guard';
import { startAdminGeneralBiAfterPreflight } from './admin-general-bi-db-guard';

const at = '2026-01-01T00:00:00.000000Z';
const tables = ['users', 'user_roles', 'sessions', 'events', 'experience_templates', 'experiences',
  'stations', 'participations', 'service_sessions', 'audit_logs', 'idempotency_operations'] as const;

// These hashes are integrity checks, not copies of public records. No fixtures use public DML.
async function publicSignatures(client: PoolClient) {
  const signatures = [];
  for (const table of tables) {
    signatures.push((await client.query(`SELECT count(*)::text AS count,
      md5(coalesce(string_agg(md5(row_to_json(t)::text), '' ORDER BY id), '')) AS hash FROM public.${table} t`)).rows[0]);
  }
  return signatures;
}

async function assertTemporaryResolution(client: PoolClient) {
  const { rows } = await client.query<{ name: string; resolved: string; temporary: string }>(`
    SELECT name, to_regclass(name)::oid::text AS resolved,
      to_regclass('pg_temp.' || name)::oid::text AS temporary
    FROM unnest($1::text[]) AS names(name) ORDER BY name`, [[...tables]]);
  assert.equal(rows.length, tables.length);
  for (const row of rows) {
    assert.ok(row.temporary, `${row.name}: temporary relation missing`);
    assert.equal(row.resolved, row.temporary, `${row.name}: public fallback forbidden`);
  }
  assert.equal((await client.query('SHOW search_path')).rows[0].search_path, 'pg_temp, pg_catalog');
}

async function prepareTemporarySession(client: PoolClient) {
  await client.query('BEGIN');
  try {
    await client.query('SET LOCAL search_path = pg_temp, pg_catalog');
    // Unlike CTAS, LIKE INCLUDING ALL preserves NOT NULL, CHECKs and unique/partial indexes.
    // PRESERVE ROWS lets real service commits coexist with session-local fixture isolation.
    for (const table of tables) await client.query(`CREATE TEMP TABLE ${table}
      (LIKE public.${table} INCLUDING ALL) ON COMMIT PRESERVE ROWS`);
    // LIKE does not copy FKs. Add the write-path relationships against temporary targets only.
    for (const [table, column, parent] of [
      ['user_roles', 'user_id', 'users'], ['sessions', 'user_id', 'users'],
      ['experiences', 'event_id', 'events'], ['experiences', 'experience_template_id', 'experience_templates'],
      ['stations', 'experience_id', 'experiences'], ['audit_logs', 'actor_user_id', 'users'],
      ['audit_logs', 'event_id', 'events'], ['idempotency_operations', 'actor_user_id', 'users'],
    ]) await client.query(`ALTER TABLE pg_temp.${table} ADD FOREIGN KEY (${column}) REFERENCES pg_temp.${parent}(id)`);
    await client.query(`ALTER TABLE pg_temp.service_sessions ADD FOREIGN KEY (station_id,experience_id)
      REFERENCES pg_temp.stations(id,experience_id)`);
    // Test-only faults, installed before the read-only session guard. No public DDL or triggers.
    await client.query(`ALTER TABLE pg_temp.audit_logs ADD CONSTRAINT ref03_fail_audit CHECK (reason IS DISTINCT FROM 'REF03_FAIL_AUDIT')`);
    await client.query(`ALTER TABLE pg_temp.idempotency_operations ADD CONSTRAINT ref03_fail_complete
      CHECK (status <> 'completed' OR result_payload->'event'->>'name' IS DISTINCT FROM 'REF03_FAIL_COMPLETE')`);
    await assertTemporaryResolution(client);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
  // Session setting, not SET LOCAL: remains restrictive across the real service transactions.
  await client.query('SET search_path = pg_temp, pg_catalog');
  await assertTemporaryResolution(client);
}

test('REF03 T03 PostgreSQL: serviços reais, metadata, catálogo e rollback em sessão temporária', async t => {
  const migrations = readMigrationFiles({ migrationsFolder: resolve(__dirname, '../../drizzle') });
  const pool = new Pool({ connectionString: assertAdminRoleManagementTestDatabaseUrls(process.env), ssl: false,
    max: 1, connectionTimeoutMillis: 2000, statement_timeout: 10000, idle_in_transaction_session_timeout: 15000 });
  // Reuses the existing dedicated-role guard plus full journal/hash verification and pool cleanup.
  await startAdminGeneralBiAfterPreflight<PoolClient>(pool, migrations, async client => {
    const beforePublic = await publicSignatures(client);
    try {
      await prepareTemporarySession(client);
      const actor = { userId: randomUUID(), sessionId: randomUUID() };
      await client.query(`INSERT INTO pg_temp.users(id,name,email,password_hash,email_verified_at,is_active,created_at,updated_at)
        VALUES($1,'REF03 Admin','ref03@example.test','synthetic-not-a-credential',$2,true,$2,$2)`, [actor.userId, at]);
      await client.query(`INSERT INTO pg_temp.user_roles(id,user_id,role,event_id,granted_at)
        VALUES($1,$2,'admin',NULL,$3)`, [randomUUID(), actor.userId, at]);
      await client.query(`INSERT INTO pg_temp.sessions(id,user_id,expires_at,last_activity_at,admin_2fa_verified_at,created_at)
        VALUES($1,$2,'2099-01-01T00:00:00Z',$3,$3,$3)`, [actor.sessionId, actor.userId, at]);

      // PostgreSQL permits DML/row locks on existing temporary tables in read-only transactions.
      // Any accidental public DML, even explicitly schema-qualified, is rejected by the server.
      // Services do not request READ WRITE; their real isolation levels remain intact.
      await client.query('SET default_transaction_read_only = on');
      assert.equal((await client.query('SHOW transaction_read_only')).rows[0].transaction_read_only, 'on');

      const queries: string[] = [];
      // A PoolClient, not Pool: Drizzle cannot check out another connection. No persistence mocks.
      const database = drizzle(client, { schema, logger: { logQuery: query => { queries.push(query); } } });
      const writes = new AdminConfigurationService(database), reads = new AdminConfigurationQueryService(database);
      function input(operation: ConfigurationInput['operation'], payload: unknown, eventId?: string, experienceId?: string,
        key = randomUUID()): ConfigurationInput {
        return { ...actor, operation, payload, eventId, experienceId, idempotencyKey: key, expiresAt: new Date('2099-01-01T00:00:00Z') };
      }
      function draft(metadata: Record<string, unknown> = {}) {
        return { name: 'REF03 Evento', accessCode: `REF03-${randomUUID()}`, timezone: 'UTC',
          startsAt: '2090-01-01T00:00:00Z', officialEndsAt: '2090-01-02T00:00:00Z', operationalDeadlineAt: '2090-01-02T00:30:00Z',
          externalQueueEnabled: false, ...metadata };
      }
      async function createEvent(metadata: Record<string, unknown> = {}) {
        await assertTemporaryResolution(client);
        const result = await writes.mutate(input('create_event', draft(metadata)));
        assert.equal(result.kind, 'created');
        assert.ok(result.body.event);
        return result.body.event;
      }
      async function createTemplate(name: string, icon: string, archived = false) {
        const id = randomUUID();
        await client.query(`INSERT INTO pg_temp.experience_templates(id,name,icon_key,created_at,updated_at,archived_at)
          VALUES($1,$2,$3,$4,$4,$5)`, [id, name, icon, at, archived ? at : null]);
        return id;
      }
      async function createExperience(eventId: string, templateId: string, key = randomUUID()) {
        const result = await writes.mutate(input('create_experience', { templateId }, eventId, undefined, key));
        assert.ok(result.body.experience);
        return result;
      }
      async function createStation(eventId: string, experienceId: string, label: string) {
        const result = await writes.mutate(input('create_station', { label }, eventId, experienceId));
        assert.ok(result.body.station);
        return result.body.station;
      }
      async function temporaryState() {
        const state = [];
        for (const table of ['events', 'experiences', 'stations', 'audit_logs', 'idempotency_operations']) {
          state.push((await client.query(`SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY id), '[]'::jsonb) AS rows
            FROM pg_temp.${table} t`)).rows[0].rows);
        }
        return state;
      }

      await t.test('R1.2 catálogo copia estações independentes, preserva legado e reverte falha após copiar', async () => {
        const catalog = new AdminExperienceTemplatesService(database);
        const intent = () => ({ ...actor, idempotencyKey: randomUUID(), expiresAt: new Date('2099-01-01T00:00:00Z') });
        const modelInput = { ...intent(), action: 'create' as const,
          body: { name: 'REF03 Estações padrão', iconKey: 'gamepad' as const, defaultStations: ['Mesa 1','Mesa 2'] } };
        const { body: { template } } = await catalog.mutate(modelInput);
        assert.deepEqual((await catalog.mutate(modelInput)).body.template, template);
        assert.deepEqual((await catalog.detail(actor, template.id)).template.defaultStations, ['Mesa 1','Mesa 2']);
        const first = await createEvent(), second = await createEvent(), key = randomUUID();
        const linked = (await createExperience(first.id,template.id,key)).body.experience!;
        assert.equal((await createExperience(first.id,template.id,key)).kind,'replay');
        const original = (await reads.experiences(actor,first.id)).items[0].stations;
        assert.deepEqual(original.map(s => s.label).sort(),['Mesa 1','Mesa 2']);
        const edited = await catalog.mutate({ ...intent(), action:'edit', id:template.id,
          body:{ defaultStations:['Mesa nova','Mesa 2'] } });
        assert.deepEqual(edited.body.template.defaultStations,['Mesa nova','Mesa 2']);
        const beforeFailure = await temporaryState();
        await assert.rejects(writes.mutate(input('create_experience',{templateId:template.id,reason:'REF03_FAIL_AUDIT'},second.id)),
          (error: unknown) => {
            for (let cause = error; cause && typeof cause === 'object'; cause = Reflect.get(cause,'cause')) {
              if (Reflect.get(cause,'constraint') === 'ref03_fail_audit') return true;
            }
            return false;
          });
        assert.deepEqual(await temporaryState(),beforeFailure);
        await createExperience(second.id,template.id);
        const secondStations = (await reads.experiences(actor,second.id)).items[0].stations;
        assert.deepEqual(secondStations.map(s => s.label).sort(),['Mesa 2','Mesa nova']);
        assert.ok(secondStations.every(s => !original.some(previous => previous.id === s.id)));
        await writes.mutate({ ...input('remove_station',{},first.id,linked.id), stationId:original[0].id });
        assert.deepEqual((await reads.experiences(actor,first.id)).items[0].stations,[original[1]]);
        assert.deepEqual((await reads.experiences(actor,second.id)).items[0].stations,secondStations);
        assert.deepEqual((await catalog.detail(actor,template.id)).template.defaultStations,['Mesa nova','Mesa 2']);
        await catalog.mutate({ ...intent(), action:'edit', id:template.id, body:{ defaultStations:[] } });
        const archived = await catalog.mutate({ ...intent(), action:'archive', id:template.id, body:{} });
        assert.deepEqual(archived.body.template.defaultStations,[]);
        assert.deepEqual((await reads.experiences(actor,second.id)).items[0].stations,secondStations);
        const legacy = await createTemplate('REF03 Modelo sem configuração','vr');
        assert.deepEqual((await catalog.detail(actor,legacy)).template.defaultStations,[]);
        await createExperience(first.id,legacy);
        assert.deepEqual((await reads.experiences(actor,first.id)).items.find(item => item.templateId===legacy)?.stations,[]);
      });

      await t.test('R1.2 dependência de atendimento bloqueia remoção mesmo sem linhas de participação', async () => {
        const event = await createEvent();
        const template = await createTemplate('REF03 Dependência histórica','gamepad');
        const experience = (await createExperience(event.id,template)).body.experience!;
        const station = await createStation(event.id,experience.id,'Estação protegida');
        // Isolate the station FK predicate in the temp schema without fabricating evidence of ingress.
        const sessionId = randomUUID();
        await client.query(`INSERT INTO pg_temp.service_sessions
          (id,queue_entry_id,experience_id,station_id,called_at,status,resolved_at)
          VALUES($1,$2,$3,$4,$5,'completed',$5)`, [sessionId,randomUUID(),experience.id,station.id,at]);
        assert.equal((await reads.experiences(actor,event.id)).items[0].stations[0].canRemove,false);
        const before = await temporaryState();
        await assert.rejects(writes.mutate({ ...input('remove_station',{},event.id,experience.id),stationId:station.id }),
          { kind:'station_removal_blocked' });
        assert.deepEqual(await temporaryState(),before);
        assert.equal((await client.query('SELECT station_id FROM pg_temp.service_sessions WHERE id=$1',[sessionId])).rows[0].station_id,station.id);
      });

      await t.test('identidade: serviço persiste ícone e localização normalizada e leitura administrativa confirma', async () => {
        const event = await createEvent({ iconKey: 'music', location: '  Arena A  ' });
        assert.equal(event.location, 'Arena A');
        assert.equal(event.iconKey, 'music');
        const { rows: [persisted] } = await client.query('SELECT icon_key,location FROM pg_temp.events WHERE id=$1', [event.id]);
        assert.deepEqual(persisted, { icon_key: 'music', location: 'Arena A' });
        assert.deepEqual((await reads.event(actor, event.id)).event, event);
        assert.deepEqual((await reads.events(actor, { limit: 50 })).items.find(row => row.id === event.id), event);
      });

      await t.test('REF03 T04: edição persiste metadata, omissão preserva, replay/no-op e falhas revertem',async()=>{
        const event=await createEvent({iconKey:'music',location:'Arena A'});
        const key=randomUUID();
        const changed=await writes.mutate(input('update_event',{iconKey:'vr',location:'  Arena B  '},event.id,undefined,key));
        assert.equal(changed.kind,'changed');
        assert.equal(changed.body.event!.iconKey,'vr');assert.equal(changed.body.event!.location,'Arena B');
        const snapshot=await temporaryState();
        assert.equal((await writes.mutate(input('update_event',{iconKey:'vr',location:'Arena B'},event.id,undefined,key))).kind,'replay');
        assert.deepEqual(await temporaryState(),snapshot);
        const noop=await writes.mutate(input('update_event',{iconKey:'vr',location:'Arena B'},event.id));
        assert.equal(noop.kind,'unchanged');assert.equal(noop.body.event!.updatedAt,changed.body.event!.updatedAt);
        const renamed=await writes.mutate(input('update_event',{name:'Nome cliente anterior'},event.id));
        assert.equal(renamed.body.event!.iconKey,'vr');assert.equal(renamed.body.event!.location,'Arena B');
        for(const payload of [{iconKey:'arcade',reason:'REF03_FAIL_AUDIT'}, {name:'REF03_FAIL_COMPLETE',location:'Novo local'}]){
          const before=await temporaryState();await assert.rejects(writes.mutate(input('update_event',payload,event.id)));
          assert.deepEqual(await temporaryState(),before);
        }
        const cleared=await writes.mutate(input('update_event',{iconKey:null,location:'   '},event.id));
        assert.equal(cleared.body.event!.iconKey,null);assert.equal(cleared.body.event!.location,null);
        assert.equal((await reads.event(actor,event.id)).event.location,null);
        const audits=await client.query('SELECT metadata FROM pg_temp.audit_logs WHERE event_id=$1 AND action=$2 ORDER BY occurred_at', [event.id,'admin_update_event_metadata']);
        assert.equal(audits.rows.length,3);
        assert.deepEqual(audits.rows[0].metadata.before,{iconKey:'music',location:'Arena A'});
        assert.deepEqual(audits.rows[0].metadata.after,{iconKey:'vr',location:'Arena B'});
      });

      await t.test('metadata: ausência, null, branco e evento legado retornam nulos', async () => {
        for (const metadata of [{}, { iconKey: null, location: null }, { location: '  ' }]) {
          const event = await createEvent(metadata);
          const read = (await reads.event(actor, event.id)).event;
          assert.equal(read.iconKey, null); assert.equal(read.location, null);
          assert.deepEqual((await client.query('SELECT icon_key,location FROM pg_temp.events WHERE id=$1', [event.id])).rows[0],
            { icon_key: null, location: null });
        }
        // Simulates an existing row after the additive migration; no arbitrary metadata backfill.
        const legacy = randomUUID();
        await client.query(`INSERT INTO pg_temp.events(id,name,access_code_normalized,timezone,starts_at,official_ends_at,
          operational_deadline_at,status,external_queue_enabled,created_at,updated_at)
          VALUES($1,'Legado','REF03-LEGACY','UTC',$2,'2090-01-02T00:00:00Z','2090-01-02T00:00:00Z','scheduled',false,$2,$2)`, [legacy, at]);
        const read = (await reads.event(actor, legacy)).event;
        assert.equal(read.name, 'Legado'); assert.equal(read.iconKey, null); assert.equal(read.location, null);
      });

      await t.test('constraint: PostgreSQL rejeita ícone inválido sem passar pelo DTO', async () => {
        const event = await createEvent();
        await client.query('BEGIN');
        try {
          await client.query('SAVEPOINT invalid_icon');
          await assert.rejects(client.query("UPDATE pg_temp.events SET icon_key='invalid' WHERE id=$1", [event.id]),
            (error: unknown) => {
              assert.ok(error && typeof error === 'object');
              return Reflect.get(error, 'code') === '23514' && Reflect.get(error, 'constraint') === 'ck_events_icon';
            });
          await client.query('ROLLBACK TO SAVEPOINT invalid_icon');
          assert.equal((await client.query('SELECT icon_key FROM pg_temp.events WHERE id=$1', [event.id])).rows[0].icon_key, null);
        } finally { await client.query('ROLLBACK'); }
      });

      await t.test('catálogo: vínculo, nome oficial, ícone, replay e auditoria única', async () => {
        const event = await createEvent(), templateId = await createTemplate('REF03 Oficial', 'vr'), key = randomUUID();
        const result = await createExperience(event.id, templateId, key);
        const experience = result.body.experience!;
        assert.equal(experience.templateId, templateId); assert.equal(experience.name, 'REF03 Oficial');
        assert.equal(experience.iconKey, 'vr'); assert.equal(experience.eventId, event.id);
        assert.equal(experience.queueAcceptingEntries, true); assert.equal(experience.lastQueueOrder, '0');
        assert.deepEqual((await client.query('SELECT experience_template_id,name FROM pg_temp.experiences WHERE id=$1', [experience.id])).rows[0],
          { experience_template_id: templateId, name: 'REF03 Oficial' });
        const before = await temporaryState();
        const replay = await createExperience(event.id, templateId, key);
        assert.equal(replay.kind, 'replay'); assert.deepEqual(replay.body, result.body);
        assert.deepEqual(await temporaryState(), before);
        const audits = (await client.query("SELECT metadata FROM pg_temp.audit_logs WHERE event_id=$1 AND action='admin_create_experience'", [event.id])).rows;
        assert.equal(audits.length, 1);
        assert.deepEqual(audits[0].metadata.after, { name: 'REF03 Oficial', templateId });
        const receipts = (await client.query('SELECT status,result_reference,result_payload FROM pg_temp.idempotency_operations WHERE idempotency_key=$1', [key])).rows;
        assert.equal(receipts.length, 1); assert.equal(receipts[0].status, 'completed');
        assert.equal(receipts[0].result_reference, experience.id); assert.deepEqual(receipts[0].result_payload, result.body);
        await client.query('UPDATE pg_temp.experience_templates SET archived_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=$1', [templateId]);
        const archivedReplay = await createExperience(event.id, templateId, key);
        assert.equal(archivedReplay.kind, 'replay'); assert.deepEqual(archivedReplay.body, result.body);
      });

      await t.test('catálogo: inexistente, arquivado e duplicado revertem reserva sem escrita parcial', async () => {
        const event = await createEvent(), active = await createTemplate('REF03 Ativo', 'arcade');
        const archived = await createTemplate('REF03 Arquivado', 'racing', true);
        await createExperience(event.id, active);
        for (const [templateId, kind] of [[randomUUID(), 'template_not_found'], [archived, 'template_archived'], [active, 'template_already_linked']]) {
          const before = await temporaryState();
          await assert.rejects(createExperience(event.id, templateId), { kind });
          assert.deepEqual(await temporaryState(), before);
        }
        const before = await temporaryState();
        await assert.rejects(writes.mutate(input('create_experience', { name: 'Livre' }, event.id)),
          { message: 'ADMIN_CONFIGURATION_INTERNAL_ERROR' });
        assert.deepEqual(await temporaryState(), before);
      });

      await t.test('estrutura: legado, modelos arquivados, múltiplas estações e escopo exato', async () => {
        const event = await createEvent(), other = await createEvent();
        const one = await createTemplate('REF03 Estrutura Um', 'sports'), two = await createTemplate('REF03 Estrutura Dois', 'strategy');
        const a = (await createExperience(event.id, one)).body.experience!;
        const b = (await createExperience(event.id, two)).body.experience!;
        const foreign = (await createExperience(other.id, one)).body.experience!;
        const legacy = randomUUID();
        await client.query(`INSERT INTO pg_temp.experiences(id,event_id,name,created_at,updated_at)
          VALUES($1,$2,'Experiência legada',$3,$3)`, [legacy, event.id, at]);
        const a1 = await createStation(event.id, a.id, 'Mesa A1'), a2 = await createStation(event.id, a.id, 'Mesa A2');
        const b1 = await createStation(event.id, b.id, 'Mesa B1'), l1 = await createStation(event.id, legacy, 'Mesa legada');
        await createStation(other.id, foreign.id, 'Mesa de outro evento');
        await client.query('UPDATE pg_temp.experience_templates SET archived_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=$1', [one]);
        const before = await temporaryState();
        const read = await reads.experiences(actor, event.id);
        assert.equal(read.eventId, event.id); assert.equal(read.items.length, 3);
        assert.deepEqual(new Set(read.items.map(row => row.id)), new Set([a.id, b.id, legacy]));
        for (const [id, iconKey, stations] of [[a.id, 'sports', [a1.id, a2.id]], [b.id, 'strategy', [b1.id]], [legacy, null, [l1.id]]] as const) {
          const row = read.items.find(item => item.id === id)!;
          assert.equal(row.iconKey, iconKey);
          assert.deepEqual(new Set(row.stations.map(station => station.id)), new Set(stations));
          assert.equal(row.stations.length, stations.length);
          for (const station of row.stations) assert.equal(station.experienceId, id);
        }
        assert.equal(read.items.find(row => row.id === a.id)!.templateId, one);
        assert.equal(read.items.find(row => row.id === legacy)!.templateId, undefined);
        assert.equal(read.items.reduce((n, row) => n + row.stations.length, 0), 4);
        assert.equal((await reads.experiences(actor, other.id)).items.length, 1);
        assert.deepEqual(await temporaryState(), before, 'administrative reads do not write');
      });

      await t.test('atomicidade: falhas físicas na auditoria e conclusão revertem objeto e intenção', async () => {
        for (const [metadata, constraint] of [
          [{ reason: 'REF03_FAIL_AUDIT' }, 'ref03_fail_audit'],
          [{ name: 'REF03_FAIL_COMPLETE' }, 'ref03_fail_complete'],
        ] as const) {
          const key = randomUUID(), payload = draft(metadata), before = await temporaryState();
          await assert.rejects(writes.mutate(input('create_event', payload, undefined, undefined, key)),
            (error: unknown) => {
              assert.ok(error instanceof Error);
              assert.equal(error.message, 'ADMIN_CONFIGURATION_INTERNAL_ERROR');
              // Drizzle and the service wrap errors: require the physical fault we installed,
              // rather than accepting an unrelated DTO, fixture or infrastructure failure.
              let cause: unknown = error;
              for (let depth = 0; depth < 8 && cause && typeof cause === 'object'; depth++) {
                if (Reflect.get(cause, 'code') === '23514' && Reflect.get(cause, 'constraint') === constraint) return true;
                cause = Reflect.get(cause, 'cause');
              }
              return false;
            });
          assert.deepEqual(await temporaryState(), before, 'real PostgreSQL failure must roll back all writes');
          const recovered = await writes.mutate(input('create_event', { ...payload, name: 'REF03 Recuperado', reason: 'Recuperação' }, undefined, undefined, key));
          assert.equal(recovered.kind, 'created', 'rolled-back reservation must not poison the key');
        }
        assert.ok(queries.includes('begin isolation level read committed'));
        assert.ok(queries.includes('begin isolation level repeatable read read only'));
        assert.ok(queries.includes('rollback')); assert.ok(queries.includes('commit'));
        await assertTemporaryResolution(client);
        assert.equal((await client.query('SHOW transaction_read_only')).rows[0].transaction_read_only, 'on');
      });
    } finally {
      // Defensive rollback is harmless while idle. The preflight helper always closes the session/pool,
      // destroying temporary tables even after assertion, SQL or fixture-setup failures.
      try { await client.query('ROLLBACK'); }
      finally { assert.deepEqual(await publicSignatures(client), beforePublic, 'public records changed'); }
    }
  });
});
