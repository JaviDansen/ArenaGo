import { sql } from "drizzle-orm";
import { check, index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

export const experienceTemplateIcons = [
  "music", "gamepad", "fighting", "computer", "vr", "racing",
  "competition", "target", "sports", "strategy", "arcade", "other",
] as const;

// ECMAScript trim whitespace and line terminators, expressed as a PostgreSQL Unicode literal.
const trimCharacters = sql.raw(String.raw`U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'`);

/** Lowercase in the neutral ICU locale, then compare the resulting text byte for byte. */
export const experienceTemplateNameKey = (value: import("drizzle-orm").SQLWrapper) =>
  sql`(lower(${value} COLLATE pg_catalog."und-x-icu") COLLATE pg_catalog."C")`;

export const experienceTemplateNameIndex = "uq_experience_templates_name_ci";

export const experienceTemplates = pgTable("experience_templates", {
  id: uuid("id").primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  description: varchar("description", { length: 200 }),
  iconKey: text("icon_key", { enum: experienceTemplateIcons }).notNull(),
  defaultStations: jsonb("default_stations").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
}, table => [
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
]);
