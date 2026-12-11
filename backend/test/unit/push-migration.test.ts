import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { test } from "node:test";
import { getTableConfig } from "drizzle-orm/pg-core";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { experienceTemplates, pushInstallations } from "../../src/database/schema";
import { checkoutMigrations } from "../integration/admin-event-operations-db-guard";

const localRequire = createRequire(__filename);
const fixtures = [localRequire("../../scripts/prepare-staff-homologation.cjs"),
  localRequire("../../scripts/prepare-staff-a4-homologation.cjs")];
const suffixTags = ["0010_admin_totp_enrollment", "0011_push_installations",
  "0012_queue_recent_results_index", "0013_event_presentation", "0014_template_default_stations"];

// Copies only migration text into an isolated temporary directory; never opens a DB.
function migrationCopy(work: (folder: string) => void) {
  const folder = mkdtempSync(join(tmpdir(), "arenago-p02-migration-"));
  try {
    mkdirSync(join(folder, "meta"));
    const source = resolve(__dirname, "../../drizzle");
    const journal = readFileSync(join(source, "meta/_journal.json"), "utf8");
    writeFileSync(join(folder, "meta/_journal.json"), journal);
    for (const snapshot of ["0011_snapshot.json", "0013_snapshot.json", "0014_snapshot.json"]) {
      writeFileSync(join(folder, "meta", snapshot), readFileSync(join(source, "meta", snapshot)));
    }
    for (const entry of JSON.parse(journal).entries) {
      writeFileSync(join(folder, `${entry.tag}.sql`), readFileSync(join(source, `${entry.tag}.sql`)));
    }
    work(folder);
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

for (const ending of ["\n", "\r\n"]) {
  test(`P02-C guardas aprovam sufixos em ${ending === "\n" ? "LF" : "CRLF"} sem normalizar hashes fisicos`, () => {
    migrationCopy(folder => {
      for (const tag of ["0009_experience_templates", ...suffixTags]) {
        const file = join(folder, `${tag}.sql`);
        writeFileSync(file, readFileSync(file, "utf8").replace(/\r\n/g, "\n").replace(/\n/g, ending));
      }
      const physical = readMigrationFiles({ migrationsFolder: folder }).slice(0, 9);
      assert.deepEqual(checkoutMigrations(folder), physical);
      assert.deepEqual(checkoutMigrations(folder, "current"), readMigrationFiles({ migrationsFolder: folder }));
      for (const fixture of fixtures) assert.deepEqual(fixture.expectedMigrations(folder),
        physical.map(m => ({ when: String(m.folderMillis), hash: m.hash })));
    });
  });
}
for (const tag of ["0009_experience_templates", ...suffixTags]) {
  test(`P02-C guardas recusam conteudo alterado em ${tag}, mesmo com fim de linha valido`, () => {
    migrationCopy(folder => {
      const file = join(folder, `${tag}.sql`);
      writeFileSync(file, readFileSync(file, "utf8") + "\n-- unauthorized change\n");
      assert.throws(() => checkoutMigrations(folder), /Journal do checkout incompatível/);
      const reason = tag.startsWith("0009") ? /Prefixo histórico.*divergente/ : /Sufixo do checkout não aprovado/;
      for (const fixture of fixtures) assert.throws(() => fixture.expectedMigrations(folder), reason);
    });
  });
}
test("P02-C guardas recusam journal fora de ordem apesar de hashes de SQL aprovados", () => {
  migrationCopy(folder => {
    const file = join(folder, "meta/_journal.json");
    const journal = JSON.parse(readFileSync(file, "utf8"));
    journal.entries[10].when = journal.entries[9].when;
    writeFileSync(file, JSON.stringify(journal));
    assert.throws(() => checkoutMigrations(folder), /Journal do checkout incompatível/);
    for (const fixture of fixtures) assert.throws(() => fixture.expectedMigrations(folder), /Journal incompatível/);
  });
});

test("REF03 guardas recusam migration desconhecida mesmo com journal contínuo e SQL presente", () => {
  migrationCopy(folder => {
    const file = join(folder, "meta/_journal.json");
    const journal = JSON.parse(readFileSync(file, "utf8"));
    journal.entries.push({ ...journal.entries[13], idx: 14, when: 1796385600005, tag: "0015_unknown" });
    writeFileSync(file, JSON.stringify(journal));
    writeFileSync(join(folder, "0015_unknown.sql"), "SELECT 1;");
    assert.throws(() => checkoutMigrations(folder), /Journal do checkout incompatível/);
    for (const fixture of fixtures) assert.throws(() => fixture.expectedMigrations(folder), /Journal incompatível/);
  });
});

test("REF03 guardas recusam quebra do encadeamento do snapshot 0013", () => {
  migrationCopy(folder => {
    const file = join(folder, "meta/0013_snapshot.json");
    const snapshot = JSON.parse(readFileSync(file, "utf8"));
    snapshot.prevId = snapshot.id;
    writeFileSync(file, JSON.stringify(snapshot));
    assert.throws(() => checkoutMigrations(folder), /Journal do checkout incompatível/);
    for (const fixture of fixtures) assert.throws(() => fixture.expectedMigrations(folder), /Snapshots.*divergentes/);
  });
});

test("R1.2 migration 0014 só acrescenta a lista de estações padrão ao catálogo", () => {
  const folder = resolve(__dirname, "../../drizzle");
  const previous = JSON.parse(readFileSync(join(folder, "meta/0013_snapshot.json"), "utf8"));
  const current = JSON.parse(readFileSync(join(folder, "meta/0014_snapshot.json"), "utf8"));
  const key = "public.experience_templates";
  assert.equal(current.prevId, previous.id);
  assert.notEqual(current.id, previous.id);
  const { default_stations, ...columns } = current.tables[key].columns;
  const { ck_experience_templates_default_stations, ...checkConstraints } = current.tables[key].checkConstraints;
  assert.deepEqual(default_stations, { name: "default_stations", type: "jsonb", primaryKey: false, notNull: true, default: "'[]'::jsonb" });
  assert.ok(ck_experience_templates_default_stations);
  assert.deepEqual({ ...current.tables, [key]: { ...current.tables[key], columns, checkConstraints } }, previous.tables);
  const config = getTableConfig(experienceTemplates);
  const column = config.columns.find(value => value.name === "default_stations");
  assert.ok(column?.notNull && column.hasDefault);
  assert.ok(config.checks.some(check => check.name === "ck_experience_templates_default_stations"));
});

test("P02-C migration 0011 tem journal contínuo, snapshot encadeado e nenhuma alteração histórica",()=>{
  const folder=resolve(__dirname,"../../drizzle");
  const json=(name:string)=>JSON.parse(readFileSync(resolve(folder,"meta",name),"utf8"));
  const journal=json("_journal.json"),previous=json("0009_snapshot.json"),current=json("0010_snapshot.json");
  assert.ok(journal.entries.length>=11);assert.equal(journal.entries[10].tag,"0011_push_installations");
  for(let i=0;i<journal.entries.length;i++){
    assert.equal(journal.entries[i].idx,i);if(i)assert.ok(journal.entries[i].when>journal.entries[i-1].when);
  }
  assert.equal(current.prevId,previous.id);assert.notEqual(current.id,previous.id);
  assert.equal(readMigrationFiles({migrationsFolder:folder})[10].folderMillis,journal.entries[10].when);
  for(const [key,value] of Object.entries(previous.tables))if(key!=="public.sessions")assert.deepEqual(current.tables[key],value);
  assert.deepEqual(current.tables["public.sessions"],{...previous.tables["public.sessions"],uniqueConstraints:{
    ...previous.tables["public.sessions"].uniqueConstraints,
    uq_sessions_id_user:{name:"uq_sessions_id_user",nullsNotDistinct:false,columns:["id","user_id"]},
  }});
  const config=getTableConfig(pushInstallations);
  assert.equal(config.indexes.length,2);assert.ok(config.indexes.every(i=>i.config.unique));
  const foreign=config.foreignKeys.find(f=>f.getName()==="fk_push_installations_session");
  assert.ok(foreign);assert.deepEqual(foreign.reference().columns.map(c=>c.name),["session_id","user_id"]);
  assert.deepEqual(foreign.reference().foreignColumns.map(c=>c.name),["id","user_id"]);
  assert.equal(config.checks.length,6);
});
