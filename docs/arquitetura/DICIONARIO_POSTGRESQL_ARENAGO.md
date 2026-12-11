# ArenaGO — dicionário PostgreSQL e migrations

Referência estática: 10/12/2026, commit `18bb819`. São 28 tabelas de aplicação declaradas no schema Drizzle; o journal técnico `drizzle.__drizzle_migrations` é separado. Não houve conexão ao banco.

As colunas abaixo incluem nomes físicos, tipos, precisão, defaults, nulabilidade e PK tal como definidos no código. `instant(nome)` equivale a `timestamp(nome, {withTimezone:true, mode:"date"})`; timestamps são timestamptz. Ausência de `.notNull()` permite NULL, exceto PK. `sql` identifica expressão SQL. FKs, índices únicos/parciais, checks e ações de exclusão estão transcritos na seção de integridade de cada tabela. Nomes camelCase são propriedades Drizzle, não novos campos físicos. Regras adicionais implementadas em SQL estão nas migrations; não presumir que o schema sozinho descreva todos os triggers.

## sessions

Fonte: [backend/src/database/schema/access.schema.ts](../../backend/src/database/schema/access.schema.ts#L24).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `userId` | `uuid("user_id").notNull()` |
| `expiresAt` | `instant("expires_at").notNull()` |
| `lastActivityAt` | `instant("last_activity_at").notNull()` |
| `revokedAt` | `instant("revoked_at")` |
| `revocationReason` | `varchar("revocation_reason", { length: 50 })` |
| `admin2faVerifiedAt` | `instant("admin_2fa_verified_at")` |
| `ipAddress` | `inet("ip_address")` |
| `userAgent` | `varchar("user_agent", { length: 255 })` |
| `createdAt` | `instant("created_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    uniqueIndex("uq_sessions_one_unrevoked_user").on(table.userId).where(sql`${table.revokedAt} IS NULL`),
    unique("uq_sessions_id_user").on(table.id, table.userId),
    foreignKey({ name: "fk_sessions_user", columns: [table.userId], foreignColumns: [users.id] }),
  ]
```

## refresh_tokens

Fonte: [backend/src/database/schema/access.schema.ts](../../backend/src/database/schema/access.schema.ts#L45).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `sessionId` | `uuid("session_id").notNull()` |
| `tokenHash` | `char("token_hash", { length: 64 }).notNull()` |
| `consumedAt` | `instant("consumed_at")` |
| `isRevoked` | `boolean("is_revoked").notNull().default(false)` |
| `expiresAt` | `instant("expires_at").notNull()` |
| `createdAt` | `instant("created_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_refresh_tokens_hash").on(table.tokenHash),
    index("ix_refresh_tokens_session").on(table.sessionId),
    uniqueIndex("uq_refresh_tokens_one_live_session").on(table.sessionId).where(sql`${table.consumedAt} IS NULL AND ${table.isRevoked} = false`),
    foreignKey({ name: "fk_refresh_tokens_session", columns: [table.sessionId], foreignColumns: [sessions.id] }),
  ]
```

## password_reset_tokens

Fonte: [backend/src/database/schema/access.schema.ts](../../backend/src/database/schema/access.schema.ts#L64).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `userId` | `uuid("user_id").notNull()` |
| `tokenHash` | `char("token_hash", { length: 64 }).notNull()` |
| `expiresAt` | `instant("expires_at").notNull()` |
| `usedAt` | `instant("used_at")` |
| `createdAt` | `instant("created_at").notNull()` |
| `ipAddress` | `inet("ip_address")` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_password_reset_tokens_hash").on(table.tokenHash),
    foreignKey({ name: "fk_password_reset_tokens_user", columns: [table.userId], foreignColumns: [users.id] }),
  ]
```

## email_verification_tokens

Fonte: [backend/src/database/schema/access.schema.ts](../../backend/src/database/schema/access.schema.ts#L81).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `userId` | `uuid("user_id").notNull()` |
| `email` | `varchar("email", { length: 255 }).notNull()` |
| `tokenHash` | `char("token_hash", { length: 64 }).notNull()` |
| `expiresAt` | `instant("expires_at").notNull()` |
| `verifiedAt` | `instant("verified_at")` |
| `createdAt` | `instant("created_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_email_verification_tokens_hash").on(table.tokenHash),
    foreignKey({ name: "fk_email_verification_tokens_user", columns: [table.userId], foreignColumns: [users.id] }),
  ]
```

## user_roles

Fonte: [backend/src/database/schema/access.schema.ts](../../backend/src/database/schema/access.schema.ts#L98).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `userId` | `uuid("user_id").notNull()` |
| `role` | `varchar("role", { length: 20 }).notNull()` |
| `eventId` | `uuid("event_id")` |
| `grantedBy` | `uuid("granted_by")` |
| `grantedAt` | `instant("granted_at").notNull()` |
| `revokedAt` | `instant("revoked_at")` |
| `revokedBy` | `uuid("revoked_by")` |

Integridade e índices:

```typescript
(table) => [
    check("ck_user_roles_shape", sql`${table.role} IN ('participante','staff','admin') AND ((${table.role} = 'staff' AND ${table.eventId} IS NOT NULL) OR (${table.role} IN ('participante','admin') AND ${table.eventId} IS NULL))`),
    uniqueIndex("uq_user_roles_global_active").on(table.userId, table.role).where(sql`${table.revokedAt} IS NULL AND ${table.eventId} IS NULL`),
    uniqueIndex("uq_user_roles_event_active").on(table.userId, table.role, table.eventId).where(sql`${table.revokedAt} IS NULL AND ${table.eventId} IS NOT NULL`),
    index("ix_user_roles_event_role_active").on(table.eventId, table.role).where(sql`${table.revokedAt} IS NULL`),
    foreignKey({ name: "fk_user_roles_user", columns: [table.userId], foreignColumns: [users.id] }),
    foreignKey({ name: "fk_user_roles_event", columns: [table.eventId], foreignColumns: [events.id] }),
    foreignKey({ name: "fk_user_roles_granted_by", columns: [table.grantedBy], foreignColumns: [users.id] }).onDelete("set null"),
    foreignKey({ name: "fk_user_roles_revoked_by", columns: [table.revokedBy], foreignColumns: [users.id] }).onDelete("set null"),
  ]
```

## user_totp_credentials

Fonte: [backend/src/database/schema/access.schema.ts](../../backend/src/database/schema/access.schema.ts#L122).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `userId` | `uuid("user_id").notNull()` |
| `secretEncrypted` | `text("secret_encrypted").notNull()` |
| `isVerified` | `boolean("is_verified").notNull().default(false)` |
| `verifiedAt` | `instant("verified_at")` |
| `createdAt` | `instant("created_at").notNull()` |
| `updatedAt` | `instant("updated_at").notNull()` |
| `lastTotpCounter` | `bigint("last_totp_counter", { mode: "number" })` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_user_totp_credentials_user").on(table.userId),
    check("ck_user_totp_verified", sql`(${table.isVerified} = false AND ${table.verifiedAt} IS NULL) OR (${table.isVerified} = true AND ${table.verifiedAt} IS NOT NULL)`),
    foreignKey({ name: "fk_user_totp_credentials_user", columns: [table.userId], foreignColumns: [users.id] }),
  ]
```

## admin_2fa_challenges

Fonte: [backend/src/database/schema/access.schema.ts](../../backend/src/database/schema/access.schema.ts#L142).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `jti` | `uuid("jti").primaryKey()` |
| `userId` | `uuid("user_id").notNull()` |
| `issuedAt` | `instant("issued_at").notNull()` |
| `expiresAt` | `instant("expires_at").notNull()` |
| `consumedAt` | `instant("consumed_at")` |
| `invalidatedAt` | `instant("invalidated_at")` |
| `createdAt` | `instant("created_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    check("ck_admin_2fa_challenges_expiration", sql`${table.expiresAt} > ${table.issuedAt} AND ${table.expiresAt} <= ${table.issuedAt} + interval '5 minutes'`),
    check("ck_admin_2fa_challenges_terminal", sql`NOT (${table.consumedAt} IS NOT NULL AND ${table.invalidatedAt} IS NOT NULL)`),
    index("ix_admin_2fa_challenges_user_created").on(table.userId, table.createdAt),
    index("ix_admin_2fa_challenges_expires").on(table.expiresAt),
    foreignKey({ name: "fk_admin_2fa_challenges_user", columns: [table.userId], foreignColumns: [users.id] }),
  ]
```

## user_backup_codes

Fonte: [backend/src/database/schema/access.schema.ts](../../backend/src/database/schema/access.schema.ts#L162).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `userId` | `uuid("user_id").notNull()` |
| `codeHash` | `char("code_hash", { length: 64 }).notNull()` |
| `usedAt` | `instant("used_at")` |
| `createdAt` | `instant("created_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_user_backup_codes_hash").on(table.codeHash),
    foreignKey({ name: "fk_user_backup_codes_user", columns: [table.userId], foreignColumns: [users.id] }),
  ]
```

## totp_activation_tokens

Fonte: [backend/src/database/schema/access.schema.ts](../../backend/src/database/schema/access.schema.ts#L177).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `userId` | `uuid("user_id").notNull()` |
| `tokenHash` | `char("token_hash", { length: 64 }).notNull()` |
| `issuedBy` | `uuid("issued_by")` |
| `purpose` | `varchar("purpose", { length: 20 }).notNull().default("bootstrap")` |
| `adminGrantId` | `uuid("admin_grant_id")` |
| `challengeJti` | `uuid("challenge_jti")` |
| `expiresAt` | `instant("expires_at").notNull()` |
| `usedAt` | `instant("used_at")` |
| `revokedAt` | `instant("revoked_at")` |
| `createdAt` | `instant("created_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_totp_activation_tokens_hash").on(table.tokenHash),
    foreignKey({ name: "fk_totp_activation_tokens_user", columns: [table.userId], foreignColumns: [users.id] }),
    foreignKey({ name: "fk_totp_activation_tokens_issuer", columns: [table.issuedBy], foreignColumns: [users.id] }).onDelete("set null"),
    foreignKey({ name: "fk_totp_activation_tokens_admin_grant", columns: [table.adminGrantId], foreignColumns: [userRoles.id] }),
    foreignKey({ name: "fk_totp_activation_tokens_challenge", columns: [table.challengeJti], foreignColumns: [adminTwoFactorChallenges.jti] }),
    check("ck_totp_activation_tokens_purpose", sql`
      (${table.purpose} = 'bootstrap' AND ${table.adminGrantId} IS NULL AND ${table.challengeJti} IS NULL)
      OR (${table.purpose} = 'admin_enrollment' AND ${table.adminGrantId} IS NOT NULL
          AND (${table.usedAt} IS NULL OR (${table.challengeJti} IS NOT NULL AND ${table.revokedAt} IS NULL)))`),
    uniqueIndex("uq_totp_activation_tokens_pending_enrollment").on(table.userId)
      .where(sql`${table.purpose} = 'admin_enrollment' AND ${table.usedAt} IS NULL AND ${table.revokedAt} IS NULL`),
  ]
```

## audit_logs

Fonte: [backend/src/database/schema/access.schema.ts](../../backend/src/database/schema/access.schema.ts#L207).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `actorUserId` | `uuid("actor_user_id")` |
| `targetUserId` | `uuid("target_user_id")` |
| `eventId` | `uuid("event_id")` |
| `origin` | `varchar("origin", { length: 12 }).notNull()` |
| `category` | `varchar("category", { length: 40 }).notNull()` |
| `action` | `varchar("action", { length: 80 }).notNull()` |
| `reason` | `text("reason")` |
| `metadata` | `jsonb("metadata").notNull().default({})` |
| `occurredAt` | `instant("occurred_at").notNull()` |
| `redactedAt` | `instant("redacted_at")` |

Integridade e índices:

```typescript
(table) => [
    check("ck_audit_logs_origin", sql`${table.origin} IN ('user','system','cli')`),
    index("ix_audit_logs_event_time").on(table.eventId, table.occurredAt),
    index("ix_audit_logs_actor_time").on(table.actorUserId, table.occurredAt),
    index("ix_audit_logs_target_time").on(table.targetUserId, table.occurredAt),
    foreignKey({ name: "fk_audit_logs_actor", columns: [table.actorUserId], foreignColumns: [users.id] }).onDelete("set null"),
    foreignKey({ name: "fk_audit_logs_target", columns: [table.targetUserId], foreignColumns: [users.id] }).onDelete("set null"),
    foreignKey({ name: "fk_audit_logs_event", columns: [table.eventId], foreignColumns: [events.id] }),
  ]
```

## experiences

Fonte: [backend/src/database/schema/arena-structure.schema.ts](../../backend/src/database/schema/arena-structure.schema.ts#L8).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `eventId` | `uuid("event_id").notNull()` |
| `experienceTemplateId` | `uuid("experience_template_id")` |
| `name` | `varchar("name", { length: 160 }).notNull()` |
| `queueAcceptingEntries` | `boolean("queue_accepting_entries").notNull().default(true)` |
| `lastQueueOrder` | `bigint("last_queue_order", { mode: "bigint" }).notNull().default(sql&#96;0&#96;)` |
| `createdAt` | `instant("created_at").notNull()` |
| `updatedAt` | `instant("updated_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_experiences_id_event").on(table.id, table.eventId),
    index("ix_experiences_event").on(table.eventId),
    check("ck_experiences_queue_order", sql`${table.lastQueueOrder} >= 0`),
    foreignKey({ name: "fk_experiences_event", columns: [table.eventId], foreignColumns: [events.id] }),
    foreignKey({ name: "fk_experiences_template", columns: [table.experienceTemplateId], foreignColumns: [experienceTemplates.id] }).onDelete("restrict"),
    uniqueIndex("uq_experiences_template_event").on(table.experienceTemplateId, table.eventId)
      .where(sql`${table.experienceTemplateId} IS NOT NULL`),
  ]
```

## stations

Fonte: [backend/src/database/schema/arena-structure.schema.ts](../../backend/src/database/schema/arena-structure.schema.ts#L31).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `experienceId` | `uuid("experience_id").notNull()` |
| `label` | `varchar("label", { length: 120 }).notNull()` |
| `availability` | `varchar("availability", { length: 20 }).notNull()` |
| `createdAt` | `instant("created_at").notNull()` |
| `updatedAt` | `instant("updated_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_stations_id_experience").on(table.id, table.experienceId),
    check("ck_stations_availability", sql`${table.availability} IN ('available','unavailable')`),
    index("ix_stations_experience_availability").on(table.experienceId, table.availability),
    foreignKey({ name: "fk_stations_experience", columns: [table.experienceId], foreignColumns: [experiences.id] }),
  ]
```

## events

Fonte: [backend/src/database/schema/events.schema.ts](../../backend/src/database/schema/events.schema.ts#L15).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `name` | `varchar("name", { length: 180 }).notNull()` |
| `iconKey` | `varchar("icon_key", { length: 32 })` |
| `location` | `varchar("location", { length: 240 })` |
| `accessCodeNormalized` | `varchar("access_code_normalized", { length: 64 }).notNull()` |
| `timezone` | `varchar("timezone", { length: 80 }).notNull()` |
| `startsAt` | `instant("starts_at").notNull()` |
| `officialEndsAt` | `instant("official_ends_at").notNull()` |
| `operationalDeadlineAt` | `instant("operational_deadline_at").notNull()` |
| `status` | `varchar("status", { length: 20 }).notNull()` |
| `externalQueueEnabled` | `boolean("external_queue_enabled").notNull()` |
| `externalLastOrder` | `bigint("external_last_order", { mode: "bigint" }).notNull().default(sql&#96;0&#96;)` |
| `closureMode` | `varchar("closure_mode", { length: 20 })` |
| `closureRequestedAt` | `instant("closure_requested_at")` |
| `adminDeadlineAt` | `instant("admin_deadline_at")` |
| `createdAt` | `instant("created_at").notNull()` |
| `updatedAt` | `instant("updated_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    check("ck_events_icon", sql`${table.iconKey} IS NULL OR ${table.iconKey} IN ('music','gamepad','fighting','computer','vr','racing','competition','target','sports','strategy','arcade','other')`),
    uniqueIndex("uq_events_access_code").on(table.accessCodeNormalized),
    check("ck_events_status", sql`${table.status} IN ('scheduled','open','closing','closed')`),
    check("ck_events_time", sql`${table.startsAt} < ${table.officialEndsAt} AND ${table.officialEndsAt} <= ${table.operationalDeadlineAt} AND ${table.operationalDeadlineAt} <= ${table.officialEndsAt} + interval '1 hour'`),
    check("ck_events_external_order", sql`${table.externalLastOrder} >= 0`),
    check("ck_events_access_code", sql`${table.accessCodeNormalized} = upper(btrim(${table.accessCodeNormalized}))`),
    check("ck_events_closure_shape", sql`(${table.closureMode} IS NULL AND ${table.closureRequestedAt} IS NULL AND ${table.adminDeadlineAt} IS NULL) OR (${table.closureMode} IN ('immediate','controlled') AND ${table.closureRequestedAt} IS NOT NULL AND ${table.adminDeadlineAt} IS NOT NULL)`),
    check("ck_events_closure_deadline", sql`${table.closureMode} IS NULL OR (${table.closureMode} = 'immediate' AND ${table.adminDeadlineAt} = ${table.closureRequestedAt}) OR (${table.closureMode} = 'controlled' AND ${table.closureRequestedAt} < ${table.adminDeadlineAt} AND ${table.adminDeadlineAt} <= LEAST(${table.closureRequestedAt} + interval '1 hour', ${table.operationalDeadlineAt}))`),
  ]
```

## experience_templates

Fonte: [backend/src/database/schema/experience-templates.schema.ts](../../backend/src/database/schema/experience-templates.schema.ts#L18).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `name` | `varchar("name", { length: 160 }).notNull()` |
| `description` | `varchar("description", { length: 200 })` |
| `iconKey` | `text("icon_key", { enum: experienceTemplateIcons }).notNull()` |
| `defaultStations` | `jsonb("default_stations").$type<string[]>().notNull().default(sql&#96;'[]'::jsonb&#96;)` |
| `createdAt` | `timestamp("created_at", { withTimezone: true }).notNull()` |
| `updatedAt` | `timestamp("updated_at", { withTimezone: true }).notNull()` |
| `archivedAt` | `timestamp("archived_at", { withTimezone: true })` |

Integridade e índices:

```typescript
table => [
  check("ck_experience_templates_name", sql`char_length(${table.name}) > 0 AND
    ${table.name} COLLATE pg_catalog."C" = btrim(${table.name}, ${trimCharacters}) AND
    ${table.name} COLLATE pg_catalog."C" !~ '[[:cntrl:]]'`),
  check("ck_experience_templates_icon", sql`${table.iconKey} IN (${sql.raw(experienceTemplateIcons.map(key => "'" + key + "'").join(", "))})`),
  check("ck_experience_templates_default_stations", sql`CASE WHEN jsonb_typeof(${table.defaultStations}) = 'array'
    THEN jsonb_array_length(${table.defaultStations}) <= 100
      AND NOT jsonb_path_exists(${table.defaultStations}, '$[*] ? (@.type() != "string")')
    ELSE false END`),
  uniqueIndex(experienceTemplateNameIndex).on(experienceTemplateNameKey(table.name)),
  index("ix_experience_templates_created").on(table.createdAt, table.id),
]
```

## idempotency_operations

Fonte: [backend/src/database/schema/idempotency.schema.ts](../../backend/src/database/schema/idempotency.schema.ts#L17).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `actorUserId` | `uuid("actor_user_id").notNull()` |
| `operation` | `varchar("operation", { length: 80 }).notNull()` |
| `idempotencyKey` | `varchar("idempotency_key", { length: 128 }).notNull()` |
| `requestHash` | `char("request_hash", { length: 64 }).notNull()` |
| `status` | `varchar("status", { length: 20 }).notNull()` |
| `httpStatus` | `smallint("http_status")` |
| `resultReference` | `uuid("result_reference")` |
| `resultPayload` | `jsonb("result_payload")` |
| `createdAt` | `timestamp("created_at", { withTimezone: true, mode: "date" }).notNull()` |
| `expiresAt` | `timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull()` |
| `originSessionId` | `uuid("origin_session_id")` |
| `originAssurance` | `varchar("origin_assurance", { length: 20 }).notNull().default("legacy")` |
| `originEpochId` | `uuid("origin_epoch_id")` |
| `resultState` | `varchar("result_state", { length: 20 })` |
| `completedAt` | `timestamp("completed_at", { withTimezone: true, mode: "date" })` |
| `resultRetainUntil` | `timestamp("result_retain_until", { withTimezone: true, mode: "date" })` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_idempotency_actor_operation_key").on(table.actorUserId, table.operation, table.idempotencyKey),
    index("ix_idempotency_expires").on(table.expiresAt),
    // Exact absence receipt lookup; does not scan the staff actor's operation history.
    index("ix_idempotency_absence_receipt").on(table.actorUserId, table.resultReference)
      .where(sql`${table.operation} = 'absent_service_session' AND ${table.status} = 'completed' AND ${table.httpStatus} = 200`),
    check("ck_idempotency_status", sql`${table.status} IN ('in_progress','completed')`),
    check("ck_idempotency_http_status", sql`(${table.status} = 'in_progress' AND ${table.httpStatus} IS NULL) OR (${table.status} = 'completed' AND ${table.httpStatus} IS NOT NULL)`),
    // Etapa A: ainda não existe caminho autorizado para prova ou compactação.
    check("ck_idempotency_staff_preparation_disabled", sql`${table.originAssurance} = 'legacy' AND ${table.originSessionId} IS NULL AND ${table.originEpochId} IS NULL AND ${table.resultState} IS NULL AND ${table.completedAt} IS NULL AND ${table.resultRetainUntil} IS NULL`),
    foreignKey({ name: "fk_idempotency_actor", columns: [table.actorUserId], foreignColumns: [users.id] }),
  ]
```

## staff_idempotency_epochs

Fonte: [backend/src/database/schema/idempotency.schema.ts](../../backend/src/database/schema/idempotency.schema.ts#L53).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `controlsVersion` | `varchar("controls_version", { length: 80 }).notNull()` |
| `status` | `varchar("status", { length: 20 }).notNull().default("pending")` |
| `changeReference` | `varchar("change_reference", { length: 128 })` |
| `createdAt` | `timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()` |
| `activatedAt` | `timestamp("activated_at", { withTimezone: true, mode: "date" })` |
| `invalidatedAt` | `timestamp("invalidated_at", { withTimezone: true, mode: "date" })` |

Integridade e índices:

```typescript
(table) => [
    check("ck_staff_idempotency_epoch_pending", sql`${table.status} = 'pending' AND ${table.activatedAt} IS NULL AND ${table.invalidatedAt} IS NULL`),
    check("ck_staff_idempotency_epoch_version", sql`length(btrim(${table.controlsVersion})) > 0`),
  ]
```

## users

Fonte: [backend/src/database/schema/identity.schema.ts](../../backend/src/database/schema/identity.schema.ts#L21).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `name` | `varchar("name", { length: 150 }).notNull()` |
| `email` | `varchar("email", { length: 255 }).notNull()` |
| `passwordHash` | `text("password_hash").notNull()` |
| `emailVerifiedAt` | `instant("email_verified_at")` |
| `isActive` | `boolean("is_active").notNull().default(true)` |
| `createdAt` | `instant("created_at").notNull()` |
| `updatedAt` | `instant("updated_at").notNull()` |

Integridade e índices:

```typescript
(table) => [uniqueIndex("uq_users_email_ci").on(sql`lower(btrim(${table.email}))`)]
```

## questionnaire_versions

Fonte: [backend/src/database/schema/identity.schema.ts](../../backend/src/database/schema/identity.schema.ts#L36).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `version` | `varchar("version", { length: 40 }).notNull()` |
| `definition` | `jsonb("definition").notNull()` |
| `activatedAt` | `instant("activated_at")` |
| `createdAt` | `instant("created_at").notNull()` |

Integridade e índices:

```typescript
(table) => [unique("uq_questionnaire_versions_version").on(table.version)]
```

## profiles

Fonte: [backend/src/database/schema/identity.schema.ts](../../backend/src/database/schema/identity.schema.ts#L48).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `userId` | `uuid("user_id").primaryKey()` |
| `birthDate` | `date("birth_date", { mode: "string" }).notNull()` |
| `gender` | `varchar("gender", { length: 30 }).notNull()` |
| `otherGender` | `varchar("other_gender", { length: 100 })` |
| `education` | `varchar("education", { length: 30 }).notNull()` |
| `marketKnowledge` | `varchar("market_knowledge", { length: 50 }).notNull()` |
| `marketInterest` | `varchar("market_interest", { length: 50 }).notNull()` |
| `questionnaireVersionId` | `uuid("questionnaire_version_id").notNull()` |
| `completedAt` | `instant("completed_at").notNull()` |
| `createdAt` | `instant("created_at").notNull()` |
| `updatedAt` | `instant("updated_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    check("ck_profiles_gender", sql`${table.gender} IN ('Feminino','Masculino','Outro','Prefiro não informar')`),
    check("ck_profiles_other_gender", sql`(${table.gender} = 'Outro' AND ${table.otherGender} IS NOT NULL AND length(btrim(${table.otherGender})) BETWEEN 1 AND 100) OR (${table.gender} <> 'Outro' AND ${table.otherGender} IS NULL)`),
    check("ck_profiles_education", sql`${table.education} IN ('Fundamental','Médio','Superior','Pós-graduação','Prefiro não informar')`),
    check("ck_profiles_market_knowledge", sql`${table.marketKnowledge} IN ('Sim, conheço.','Conheço um pouco.','Não conheço.')`),
    check("ck_profiles_market_interest", sql`${table.marketInterest} IN ('Sim, tenho interesse.','Talvez — quero conhecer melhor.','Não tenho interesse.')`),
    foreignKey({ name: "fk_profiles_user", columns: [table.userId], foreignColumns: [users.id] }),
    foreignKey({ name: "fk_profiles_qversion", columns: [table.questionnaireVersionId], foreignColumns: [questionnaireVersions.id] }),
  ]
```

## games

Fonte: [backend/src/database/schema/identity.schema.ts](../../backend/src/database/schema/identity.schema.ts#L74).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `name` | `varchar("name", { length: 100 }).notNull()` |
| `isCurated` | `boolean("is_curated").notNull().default(false)` |
| `createdByUserId` | `uuid("created_by_user_id")` |
| `createdAt` | `instant("created_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    uniqueIndex("uq_games_name_ci").on(sql`lower(btrim(${table.name}))`),
    check("ck_games_name_nonempty", sql`length(btrim(${table.name})) >= 1`),
    foreignKey({ name: "fk_games_creator", columns: [table.createdByUserId], foreignColumns: [users.id] }).onDelete("set null"),
  ]
```

## user_games

Fonte: [backend/src/database/schema/identity.schema.ts](../../backend/src/database/schema/identity.schema.ts#L90).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `userId` | `uuid("user_id").notNull()` |
| `gameId` | `uuid("game_id").notNull()` |
| `createdAt` | `instant("created_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    primaryKey({ name: "pk_user_games", columns: [table.userId, table.gameId] }),
    index("ix_user_games_game").on(table.gameId),
    foreignKey({ name: "fk_user_games_user", columns: [table.userId], foreignColumns: [users.id] }),
    foreignKey({ name: "fk_user_games_game", columns: [table.gameId], foreignColumns: [games.id] }),
  ]
```

## external_entry_calls

Fonte: [backend/src/database/schema/participations.schema.ts](../../backend/src/database/schema/participations.schema.ts#L24).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `eventId` | `uuid("event_id").notNull()` |
| `participationId` | `uuid("participation_id").notNull()` |
| `calledByUserId` | `uuid("called_by_user_id")` |
| `calledAt` | `instant("called_at").notNull()` |
| `status` | `varchar("status", { length: 20 }).notNull()` |
| `resolvedByUserId` | `uuid("resolved_by_user_id")` |
| `resolvedAt` | `instant("resolved_at")` |
| `resolutionReason` | `varchar("resolution_reason", { length: 64 })` |

Integridade e índices:

```typescript
table => [
  uniqueIndex("uq_external_calls_pending_event").on(table.eventId).where(sql`${table.status} = 'pending'`),
  uniqueIndex("uq_external_calls_pending_participation").on(table.participationId).where(sql`${table.status} = 'pending'`),
  index("ix_external_calls_participation_time").on(table.participationId, table.calledAt),
  foreignKey({ name: "fk_external_calls_event", columns: [table.eventId], foreignColumns: [events.id] }),
  foreignKey({ name: "fk_external_calls_participation_event", columns: [table.participationId, table.eventId], foreignColumns: [participations.id, participations.eventId] }),
  foreignKey({ name: "fk_external_calls_caller", columns: [table.calledByUserId], foreignColumns: [users.id] }).onDelete("set null"),
  foreignKey({ name: "fk_external_calls_resolver", columns: [table.resolvedByUserId], foreignColumns: [users.id] }).onDelete("set null"),
  check("ck_external_calls_status", sql`${table.status} IN ('pending','confirmed','absent','removed','canceled')`),
  check("ck_external_calls_resolution", sql`(${table.status} = 'pending' AND ${table.resolvedAt} IS NULL AND ${table.resolvedByUserId} IS NULL AND ${table.resolutionReason} IS NULL) OR (${table.status} <> 'pending' AND ${table.resolvedAt} IS NOT NULL AND ${table.resolutionReason} IS NOT NULL AND length(btrim(${table.resolutionReason})) > 0 AND ${table.resolvedAt} >= ${table.calledAt})`),
]
```

## participations

Fonte: [backend/src/database/schema/participations.schema.ts](../../backend/src/database/schema/participations.schema.ts#L41).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `userId` | `uuid("user_id").notNull()` |
| `eventId` | `uuid("event_id").notNull()` |
| `status` | `varchar("status", { length: 20 }).notNull()` |
| `joinedAt` | `instant("joined_at").notNull()` |
| `externalQueueOrder` | `bigint("external_queue_order", { mode: "bigint" })` |
| `arenaEnteredAt` | `instant("arena_entered_at")` |
| `finishedAt` | `instant("finished_at")` |
| `finishReason` | `varchar("finish_reason", { length: 40 })` |
| `currentQueueEntryId` | `uuid("current_queue_entry_id")` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_participations_id_event").on(table.id, table.eventId),
    uniqueIndex("uq_participations_one_current_user").on(table.userId).where(sql`${table.status} IN ('waiting','active')`),
    unique("uq_participations_event_external_order").on(table.eventId, table.externalQueueOrder),
    index("ix_participations_event_status").on(table.eventId, table.status),
    index("ix_participations_user_joined").on(table.userId, table.joinedAt),
    check("ck_participations_status", sql`${table.status} IN ('waiting','active','finished','canceled')`),
    check("ck_participations_terminal", sql`(${table.status} IN ('waiting','active') AND ${table.finishedAt} IS NULL AND ${table.finishReason} IS NULL) OR (${table.status} IN ('finished','canceled') AND ${table.finishedAt} IS NOT NULL AND ${table.finishReason} IS NOT NULL)`),
    check("ck_participations_waiting_arena", sql`${table.status} <> 'waiting' OR ${table.arenaEnteredAt} IS NULL`),
    check("ck_participations_external_order", sql`${table.externalQueueOrder} IS NULL OR ${table.externalQueueOrder} > 0`),
    foreignKey({ name: "fk_participations_user", columns: [table.userId], foreignColumns: [users.id] }),
    foreignKey({ name: "fk_participations_event", columns: [table.eventId], foreignColumns: [events.id] }),
  ]
```

## queue_entries

Fonte: [backend/src/database/schema/participations.schema.ts](../../backend/src/database/schema/participations.schema.ts#L71).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `participationId` | `uuid("participation_id").notNull()` |
| `eventId` | `uuid("event_id").notNull()` |
| `experienceId` | `uuid("experience_id").notNull()` |
| `queueOrder` | `bigint("queue_order", { mode: "bigint" }).notNull()` |
| `status` | `varchar("status", { length: 20 }).notNull()` |
| `enteredAt` | `instant("entered_at").notNull()` |
| `closedAt` | `instant("closed_at")` |
| `closeReason` | `varchar("close_reason", { length: 40 })` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_queue_entries_id_participation").on(table.id, table.participationId),
    unique("uq_queue_entries_id_experience").on(table.id, table.experienceId),
    unique("uq_queue_entries_experience_order").on(table.experienceId, table.queueOrder),
    uniqueIndex("uq_queue_entries_one_active_participation").on(table.participationId).where(sql`${table.status} IN ('waiting','called')`),
    index("ix_queue_entries_fifo").on(table.experienceId, table.queueOrder, table.id).where(sql`${table.status} = 'waiting'`),
    // Bounded participant-result polling; active entries and voluntary exits are excluded.
    index("ix_queue_entries_participation_closed").on(table.participationId, table.closedAt.desc().nullsFirst(), table.id.desc().nullsFirst())
      .where(sql`${table.status} = 'closed' AND ${table.closeReason} IN ('completed','absent','staff_queue_removed')`),
    check("ck_queue_entries_status", sql`${table.status} IN ('waiting','called','closed')`),
    check("ck_queue_entries_order", sql`${table.queueOrder} > 0`),
    check("ck_queue_entries_closed", sql`(${table.status} = 'closed' AND ${table.closedAt} IS NOT NULL AND ${table.closeReason} IS NOT NULL) OR (${table.status} IN ('waiting','called') AND ${table.closedAt} IS NULL AND ${table.closeReason} IS NULL)`),
    foreignKey({ name: "fk_queue_entries_participation_event", columns: [table.participationId, table.eventId], foreignColumns: [participations.id, participations.eventId] }),
    foreignKey({ name: "fk_queue_entries_experience_event", columns: [table.experienceId, table.eventId], foreignColumns: [experiences.id, experiences.eventId] }),
  ]
```

## service_sessions

Fonte: [backend/src/database/schema/participations.schema.ts](../../backend/src/database/schema/participations.schema.ts#L101).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `queueEntryId` | `uuid("queue_entry_id").notNull()` |
| `experienceId` | `uuid("experience_id").notNull()` |
| `stationId` | `uuid("station_id").notNull()` |
| `calledByUserId` | `uuid("called_by_user_id")` |
| `calledAt` | `instant("called_at").notNull()` |
| `status` | `varchar("status", { length: 20 }).notNull()` |
| `resolvedByUserId` | `uuid("resolved_by_user_id")` |
| `resolvedAt` | `instant("resolved_at")` |
| `cancelReason` | `varchar("cancel_reason", { length: 40 })` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_service_sessions_queue_entry").on(table.queueEntryId),
    uniqueIndex("uq_service_sessions_pending_station").on(table.stationId).where(sql`${table.status} = 'pending'`),
    index("ix_service_sessions_experience_status_called").on(table.experienceId, table.status, table.calledAt),
    index("ix_service_sessions_resolved").on(table.resolvedAt),
    check("ck_service_sessions_status", sql`${table.status} IN ('pending','completed','absent','canceled')`),
    check("ck_service_sessions_resolution", sql`(${table.status} = 'pending' AND ${table.resolvedAt} IS NULL AND ${table.resolvedByUserId} IS NULL AND ${table.cancelReason} IS NULL) OR (${table.status} IN ('completed','absent') AND ${table.resolvedAt} IS NOT NULL AND ${table.cancelReason} IS NULL) OR (${table.status} = 'canceled' AND ${table.resolvedAt} IS NOT NULL AND ${table.cancelReason} IS NOT NULL)`),
    foreignKey({ name: "fk_service_sessions_called_by", columns: [table.calledByUserId], foreignColumns: [users.id] }).onDelete("set null"),
    foreignKey({ name: "fk_service_sessions_resolved_by", columns: [table.resolvedByUserId], foreignColumns: [users.id] }).onDelete("set null"),
    foreignKey({ name: "fk_service_sessions_queue_experience", columns: [table.queueEntryId, table.experienceId], foreignColumns: [queueEntries.id, queueEntries.experienceId] }),
    foreignKey({ name: "fk_service_sessions_station_experience", columns: [table.stationId, table.experienceId], foreignColumns: [stations.id, stations.experienceId] }),
  ]
```

## evaluations

Fonte: [backend/src/database/schema/participations.schema.ts](../../backend/src/database/schema/participations.schema.ts#L129).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `participationId` | `uuid("participation_id").notNull()` |
| `rating` | `smallint("rating").notNull()` |
| `comment` | `text("comment")` |
| `submittedAt` | `instant("submitted_at").notNull()` |
| `updatedAt` | `instant("updated_at").notNull()` |
| `firstCommentAt` | `instant("first_comment_at")` |

Integridade e índices:

```typescript
(table) => [
    unique("uq_evaluations_participation").on(table.participationId),
    check("ck_evaluations_rating", sql`${table.rating} BETWEEN 1 AND 5`),
    foreignKey({ name: "fk_evaluations_participation", columns: [table.participationId], foreignColumns: [participations.id] }),
  ]
```

## participation_profile_snapshots

Fonte: [backend/src/database/schema/participations.schema.ts](../../backend/src/database/schema/participations.schema.ts#L147).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `participationId` | `uuid("participation_id").primaryKey()` |
| `questionnaireVersionId` | `uuid("questionnaire_version_id").notNull()` |
| `answers` | `jsonb("answers").notNull()` |
| `gamesSnapshot` | `jsonb("games_snapshot").notNull()` |
| `ageBandAtEvent` | `varchar("age_band_at_event", { length: 30 })` |
| `capturedAt` | `instant("captured_at").notNull()` |

Integridade e índices:

```typescript
(table) => [
    index("ix_snapshots_questionnaire_version").on(table.questionnaireVersionId),
    foreignKey({ name: "fk_snapshots_participation", columns: [table.participationId], foreignColumns: [participations.id] }),
    foreignKey({ name: "fk_snapshots_qversion", columns: [table.questionnaireVersionId], foreignColumns: [questionnaireVersions.id] }),
  ]
```

## push_installations

Fonte: [backend/src/database/schema/push-installations.schema.ts](../../backend/src/database/schema/push-installations.schema.ts#L7).

| Propriedade Drizzle | Declaração completa da coluna |
| --- | --- |
| `id` | `uuid("id").primaryKey()` |
| `userId` | `uuid("user_id").notNull()` |
| `sessionId` | `uuid("session_id").notNull()` |
| `secretHash` | `char("secret_hash", { length: 64 }).notNull()` |
| `token` | `text("token").notNull()` |
| `tokenHash` | `char("token_hash", { length: 64 }).notNull()` |
| `platform` | `varchar("platform", { length: 7 }).notNull()` |
| `projectId` | `uuid("project_id").notNull()` |
| `revision` | `bigint("revision", { mode: "bigint" }).notNull()` |
| `bindingId` | `uuid("binding_id").notNull()` |
| `status` | `varchar("status", { length: 7 }).notNull()` |
| `createdAt` | `instant("created_at").notNull()` |
| `updatedAt` | `instant("updated_at").notNull()` |

Integridade e índices:

```typescript
t => [
  foreignKey({ name: "fk_push_installations_user", columns: [t.userId], foreignColumns: [users.id] }),
  foreignKey({ name: "fk_push_installations_session", columns: [t.sessionId, t.userId], foreignColumns: [sessions.id, sessions.userId] }),
  uniqueIndex("uq_push_installations_active_user").on(t.userId).where(sql`${t.status}='active'`),
  uniqueIndex("uq_push_installations_active_token").on(t.tokenHash).where(sql`${t.status}='active'`),
  check("ck_push_installations_status", sql`${t.status} IN ('active','revoked')`),
  check("ck_push_installations_platform", sql`${t.platform} IN ('android','ios')`),
  check("ck_push_installations_revision", sql`${t.revision}>0 AND ${t.revision}<=9007199254740991`),
  check("ck_push_installations_hashes", sql`${t.secretHash} ~ '^[0-9a-f]{64}$' AND ${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
  check("ck_push_installations_token", sql`${t.token} ~ '^(Expo|Exponent)PushToken\\[[A-Za-z0-9_-]+\\]$' AND length(${t.token})<=256`),
  check("ck_push_installations_time", sql`${t.updatedAt}>=${t.createdAt}`),
]
```

## Histórico completo de migrations

Journal e snapshots em [backend/drizzle/meta/_journal.json](../../backend/drizzle/meta/_journal.json). Hash SHA-256 abaixo calculado dos bytes SQL locais durante esta inspeção, não consultado no banco. LF/CRLF podem alterar o hash físico sem alterar a semântica; autenticar os bytes históricos e nunca editar o registro físico para contornar divergência. Os nomes resumem a finalidade; o SQL linkado é a definição completa.

| Migration | Timestamp do journal | SHA-256 dos bytes SQL locais |
| --- | ---: | --- |
| [0001_identity_profile](../../backend/drizzle/0001_identity_profile.sql) | 1792459201217 | `850109da6e361a376880af6acfcf13d3611063e7907165ecfe57ac5432f5865c` |
| [0002_events_base](../../backend/drizzle/0002_events_base.sql) | 1792459202525 | `a90eb770198928fb5d2d99b85a07848a27bfa12e55aa3c6d0d95c43bbea33a5b` |
| [0003_credentials_roles](../../backend/drizzle/0003_credentials_roles.sql) | 1792459203911 | `f26f072b631608a049a03aa3fb442e0efba8deb4bbaf631b34f75c0238741e7c` |
| [0004_event_operations](../../backend/drizzle/0004_event_operations.sql) | 1792459205348 | `cb0fb744980d4d384e0c23c5564a3814770a7cabb5e411781c08206e1d9d9968` |
| [0005_idempotency](../../backend/drizzle/0005_idempotency.sql) | 1792459206746 | `9bd439717ea25ee3b4cf7ef5921000c917f490f96d28cdc29c8dd65cb9e0d357` |
| [0006_admin_2fa_login](../../backend/drizzle/0006_admin_2fa_login.sql) | 1794000000000 | `19c61094ccf2bee53e261fb2c59b8e6ddba0e9540cc47e3e8aa95aa6ff8bdc35` |
| [0007_staff_idempotency_preparation](../../backend/drizzle/0007_staff_idempotency_preparation.sql) | 1794200000000 | `1b2fc5e493c7487cc15159175e817dbd85e890029fa89fd1eec2bfe8bc3722e4` |
| [0008_external_entry_calls](../../backend/drizzle/0008_external_entry_calls.sql) | 1794412800000 | `6ab11cff77cf0feb2e305a15bb1fafbc21071c371e9e8bab216da3b4172a71eb` |
| [0009_experience_templates](../../backend/drizzle/0009_experience_templates.sql) | 1796212800000 | `da259a3b79c6b939ce9f7c92ff637a2db8b19b66a14485423cfdf5462682f4be` |
| [0010_admin_totp_enrollment](../../backend/drizzle/0010_admin_totp_enrollment.sql) | 1796385600000 | `3f542cdd876994d500b8f8d99fdbf1f915286d855ff9311c66e47c12f1b1242f` |
| [0011_push_installations](../../backend/drizzle/0011_push_installations.sql) | 1796385600001 | `a20bb7716ffd27d96cd12078350adc219a0b1b0c5273763490c7da1046397790` |
| [0012_queue_recent_results_index](../../backend/drizzle/0012_queue_recent_results_index.sql) | 1796385600002 | `ba756acc766973c514e5aea61294f1a22cdd0db8c7c7aaea9ded8ab0a796fd60` |
| [0013_event_presentation](../../backend/drizzle/0013_event_presentation.sql) | 1796385600003 | `e23e226f7b113a4309f7ebea1bd5eb144d797d15086a9a164b34f0d1d7dd50c2` |
| [0014_template_default_stations](../../backend/drizzle/0014_template_default_stations.sql) | 1796385600004 | `6b1446abc4dffe339fc324186d38d44890d3894de0a91d17e9b3ea7c32aa9739` |

### Snapshots e encadeamento

O checkout usa numeração de snapshots que não coincide integralmente com os prefixos das migrations: 0000–0004 correspondem à evolução inicial; há saltos na numeração posterior. Portanto, não se associa snapshot e SQL apenas pelo nome. A sequência id/prevId abaixo foi lida diretamente dos JSONs; não criar arquivos para preencher lacunas numéricas. O snapshot final 0014 inclui as 28 tabelas, apresentação de evento e estações padrão. O Drizzle check anterior foi aprovado na campanha aplicável; não foi repetido nesta revisão.

| Snapshot existente | ID | prevId | Tabelas |
| --- | --- | --- | ---: |
| [0000_snapshot.json](../../backend/drizzle/meta/0000_snapshot.json) | `b59028da-b2d9-49a1-a8e2-74a0e574e47d` | `00000000-0000-0000-0000-000000000000` | 5 |
| [0001_snapshot.json](../../backend/drizzle/meta/0001_snapshot.json) | `932d6c1d-114b-4cd1-b9d6-000404db05d4` | `b59028da-b2d9-49a1-a8e2-74a0e574e47d` | 6 |
| [0002_snapshot.json](../../backend/drizzle/meta/0002_snapshot.json) | `56874218-1c1e-41c8-8c82-d2a972c41f67` | `932d6c1d-114b-4cd1-b9d6-000404db05d4` | 15 |
| [0003_snapshot.json](../../backend/drizzle/meta/0003_snapshot.json) | `bf5d7846-2c0a-4bac-9b56-f5a5a19622b9` | `56874218-1c1e-41c8-8c82-d2a972c41f67` | 22 |
| [0004_snapshot.json](../../backend/drizzle/meta/0004_snapshot.json) | `75a960c4-0213-48f4-9edd-2b63d6a21c87` | `bf5d7846-2c0a-4bac-9b56-f5a5a19622b9` | 23 |
| [0006_snapshot.json](../../backend/drizzle/meta/0006_snapshot.json) | `4be3a039-249b-4e41-9edd-124d3b188ff0` | `75a960c4-0213-48f4-9edd-2b63d6a21c87` | 25 |
| [0007_snapshot.json](../../backend/drizzle/meta/0007_snapshot.json) | `9a49cee9-a8f7-45ee-8a7d-c92306302bb1` | `4be3a039-249b-4e41-9edd-124d3b188ff0` | 26 |
| [0008_snapshot.json](../../backend/drizzle/meta/0008_snapshot.json) | `c3f1baa7-4cdd-4a75-8ef8-fabf40382fb1` | `9a49cee9-a8f7-45ee-8a7d-c92306302bb1` | 27 |
| [0009_snapshot.json](../../backend/drizzle/meta/0009_snapshot.json) | `ab85dff5-53ea-4205-9791-26b0a3bea4d2` | `c3f1baa7-4cdd-4a75-8ef8-fabf40382fb1` | 27 |
| [0010_snapshot.json](../../backend/drizzle/meta/0010_snapshot.json) | `649e5e7c-3905-4d21-a85a-ae3cf2664997` | `ab85dff5-53ea-4205-9791-26b0a3bea4d2` | 28 |
| [0011_snapshot.json](../../backend/drizzle/meta/0011_snapshot.json) | `facd1ca2-795c-4935-8cef-c58d9ff5ffd5` | `649e5e7c-3905-4d21-a85a-ae3cf2664997` | 28 |
| [0013_snapshot.json](../../backend/drizzle/meta/0013_snapshot.json) | `d85b624f-3df2-422f-ac3b-025f3d149698` | `facd1ca2-795c-4935-8cef-c58d9ff5ffd5` | 28 |
| [0014_snapshot.json](../../backend/drizzle/meta/0014_snapshot.json) | `32f2c693-2a73-4dc9-aec2-8dcc039865ea` | `d85b624f-3df2-422f-ac3b-025f3d149698` | 28 |

## Objetos SQL adicionais e preservação

Além das declarações Drizzle, as migrations criam/revisam funções e triggers. A lista relaciona cada declaração na ordem histórica; declarações posteriores podem substituir as anteriores. Não são objetos autenticados num servidor nesta revisão. Confira o corpo SQL e o encadeamento antes de manutenção.

| Migration | Declarações de função/trigger |
| --- | --- |
| [backend/drizzle/0001_identity_profile.sql](../../backend/drizzle/0001_identity_profile.sql) | Sem declaração CREATE FUNCTION/TRIGGER |
| [backend/drizzle/0002_events_base.sql](../../backend/drizzle/0002_events_base.sql) | `CREATE FUNCTION prevent_event_access_code_change`; `CREATE TRIGGER tr_events_access_code_immutable` |
| [backend/drizzle/0003_credentials_roles.sql](../../backend/drizzle/0003_credentials_roles.sql) | Sem declaração CREATE FUNCTION/TRIGGER |
| [backend/drizzle/0004_event_operations.sql](../../backend/drizzle/0004_event_operations.sql) | Sem declaração CREATE FUNCTION/TRIGGER |
| [backend/drizzle/0005_idempotency.sql](../../backend/drizzle/0005_idempotency.sql) | Sem declaração CREATE FUNCTION/TRIGGER |
| [backend/drizzle/0006_admin_2fa_login.sql](../../backend/drizzle/0006_admin_2fa_login.sql) | Sem declaração CREATE FUNCTION/TRIGGER |
| [backend/drizzle/0007_staff_idempotency_preparation.sql](../../backend/drizzle/0007_staff_idempotency_preparation.sql) | `CREATE FUNCTION "public"."staff_idempotency_preparation_guard"`; `CREATE TRIGGER "tr_staff_idempotency_preparation_guard"` |
| [backend/drizzle/0008_external_entry_calls.sql](../../backend/drizzle/0008_external_entry_calls.sql) | `CREATE FUNCTION public.protect_external_entry_call`; `CREATE TRIGGER protect_external_entry_call`; `CREATE FUNCTION public.resolve_external_call_on_participation`; `CREATE TRIGGER resolve_external_call_on_participation`; `CREATE FUNCTION public.check_external_call_integrity`; `CREATE CONSTRAINT TRIGGER check_external_call_integrity`; `CREATE CONSTRAINT TRIGGER check_external_call_participation`; `CREATE CONSTRAINT TRIGGER check_external_call_event`; `CREATE FUNCTION public.prevent_external_calls_truncate`; `CREATE TRIGGER prevent_external_calls_truncate` |
| [backend/drizzle/0009_experience_templates.sql](../../backend/drizzle/0009_experience_templates.sql) | `CREATE FUNCTION "public"."prevent_experience_template_link_change"`; `CREATE TRIGGER "tr_experience_template_link_immutable"`; `CREATE FUNCTION "public"."require_active_experience_template"`; `CREATE TRIGGER "tr_experience_template_must_be_active"` |
| [backend/drizzle/0010_admin_totp_enrollment.sql](../../backend/drizzle/0010_admin_totp_enrollment.sql) | Sem declaração CREATE FUNCTION/TRIGGER |
| [backend/drizzle/0011_push_installations.sql](../../backend/drizzle/0011_push_installations.sql) | Sem declaração CREATE FUNCTION/TRIGGER |
| [backend/drizzle/0012_queue_recent_results_index.sql](../../backend/drizzle/0012_queue_recent_results_index.sql) | Sem declaração CREATE FUNCTION/TRIGGER |
| [backend/drizzle/0013_event_presentation.sql](../../backend/drizzle/0013_event_presentation.sql) | Sem declaração CREATE FUNCTION/TRIGGER |
| [backend/drizzle/0014_template_default_stations.sql](../../backend/drizzle/0014_template_default_stations.sql) | Sem declaração CREATE FUNCTION/TRIGGER |

0011 criou push_installations e índices/constraint de sessão; 0012 indexou resultados recentes; 0013 adicionou events.icon_key/location e check de ícone; 0014 adicionou experience_templates.default_stations com default [] e check de array de strings até 100 itens. A R2.13 altera somente predicado de serviço, usando arena_entered_at existente; dispensa migration.

Nenhuma migration foi aplicada ou editada nesta consolidação. A presença de 14 entradas no checkout e o relato do operador sobre o desenvolvimento não substituem o preflight por banco. Guardas de campanhas históricas podem exigir prefixos específicos e não devem ser alargadas automaticamente. Relações e transações estão descritas na [Arquitetura](ARQUITETURA_BACKEND_ARENAGO.md).
