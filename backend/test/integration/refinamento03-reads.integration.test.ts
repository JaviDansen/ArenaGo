import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { sql, type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { eventBiQuery } from '../../src/events/admin-bi';
import { closedEventsPageQuery, closedEventIdentificationQuery, historyQuery, historySummary } from '../../src/events/admin-event-history';
import { audienceForEvents, discloseGeneralAudienceDetails, commentsQuery, type AudienceAggregate } from '../../src/events/admin-audience';
import { eventCommentsPageQuery, eventCommentsQuery, encodeCommentCursor } from '../../src/events/admin-event-details';
import { assertAdminRoleManagementTestDatabaseUrls, startAdminRoleManagementAfterPreflight } from './admin-role-management-db-guard';

// Same dedicated target and preflight as the existing BI/audience suites. Public records are never mutated.
test('REF03 PostgreSQL: três contagens, comentários completos e snapshots sem multiplicação', async () => {
  const pool = new Pool({ connectionString: assertAdminRoleManagementTestDatabaseUrls(process.env), ssl: false,
    max: 1, connectionTimeoutMillis: 2000, statement_timeout: 10000 });
  try {
    const migrations = readMigrationFiles({ migrationsFolder: resolve(__dirname, '../../drizzle') }).map(m => String(m.folderMillis));
    await startAdminRoleManagementAfterPreflight(pool, migrations, async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const table of ['events', 'participations', 'experiences', 'service_sessions', 'queue_entries', 'evaluations', 'participation_profile_snapshots'])
          await client.query(`CREATE TEMP TABLE ${table} ON COMMIT DROP AS SELECT * FROM public.${table} WITH NO DATA`);
        const event = randomUUID(), other = randomUUID(), empty = randomUUID(), user = randomUUID(), neverEntered = randomUUID();
        const version = randomUUID(), game = randomUUID(), at = '2026-01-01T12:00:00.123456Z';
        const query = async (statement: SQL) => { const q = new PgDialect().sqlToQuery(statement); return (await client.query(q.sql, q.params)).rows; };
        for (const eventId of [event, other, empty]) await client.query(`INSERT INTO events(id,name,timezone,status,starts_at,official_ends_at,operational_deadline_at)
          VALUES($1,'REF03','UTC','closed','2026-01-01','2026-01-02','2026-01-02')`, [eventId]);
        const p: string[] = [];
        for (let n = 0; n < 7; n++) {
          const pid = randomUUID(); p.push(pid);
          await client.query(`INSERT INTO participations(id,event_id,user_id,status,arena_entered_at,finished_at,finish_reason)
            VALUES($1,$2,$3,'finished',$4,'2026-01-02','voluntary')`,
          [pid, n === 6 ? other : event, n === 5 ? neverEntered : user, n === 5 ? null : n === 0 ? '2026-01-01T00:00:00Z' : '2026-01-01T01:00:00Z']);
          await client.query('INSERT INTO evaluations(id,participation_id,rating,comment,submitted_at) VALUES($1,$2,5,$3,$4)',
            [randomUUID(), pid, n === 5 ? '  ' : `Comment ${n}`, at]);
        }
        const x = randomUUID(), queue = randomUUID();
        await client.query("INSERT INTO experiences(id,event_id,name) VALUES($1,$2,'X')", [x, event]);
        await client.query('INSERT INTO queue_entries(id,participation_id) VALUES($1,$2)', [queue, p[0]]);
        await client.query("INSERT INTO service_sessions(id,experience_id,queue_entry_id,status,resolved_at) VALUES($1,$2,$3,'completed','2026-01-01T01:00:00Z')", [randomUUID(), x, queue]);
        const [{ metrics }] = await query(eventBiQuery(event));
        assert.deepEqual(metrics.overview, { participations: 6, uniqueParticipants: 2, arenaEntries: 5, completed: 1, absent: 0 });
        assert.equal(metrics.ratings.count, 6);
        assert.deepEqual(metrics.durationA, { population: 1, meanSeconds: 3600 });
        const cards = await query(closedEventsPageQuery(historyQuery.parse({}), sql`'2026-02-01'::timestamptz`));
        const card = cards.find(r => r.id === event)!;
        assert.equal(card.uniqueParticipants, metrics.overview.uniqueParticipants);
        assert.equal(cards.find(r => r.id === empty)!.uniqueParticipants, 0);
        const [identification] = await query(closedEventIdentificationQuery(event, sql`'2026-02-01'::timestamptz`));
        const unavailable = { available: false, reason: 'NO_HISTORY' };
        const summary = historySummary.parse({ ...metrics, event: identification, observedAt: identification.observedAt,
          audience: { age: unavailable, gender: unavailable }, comments: [] });
        assert.equal(summary.overview.uniqueParticipants, card.uniqueParticipants);
        const expected = (await query(eventCommentsPageQuery(event, eventCommentsQuery.parse({ limit: '50' })))).map(r => r.id);
        assert.equal(expected.length, 5);
        const seen: string[] = []; let cursor: string | undefined;
        for (let page = 0; page < 5; page++) {
          const rows = await query(eventCommentsPageQuery(event, eventCommentsQuery.parse({ limit: '2', cursor })));
          const selected = rows.slice(0, 2); seen.push(...selected.map(r => r.id));
          if (rows.length <= 2) break;
          const last = selected.at(-1)!; cursor = encodeCommentCursor(event, last.submittedAt, last.id);
          if (page === 4) assert.fail('pagination did not terminate');
        }
        assert.deepEqual(seen, expected); assert.equal(new Set(seen).size, 5);
        assert.equal((await query(eventCommentsPageQuery(empty, eventCommentsQuery.parse({})))).length, 0);
        assert.equal((await query(commentsQuery(event))).length, 3, 'legacy preview unchanged');
        const answers = { schemaVersion: 1, gender: 'Outro', education: 'Superior', marketKnowledge: 'Sim, conheço.', marketInterest: 'Sim, tenho interesse.', otherGender: 'PRIVATE' };
        for (const [pid, gender] of [[p[0], 'Outro'], [p[1], 'Masculino'], [p[5], 'Feminino'], [p[6], 'Feminino']])
          await client.query('INSERT INTO participation_profile_snapshots(participation_id,questionnaire_version_id,answers,games_snapshot,age_band_at_event) VALUES($1,$2,$3,$4,$5)',
            [pid, version, JSON.stringify({ ...answers, gender }), JSON.stringify([{ gameId: game, name: 'Curated', isCurated: true }, { gameId: randomUUID(), name: 'PRIVATE', isCurated: false }]), '18_24']);
        const audience = async () => discloseGeneralAudienceDetails(await query(audienceForEvents(sql`p.event_id=${event}::uuid`, true)) as AudienceAggregate[]);
        const details = await audience();
        for (const dimension of Object.values(details)) { assert.equal(dimension.available, true); assert.equal(dimension.denominator, 1); }
        assert.doesNotMatch(JSON.stringify(details), /PRIVATE/);
        if (details.gender.available) assert.ok(details.gender.items.some(r => r.category === 'Outro' && r.count === 1));
        const education = details.education; if (education.available) assert.ok(education.items.some(r => r.label === 'Superior' && r.count === 1));
        await client.query("UPDATE pg_temp.participation_profile_snapshots SET answers=jsonb_set(answers,'{schemaVersion}','2') WHERE participation_id=$1", [p[0]]);
        const incompatible = await audience();
        assert.equal(incompatible.gender.available, false);
        if (!incompatible.gender.available) assert.equal(incompatible.gender.reason, 'INCOMPATIBLE_VERSION');
      } finally { try { await client.query('ROLLBACK'); } finally { client.release(); } }
    });
  } finally { await pool.end(); }
});
