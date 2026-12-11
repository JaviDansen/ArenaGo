import "reflect-metadata";
import assert from "node:assert/strict";
import { devNull } from "node:os";
import { before, after, test } from "node:test";
import { Module, type INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { PgDialect } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import supertest from "supertest";
import { ProblemDetailsExceptionFilter } from "../../src/common/errors/problem-details.filter";
import { ProblemException } from "../../src/common/errors/problem.exception";
import * as schema from "../../src/database/schema";
import { createTemplateBody, editTemplateBody, templateQuery, transitionTemplateBody } from "../../src/events/admin-experience-templates.dto";
import type { AdminExperienceTemplatesService } from "../../src/events/admin-experience-templates.service";
import { encodeConfigurationCursor } from "../../src/events/admin-configuration.dto";
import { failConfiguration } from "../../src/events/admin-configuration.problem";

const id = "abcdef00-0000-4000-8000-000000000001";
const actor = { userId: "abcdef00-0000-4000-8000-000000000002", sessionId: "abcdef00-0000-4000-8000-000000000003" };
const at = "2026-12-02T15:00:00.123456Z";
const root = "/api/v1/admin/experience-templates";
const template = { id, name: "Dança  Arcade", description: null, iconKey: "music",
  createdAt: at, updatedAt: at, archivedAt: null, linkedEventCount: 0, defaultStations: [] };
const body = { name: template.name, iconKey: "music" };
let catalog: typeof import("../../src/events/admin-experience-templates.service");

test("R1.2 normaliza estações padrão e distingue omissão de remoção integral", () => {
  assert.deepEqual(createTemplateBody.parse({ ...body, defaultStations: ["  Mesa 1 ", "Mesa 2"] }).defaultStations, ["Mesa 1", "Mesa 2"]);
  assert.deepEqual(editTemplateBody.parse({ defaultStations: [] }), { defaultStations: [] });
  assert.equal(createTemplateBody.parse(body).defaultStations, undefined);
  for (const labels of [["Mesa", " Mesa "], [""], ["x".repeat(121)], Array.from({length: 101}, (_, i) => String(i))]) {
    assert.equal(editTemplateBody.safeParse({ defaultStations: labels }).success, false);
  }
});

test("ADMIN-08 textos contam pontos de código e conservam acentos e espaços internos", () => {
  assert.deepEqual(createTemplateBody.parse({ ...body, name: "\u00a0Dança  Arcade\u3000" }), body);
  assert.equal(createTemplateBody.safeParse({ ...body, name: "🎮".repeat(160), description: "🎮".repeat(200) }).success, true);
  for (const patch of [{ name: " " }, { name: "🎮".repeat(161) }, { name: "\ud800" },
    { description: "🎮".repeat(201) }, { description: "\0" }, { iconKey: "library:music" },
    { status: "archived" }, { archivedAt: at }, { linkedEventCount: 12 }, { id }, { createdAt: at }, { updatedAt: at }]) {
    assert.equal(createTemplateBody.safeParse({ ...body, ...patch }).success, false);
  }
  assert.deepEqual(editTemplateBody.parse({ description: null }), { description: null });
  for (const patch of [{}, { archive: true }, { archivedAt: null }, { name: "" }]) {
    assert.equal(editTemplateBody.safeParse(patch).success, false);
  }
});

test("ADMIN-08 rejeita exatamente controles e surrogates isolados nas buscas e descrições", () => {
  for (const code of [0, 1, 31, 127, 0xd800, 0xdfff]) {
    assert.equal(templateQuery.safeParse({ search: `A${String.fromCharCode(code)}B` }).success, false, String(code));
  }
  for (const code of [0, 0xd800, 0xdfff]) {
    assert.equal(createTemplateBody.safeParse({ ...body, description: `A${String.fromCharCode(code)}B` }).success, false);
  }
  for (const value of ["A🎮B", "A\u007fB", "A\u0001B"]) {
    assert.equal(createTemplateBody.safeParse({ ...body, description: value }).success, true);
  }
  assert.equal(templateQuery.safeParse({ search: "A🎮B" }).success, true);
});

test("ADMIN-08 justificativa conserva Unicode válido e recusa surrogates isolados", () => {
  for (const reason of ["Motivo \ud800", "Motivo \udfff"]) {
    assert.equal(transitionTemplateBody.safeParse({ reason }).success, false);
  }
  for (const reason of ["Alteração de programação", "Arena 🎮"]) {
    assert.deepEqual(transitionTemplateBody.parse({ reason: " " + reason + " " }), { reason });
  }
  assert.deepEqual(transitionTemplateBody.parse({}), {});
});

test("ADMIN-08 SQL mantém totais filtrados por pesquisa e conta vínculos só dos modelos da página", () => {
  const search = "d'_%\\  Â";
  const page = templateQuery.parse({ status: "archived", search, limit: "2", cursor: encodeConfigurationCursor(at, id) });
  const queries = catalog.templateListQueries(page);
  const dialect = new PgDialect();
  const totals = dialect.sqlToQuery(queries.counts), items = dialect.sqlToQuery(queries.items);
  assert.deepEqual(totals.params, [search]);
  assert.match(totals.sql, /FILTER \(WHERE t.archived_at IS NULL\).*active/s);
  assert.match(totals.sql, /FILTER \(WHERE t.archived_at IS NOT NULL\).*archived/s);
  assert.doesNotMatch(totals.sql, /WHERE[^\n]* AND t.archived_at|LIMIT|t.created_at/);
  assert.deepEqual(items.params, [search, at, id, 3]);
  assert.match(items.sql, /strpos\(/);
  assert.ok(!items.sql.includes(search));
  assert.match(items.sql, /AND t.archived_at IS NOT NULL AND \(t.created_at, t.id\) </);
  assert.match(items.sql, /count\(DISTINCT x.event_id\).*JOIN page/s);
  assert.match(items.sql, /ORDER BY t.created_at DESC, t.id DESC/);
  assert.equal(templateQuery.parse({}).status, "active");
  for (const input of [{ cursor: "not-a-cursor" }, { status: "all" }, { limit: "51" }, { unknown: "value" }]) {
    assert.equal(templateQuery.safeParse(input).success, false);
  }
});

test("ADMIN-08 mapeia somente a colisão do índice de nomes, inclusive quando encapsulada", () => {
  const { isTemplateNameConflict } = catalog;
  const duplicate = { code: "23505", constraint: "uq_experience_templates_name_ci" };
  assert.ok(isTemplateNameConflict(duplicate));
  assert.ok(isTemplateNameConflict(new Error("Drizzle", { cause: duplicate })));
  assert.equal(isTemplateNameConflict({ ...duplicate, constraint: "experience_templates_pkey" }), false);
  assert.equal(isTemplateNameConflict({ ...duplicate, code: "23514" }), false);
});

test("ADMIN-08 leitura real do serviço autoriza antes de listar em snapshot somente leitura", async () => {
  const statements: string[] = [];
  let secondFactor = true;
  const db = drizzle({ async query({ text }: { text: string }) {
    statements.push(text.trim());
    if (/^(begin|commit|rollback)/.test(text)) return { rows: [] };
    if (text.includes("SELECT u.is_active AS active")) {
      return { rows: [{ active: true, admin: true, valid: true, revoked: false, expired: false, secondFactor }] };
    }
    if (text.startsWith("SELECT count(*) FILTER")) return { rows: [{ active: "7", archived: "3" }] };
    if (text.startsWith("WITH page AS MATERIALIZED")) {
      return { rows: [{ ...template, linkedEventCount: "2" }, { ...template, id: actor.userId, linkedEventCount: "0" }] };
    }
    throw new Error("SQL não previsto no teste unitário.");
  } } as unknown as Client, { schema });
  const service = new catalog.AdminExperienceTemplatesService(db);
  const page = templateQuery.parse({ limit: "1" });
  const result = await service.list(actor, page);
  assert.deepEqual(result, { items: [{ ...template, linkedEventCount: 2 }],
    nextCursor: encodeConfigurationCursor(at, id), counts: { active: 7, archived: 3 } });
  assert.equal(statements[0], "begin isolation level repeatable read read only");
  assert.match(statements[1], /r.role='admin' AND r.event_id IS NULL AND r.revoked_at IS NULL/);
  assert.match(statements[2], /^SELECT count/);
  assert.match(statements[3], /^WITH page AS MATERIALIZED/);
  assert.deepEqual(statements.slice(4), ["commit"]);
  secondFactor = false;
  statements.length = 0;
  await assert.rejects(service.list(actor, page), { kind: "admin_2fa_required" });
  assert.equal(statements.length, 3);
  assert.equal(statements[2], "rollback");
});

type MutationInput = Parameters<AdminExperienceTemplatesService["mutate"]>[0];
const mutations: MutationInput[] = [];
let app: INestApplication;
let problemKind: Parameters<typeof failConfiguration>[0] | undefined;
const denyIfRequested = () => { if (problemKind) failConfiguration(problemKind); };

const isolatedEnvironment = {
  NODE_ENV: "test", DOTENV_CONFIG_PATH: devNull,
  DATABASE_URL: "postgresql://unused@127.0.0.1:1/unused", DATABASE_DIRECT_URL: undefined,
  JWT_SECRET: "a".repeat(32), JWT_TEMP_SECRET: "b".repeat(32),
};
const previousEnvironment = Object.keys(isolatedEnvironment).map(name => [name, process.env[name]] as const);

before(async () => {
  for (const [name, value] of Object.entries(isolatedEnvironment)) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
  catalog = await import("../../src/events/admin-experience-templates.service");
  const { AuthService } = await import("../../src/auth/auth.service");
  const { SessionAuthGuard } = await import("../../src/auth/session-auth.guard");
  const { AdminExperienceTemplatesController } = await import("../../src/events/admin-experience-templates.controller");
  const { AdminIdempotencyPolicy } = await import("../../src/events/admin-idempotency.policy");
  class CatalogHttpTestModule {}
  Module({
    controllers: [AdminExperienceTemplatesController],
    providers: [
      SessionAuthGuard,
      { provide: AdminIdempotencyPolicy, useValue: { expiresAt: () => new Date(at) } },
      { provide: AuthService, useValue: { authenticateBearerToken(token: string) {
        if (token !== "mock") throw new ProblemException({ status: 401, code: "INVALID_ACCESS_TOKEN",
          typeSlug: "invalid-access-token", title: "Token inválido", detail: "Token inválido." });
        return { ...actor, roles: ["admin"] };
      } } },
      { provide: catalog.AdminExperienceTemplatesService, useValue: {
        async list(caller: typeof actor, page: object) {
          assert.deepEqual(caller, actor);
          denyIfRequested();
          assert.deepEqual(page, { limit: 1, status: "archived", search: "Dança" });
          return { items: [{ ...template, archivedAt: at }], nextCursor: null, counts: { active: 7, archived: 3 } };
        },
        async detail(caller: typeof actor, uuid: string) {
          assert.deepEqual(caller, actor);
          assert.equal(uuid, id);
          denyIfRequested();
          return { template: { ...template, archivedAt: at } };
        },
        async mutate(input: MutationInput) {
          denyIfRequested();
          mutations.push(input);
          return { body: { template: { ...template, archivedAt: input.action === "archive" ? at : null } } };
        },
      } },
    ],
  })(CatalogHttpTestModule);
  app = await NestFactory.create(CatalogHttpTestModule, { logger: false });
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new ProblemDetailsExceptionFilter());
  await app.listen(0, "127.0.0.1");
});
after(async () => {
  try { await app?.close(); }
  finally {
    for (const [name, value] of previousEnvironment) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

const http = () => supertest(app.getHttpServer());
const auth = { Authorization: "Bearer mock", "Idempotency-Key": "mock-operation" };

test("ADMIN-08 HTTP roteia lista e detalhe com no-store e os totais completos", async () => {
  const list = await http().get(root).set(auth).query({ limit: 1, status: "archived", search: "Dança" }).expect(200);
  assert.equal(list.headers["cache-control"], "no-store");
  assert.deepEqual(list.body.counts, { active: 7, archived: 3 });
  assert.equal(list.body.items[0].id, id);
  const detail = await http().get(root + "/" + id).set(auth).expect(200);
  assert.equal(detail.headers["cache-control"], "no-store");
  assert.deepEqual(detail.body, { template: { ...template, archivedAt: at } });
});

test("ADMIN-08 HTTP despacha quatro comandos restritos, com ator e chave da requisição", async () => {
  await http().post(root).set(auth).send(body).expect(201);
  await http().patch(root + "/" + id).set(auth).send({ description: null }).expect(200);
  await http().post(root + "/" + id + "/archive").set(auth).send({ reason: "Mudança de programação" }).expect(200);
  await http().post(root + "/" + id + "/reactivate").set(auth).expect(200);
  assert.deepEqual(mutations.map(({ action, id: target, body, userId, sessionId, idempotencyKey }) =>
    ({ action, target, body, userId, sessionId, idempotencyKey })), [
    { ...actor, action: "create", target: undefined, body, idempotencyKey: "mock-operation" },
    { ...actor, action: "edit", target: id, body: { description: null }, idempotencyKey: "mock-operation" },
    { ...actor, action: "archive", target: id, body: { reason: "Mudança de programação" }, idempotencyKey: "mock-operation" },
    { ...actor, action: "reactivate", target: id, body: {}, idempotencyKey: "mock-operation" },
  ]);
  const before = mutations.length;
  await http().patch(root + "/" + id).set(auth).send({}).expect(400);
  await http().post(root).set("Authorization", auth.Authorization).send(body).expect(400);
  await http().post(root + "/" + id + "/archive").set(auth).send({ status: "active" }).expect(400);
  await http().get(root + "/invalid").set(auth).expect(400);
  await http().get(root).set(auth).query({ cursor: "broken" }).expect(400);
  await http().delete(root + "/" + id).set(auth).expect(404);
  assert.equal(mutations.length, before);
});

test("ADMIN-08 HTTP exige sessão e conserva códigos sanitizados de domínio", async () => {
  await http().get(root).expect(401);
  try {
    for (const [kind, status, code] of [
      ["account_inactive", 401, "ACCOUNT_DEACTIVATED"],
      ["admin_required", 403, "ADMIN_REQUIRED"],
      ["admin_2fa_required", 401, "ADMIN_2FA_REQUIRED"],
      ["resource_not_found", 404, "RESOURCE_NOT_FOUND"],
      ["template_archived", 409, "EXPERIENCE_TEMPLATE_ARCHIVED"],
      ["template_name_taken", 409, "EXPERIENCE_TEMPLATE_NAME_ALREADY_USED"],
      ["request_conflict", 409, "IDEMPOTENCY_KEY_REUSED"],
      ["in_progress", 409, "IDEMPOTENCY_IN_PROGRESS"],
    ] as const) {
      problemKind = kind;
      const response = await http().patch(root + "/" + id).set(auth).send({ name: "Outro" }).expect(status);
      assert.equal(response.body.code, code);
      assert.match(response.headers["content-type"], /application\/problem\+json/);
    }
  } finally { problemKind = undefined; }
});
