import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { operationUuid } from '../common/http/operation-validation';
import { isPreciseInstant } from '../evaluations/evaluation-read.dto';
import { configurationQuery } from './admin-configuration.dto';
import { commentPreviewSchema } from './admin-audience';

const commentCursor = z.object({ v: z.literal(1), eventId: operationUuid,
  submittedAt: z.custom<string>(isPreciseInstant), id: operationUuid }).strict();
export function encodeCommentCursor(eventId: string, submittedAt: string, id: string) {
  return Buffer.from(JSON.stringify(commentCursor.parse({ v: 1, eventId, submittedAt, id }))).toString('base64url');
}
export const eventCommentsQuery = configurationQuery.pick({ limit: true }).extend({
  cursor: z.string().transform((value, ctx) => {
    if (/^[A-Za-z0-9_-]{1,512}$/.test(value)) {
      try {
        const bytes = Buffer.from(value, 'base64url');
        if (bytes.toString('base64url') === value) {
          const decoded = commentCursor.safeParse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
          if (decoded.success) return decoded.data;
        }
      } catch { /* Invalid opaque cursor; never include its contents in errors. */ }
    }
    ctx.addIssue({ code: 'custom', message: 'Cursor inválido.' });
    return z.NEVER;
  }).optional(),
}).strict();
export type EventCommentsPage = z.infer<typeof eventCommentsQuery>;
export const eventComment = commentPreviewSchema.element;
export const commentPageRow = eventComment.extend({ id: operationUuid });

/** First submission order, current comment/rating. No author identifiers cross this boundary. */
export function eventCommentsPageQuery(eventId: string, page: EventCommentsPage) {
  const after = page.cursor ? sql`(v.submitted_at,v.id)<(${page.cursor.submittedAt}::timestamptz,${page.cursor.id}::uuid)` : sql`true`;
  return sql`SELECT v.id,v.comment,v.rating,
    to_char(v.submitted_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "submittedAt"
    FROM evaluations v JOIN participations p ON p.id=v.participation_id
    WHERE p.event_id=${eventId}::uuid AND v.comment IS NOT NULL AND v.comment !~ '^[[:space:]]*$' AND ${after}
    ORDER BY v.submitted_at DESC,v.id DESC LIMIT ${page.limit + 1}`;
}
