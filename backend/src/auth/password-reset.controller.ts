import { Body, Controller, Header, HttpCode, Inject, Post, Req } from "@nestjs/common";
import { z } from "zod";
import { ProblemException } from "../common/errors/problem.exception";
import { normalizeEmail, validateDto } from "./auth.dto";
import { extractClientMetadata } from "./client-metadata.util";
import { RESEND_PASSWORD_DELIVERY, type PasswordResetDelivery } from "./password-reset.mailer";
import { isResetToken, PASSWORD_RESET_MESSAGE, PasswordResetIpLimiter, PasswordResetService } from "./password-reset.service";
import type { AuthenticatedRequest } from "./session-auth.guard";

export const forgotPasswordSchema = z.object({ email: z.string().transform(normalizeEmail)
  .refine(value => value.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) }).strict();
export const resetPasswordSchema = z.object({ token: z.string().refine(isResetToken),
  password: z.string().min(8).max(128) }).strict();

@Controller("auth")
export class PasswordResetController {
  constructor(@Inject(PasswordResetService) private readonly resets: PasswordResetService,
    @Inject(PasswordResetIpLimiter) private readonly limiter: PasswordResetIpLimiter,
    @Inject(RESEND_PASSWORD_DELIVERY) private readonly delivery: PasswordResetDelivery) {}

  @Post("forgot-password")
  @Header("Cache-Control", "no-store")
  @Header("Pragma", "no-cache")
  @HttpCode(202)
  async request(@Body() body: unknown, @Req() request: AuthenticatedRequest) {
    const { email } = validateDto(forgotPasswordSchema, body);
    if (!this.delivery.isAvailable()) throw new ProblemException({ status: 503, code: "EMAIL_DELIVERY_UNAVAILABLE",
      typeSlug: "email-delivery-unavailable", title: "Envio indisponível", detail: "Tente solicitar a recuperação mais tarde." });
    const ip = extractClientMetadata(request).ipAddress ?? null;
    if (this.limiter.allow(ip)) {
      const issued = await this.resets.issue(email, ip);
      // Entrega após a decisão/commit, fora do tempo da resposta pública. Nenhum log de token ou destinatário.
      if (issued) setImmediate(() => { void this.delivery.send(issued.email, issued.token).catch(() => undefined); });
    }
    return { message: PASSWORD_RESET_MESSAGE };
  }

  @Post("reset-password")
  @Header("Cache-Control", "no-store")
  @Header("Pragma", "no-cache")
  @HttpCode(200)
  async reset(@Body() body: unknown, @Req() request: AuthenticatedRequest) {
    const dto = validateDto(resetPasswordSchema, body);
    if (!this.limiter.allow(extractClientMetadata(request).ipAddress ?? null, true)) {
      throw new ProblemException({ status: 429, code: "PASSWORD_RESET_RATE_LIMITED", typeSlug: "password-reset-rate-limited",
        title: "Muitas tentativas", detail: "Aguarde antes de tentar novamente." });
    }
    await this.resets.reset(dto.token, dto.password);
    return { reset: true, message: "Senha redefinida. Entre novamente com a nova senha." };
  }
}
