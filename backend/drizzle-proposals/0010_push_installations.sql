-- PARTICIPANTE-02 (Bloco C) — instalações de push vinculadas à sessão autenticada.
-- PROPOSTA FORA DE backend/drizzle: as guardas de campanha do Admin (ADMIN-07), o teste de schema e os
-- scripts de homologação Staff exigem exatamente as migrations 0001–0008 no checkout. Ao integrar
-- (D-11): definir o número (0009 é do Admin), mover para backend/drizzle, acrescentar journal e snapshot,
-- exportar push.schema.ts em schema/index.ts e atualizar, em conjunto com as frentes donas, as contagens
-- dessas guardas. Não aplicar sem autorização específica. Não altera migrations históricas.
CREATE TABLE public.push_installations (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  session_id uuid NOT NULL,
  provider varchar(16) NOT NULL,
  platform varchar(16) NOT NULL,
  token varchar(255) NOT NULL,
  token_hash char(64) NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revocation_reason varchar(40),
  CONSTRAINT fk_push_installations_user FOREIGN KEY(user_id) REFERENCES public.users(id),
  CONSTRAINT fk_push_installations_session FOREIGN KEY(session_id) REFERENCES public.sessions(id),
  CONSTRAINT ck_push_installations_provider CHECK(provider IN ('expo')),
  CONSTRAINT ck_push_installations_platform CHECK(platform IN ('ios','android')),
  CONSTRAINT ck_push_installations_token CHECK(length(btrim(token)) > 0 AND token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT ck_push_installations_time CHECK(updated_at >= created_at),
  CONSTRAINT ck_push_installations_revocation CHECK(
    (revoked_at IS NULL AND revocation_reason IS NULL) OR
    (revoked_at IS NOT NULL AND revocation_reason IS NOT NULL AND length(btrim(revocation_reason)) > 0 AND revoked_at >= created_at))
);
--> statement-breakpoint
-- Uma instalação ativa por conta e um token ativo em uma única instalação: garantias finais no banco,
-- além dos locks consultivos ordenados da operação de registro.
CREATE UNIQUE INDEX uq_push_installations_active_user ON public.push_installations(user_id) WHERE revoked_at IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX uq_push_installations_active_token ON public.push_installations(token_hash) WHERE revoked_at IS NULL;
--> statement-breakpoint
CREATE INDEX ix_push_installations_session ON public.push_installations(session_id);
