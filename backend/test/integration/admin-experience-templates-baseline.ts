import { CURATED_GAMES } from "../../src/games/games.types";
import { DEFAULT_QUESTIONNAIRE_VERSION } from "../../src/profile/profile-questionnaire.types";

interface BaselineReader {
  query(statement: string, values: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

/** Used inside the dedicated guard's read-only transaction before bootstrap and after cleanup. */
export async function readCatalogBaseline(client: BaselineReader) {
  let rows: Record<string, unknown>[];
  try {
    ({ rows } = await client.query(`SELECT
      (SELECT jsonb_agg(to_jsonb(g) ORDER BY expected.ordinality)
        FROM unnest($1::text[]) WITH ORDINALITY AS expected(name, ordinality)
        LEFT JOIN public.games g ON lower(btrim(g.name)) = lower(btrim(expected.name))) AS games,
      (SELECT to_jsonb(q) FROM public.questionnaire_versions q WHERE q.version = $2) AS questionnaire,
      (SELECT count(DISTINCT indexrelid) = 2 FROM pg_catalog.pg_index
        WHERE (indrelid, indexrelid) IN (
          ('public.games'::regclass, to_regclass('public.uq_games_name_ci')),
          ('public.questionnaire_versions'::regclass, to_regclass('public.uq_questionnaire_versions_version')))
        AND indisunique AND indisvalid AND indisready AND indimmediate AND indpred IS NULL AND indnkeyatts = 1
        AND regexp_replace(pg_catalog.pg_get_indexdef(indexrelid, 1, true), '["()[:space:]]|::text', '', 'g') =
          CASE WHEN indrelid = 'public.games'::regclass THEN 'lowerbtrimname' ELSE 'version' END) AS unique_keys,
      (EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
        WHERE tgrelid IN ('public.games'::regclass, 'public.questionnaire_versions'::regclass)
          AND NOT tgisinternal AND tgenabled <> 'D' AND (tgtype & 4) <> 0)
       OR EXISTS (SELECT 1 FROM pg_catalog.pg_rewrite
        WHERE ev_class IN ('public.games'::regclass, 'public.questionnaire_versions'::regclass)
          AND ev_type = '3' AND ev_enabled <> 'D')) AS insert_hooks`, [CURATED_GAMES, DEFAULT_QUESTIONNAIRE_VERSION]));
  } catch {
    throw new Error("[SEGURANÇA BLOQUEADA] Falha na leitura do baseline ADMIN-08.");
  }
  const [state] = rows;
  if (state?.unique_keys !== true || state.insert_hooks !== false) {
    throw new Error("[SEGURANÇA BLOQUEADA] Controles do bootstrap do baseline ADMIN-08 divergentes.");
  }
  const games = state.games;
  const questionnaire = state.questionnaire;
  if (!Array.isArray(games) || games.length !== CURATED_GAMES.length || !games.every(hasId) ||
      new Set(games.map(game => game.id)).size !== CURATED_GAMES.length || !hasId(questionnaire)) {
    throw new Error("[SEGURANÇA BLOQUEADA] Baseline ADMIN-08 incompleto.");
  }
  return { games, questionnaire };
}

function hasId(row: unknown): row is { id: string } {
  return typeof row === "object" && row !== null && "id" in row && typeof row.id === "string" && row.id.length > 0;
}
