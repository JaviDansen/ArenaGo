import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PgDialect } from 'drizzle-orm/pg-core';
import { sql, type SQL } from 'drizzle-orm';
import { eventBiQuery, eventBiSchema } from '../../src/events/admin-bi';
import { closedEventsPageQuery, historyCard, historyQuery, historySummary } from '../../src/events/admin-event-history';
import { audienceForEvents, discloseGeneralAudienceDetails } from '../../src/events/admin-audience';
import { AdminConfigurationQueryService } from '../../src/events/admin-configuration-query.service';
import { encodeCommentCursor, eventCommentsPageQuery, eventCommentsQuery } from '../../src/events/admin-event-details';

const id = (n: number) => `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const at = '2026-12-01T12:00:00.123456Z', actor = { userId: id(1), sessionId: id(2) };
test('REF03 contagem única é aditiva nos três contratos e agregada sem joins multiplicadores', () => {
  for (const schema of [historyCard.shape.uniqueParticipants, historySummary.shape.overview.shape.uniqueParticipants,
    eventBiSchema.shape.overview.shape.uniqueParticipants]) {
    assert.equal(schema.parse(0), 0);
    assert.equal(schema.parse(2), 2);
    for (const value of [-1, 1.5, null]) assert.equal(schema.safeParse(value).success, false);
  }
  const dialect = new PgDialect();
  const bi = dialect.sqlToQuery(eventBiQuery(id(3)));
  assert.match(bi.sql, /count\(DISTINCT user_id\) FROM people/);
  assert.match(bi.sql, /SELECT id,user_id,arena_entered_at/);
  assert.match(bi.sql, /'arenaEntries'/);
  const history = dialect.sqlToQuery(closedEventsPageQuery(historyQuery.parse({ limit: '2' })));
  assert.match(history.sql, /count\(DISTINCT a.user_id\)/);
  assert.match(history.sql, /coalesce\(a.unique_total,0\)/);
  assert.match(history.sql, /JOIN page p ON p.id=a.event_id/);
});

test('REF03 cursor preciso, determinístico, estrito e SQL restrito ao evento', () => {
  const cursor = encodeCommentCursor(id(3), at, id(4));
  const page = eventCommentsQuery.parse({ limit: '2', cursor });
  assert.deepEqual(page.cursor, { v: 1, eventId: id(3), submittedAt: at, id: id(4) });
  for (const query of [{ limit: '51' }, { limit: '0' }, { cursor: 'e30' }, { cursor: cursor + '=' }, { userId: id(1) }])
    assert.equal(eventCommentsQuery.safeParse(query).success, false);
  const q = new PgDialect().sqlToQuery(eventCommentsPageQuery(id(3), page));
  assert.match(q.sql, /ORDER BY v.submitted_at DESC,v.id DESC LIMIT/);
  assert.match(q.sql, /\(v.submitted_at,v.id\)</);
  for (const value of [id(3), at, id(4), 3]) assert.ok(q.params.includes(value));
  assert.doesNotMatch(q.sql, /email|name|SELECT[^]*user_id/);
});

function fixture(overrides: Record<string, unknown> = {}, absent = false) {
  const statements: string[] = [];
  const database = { async transaction<T>(read: (tx: object) => Promise<T>, options: unknown) {
    assert.deepEqual(options, { isolationLevel: 'repeatable read', accessMode: 'read only' });
    return read({ async execute(query: SQL) {
      const q = new PgDialect().sqlToQuery(query); statements.push(q.sql);
      if (q.sql.includes('SELECT u.is_active')) return { rows: [{ active: true, admin: true, valid: true,
        revoked: false, expired: false, secondFactor: true, ...overrides }] };
      if (q.sql.startsWith('SELECT id FROM events')) return { rows: absent ? [] : [{ id: id(3) }] };
      if (q.sql.startsWith('SELECT v.id')) return { rows: [4, 3, 2].map(n => ({ id: id(n), submittedAt: at, comment: `c${n}`, rating: 5 })) };
      return { rows: [] };
    } });
  } };
  return { service: new AdminConfigurationQueryService(database as unknown as ConstructorParameters<typeof AdminConfigurationQueryService>[0]), statements };
}
test('REF03 página usa lookahead, não expõe ID de avaliação e público vazio tem seis dimensões', async () => {
  const f = fixture();
  const result = await f.service.comments(actor, id(3), eventCommentsQuery.parse({ limit: '2' }));
  assert.deepEqual(result.items.map(r => r.comment), ['c4', 'c3']);
  assert.equal(result.nextCursor, encodeCommentCursor(id(3), at, id(3)));
  assert.deepEqual(Object.keys(result.items[0]).sort(), ['comment', 'rating', 'submittedAt']);
  const audience = await f.service.audience(actor, id(3));
  assert.equal(Object.keys(audience.audience).length, 6);
  assert.ok(Object.values(audience.audience).every(d => !d.available && d.denominator === null));
});
for (const [patch, kind] of [[{ admin: false }, 'admin_required'], [{ secondFactor: false }, 'admin_2fa_required'],
  [{ revoked: true }, 'session_revoked'], [{ active: false }, 'account_inactive'], [{ expired: true }, 'session_expired']] as const)
  test(`REF03 autoriza antes de consultar existência: ${kind}`, async () => {
    for (const mode of ['comments', 'audience'] as const) {
      const f = fixture(patch, true);
      await assert.rejects(mode === 'comments' ? f.service.comments(actor, id(3), eventCommentsQuery.parse({})) : f.service.audience(actor, id(3)), { kind });
      assert.equal(f.statements.length, 1);
    }
  });
test('REF03 evento inexistente não se confunde com comentários/público vazios', async () => {
  const f = fixture({}, true);
  await assert.rejects(f.service.audience(actor, id(3)), { kind: 'resource_not_found' });
  await assert.rejects(f.service.comments(actor, id(3), eventCommentsQuery.parse({})), { kind: 'resource_not_found' });
});
test('REF03 público completo reutiliza snapshots e mantém incompatibilidade e denominadores', () => {
  const q = new PgDialect().sqlToQuery(audienceForEvents(sql`p.event_id=${id(3)}::uuid`, true));
  // Real scope is parameterized in the service; the shared aggregator defines the cohort.
  assert.match(q.sql, /DISTINCT ON \(p.user_id\)/);
  assert.match(q.sql, /LEFT JOIN participation_profile_snapshots/);
  const result = discloseGeneralAudienceDetails([{ dimension: 'education', category: 'Superior', label: 'Superior', n: 1, denominator: 1, incompatible: true }]);
  assert.deepEqual(result.education, { available: false, reason: 'INCOMPATIBLE_VERSION', denominator: null });
});
