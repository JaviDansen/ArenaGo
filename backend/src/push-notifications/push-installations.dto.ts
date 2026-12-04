import { z } from "zod";

export const installationParams = z.object({ installationId: z.uuid() }).strict();
export const installationBody = z.object({
  provider: z.literal("expo"), platform: z.enum(["android", "ios"]), projectId: z.uuid(),
  token: z.string().max(256).regex(/^(?:Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$/),
  // Prova local aleatória; nunca retornada ou registrada. ID/token não concedem posse.
  installationSecret: z.string().regex(/^[a-f0-9]{64}$/),
  revision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
}).strict();
export type InstallationInput = z.infer<typeof installationBody>;
export const installationDelete = z.object({ bindingId: z.uuid() }).strict();
