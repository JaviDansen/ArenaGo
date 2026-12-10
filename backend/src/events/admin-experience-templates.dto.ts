import { z } from "zod";
import { operationUuid } from "../common/http/operation-validation";
import { experienceTemplateIcons } from "../database/schema/experience-templates.schema";
import { isPreciseInstant } from "../evaluations/evaluation-read.dto";
import { configurationName, configurationQuery, configurationUnicodeReason } from "./admin-configuration.dto";

const name = configurationName(160);
const hasIsolatedSurrogate = (value: string) => [...value].some(char => {
  const code = char.codePointAt(0)!;
  return code >= 0xd800 && code <= 0xdfff;
});
const description = z.string().refine(value =>
  [...value].length <= 200 && !value.includes(String.fromCharCode(0)) && !hasIsolatedSurrogate(value), "Descrição inválida.");
const iconKey = z.enum(experienceTemplateIcons);
const instant = z.custom<string>(isPreciseInstant);
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const defaultStations = z.array(configurationName(120)).max(100)
  .refine(labels => new Set(labels).size === labels.length, "Use identificações distintas para as estações.");

export const templateView = z.object({
  id: operationUuid, name, description: description.nullable(), iconKey,
  createdAt: instant, updatedAt: instant, archivedAt: instant.nullable(), linkedEventCount: count,
  defaultStations: defaultStations.default(() => []),
}).strict();
export const templateResponse = z.object({ template: templateView }).strict();
export const templateCounts = z.object({ active: count, archived: count }).strict();
export const templateParams = z.object({ id: operationUuid }).strict();
export const createTemplateBody = z.object({ name, description: description.optional(), iconKey, defaultStations: defaultStations.optional() }).strict();
export const editTemplateBody = z.object({
  name: name.optional(), description: description.nullable().optional(), iconKey: iconKey.optional(), defaultStations: defaultStations.optional(),
}).strict().refine(body => body.name !== undefined || body.description !== undefined || body.iconKey !== undefined || body.defaultStations !== undefined,
  "Informe pelo menos um campo editável.");
export const transitionTemplateBody = z.object({
  reason: configurationUnicodeReason,
}).strict();
export const templateQuery = configurationQuery.pick({ limit: true, cursor: true }).extend({
  status: z.enum(["active", "archived"]).default("active"),
  search: z.string().trim().refine(value => [...value].length <= 160 &&
    ![...value].some(char => {
      const code = char.codePointAt(0)!;
      return code <= 0x1f || code === 0x7f;
    }) && !hasIsolatedSurrogate(value), "Busca inválida.").optional(),
}).strict();

export type TemplatePage = z.infer<typeof templateQuery>;
export type TemplateView = z.infer<typeof templateView>;
export type TemplateMutation =
  | { action: "create"; id?: never; body: z.infer<typeof createTemplateBody> }
  | { action: "edit"; id: string; body: z.infer<typeof editTemplateBody> }
  | { action: "archive" | "reactivate"; id: string; body: z.infer<typeof transitionTemplateBody> };
