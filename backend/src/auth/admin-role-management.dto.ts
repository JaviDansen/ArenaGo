import { z } from "zod";
import { normalizeEmail } from "./auth.dto";
import { operationUuid } from "../common/http/operation-validation";

const email = z.string().transform(normalizeEmail).refine(value =>
  value.length > 0 && value.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
"Informe um e-mail válido de até 255 caracteres.");

export const grantAdminRoleBody = z.discriminatedUnion("role", [
  z.object({ role: z.literal("admin"), email, eventId: z.null().optional() }).strict(),
  z.object({ role: z.literal("staff"), email, eventId: operationUuid }).strict(),
]);

export const revokeAdminRoleBody = z.object({ grantId: operationUuid }).strict();

export const listGlobalAdminsQuery = z.object({ cursor: operationUuid.optional() }).strict();
export const lookupAdminAccountBody = z.object({ email }).strict();
const adminAccountFields = {
  name: z.string(),
  email: z.string(),
  active: z.boolean(),
  emailVerified: z.boolean(),
  totpActive: z.boolean(),
};
export const globalAdminListResponse = z.object({
  items: z.array(z.object({ ...adminAccountFields, grantId: operationUuid, isSelf: z.boolean() }).strict()),
  total: z.number().int().nonnegative(),
  nextCursor: operationUuid.nullable(),
}).strict();
export const adminAccountLookupResponse = z.object({
  account: z.object({ ...adminAccountFields, isAdmin: z.boolean() }).strict().nullable(),
}).strict();

export const managedRoleView = z.object({
  id: operationUuid,
  userId: operationUuid,
  role: z.enum(["admin", "staff"]),
  eventId: operationUuid.nullable(),
  grantedAt: z.string().datetime({ offset: true }),
  revokedAt: z.string().datetime({ offset: true }).nullable(),
}).strict();

export const managedRoleResponse = z.object({ grant: managedRoleView }).strict();

export type GrantAdminRoleBody = z.infer<typeof grantAdminRoleBody>;
export type RevokeAdminRoleBody = z.infer<typeof revokeAdminRoleBody>;
