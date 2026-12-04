import { Body, Controller, Header, HttpCode, Inject, Post, Req } from "@nestjs/common";
import * as qrcodeModule from "qrcode-generator";
import { z } from "zod";
import type { AuthenticatedRequest } from "./session-auth.guard";
import { CurrentUser, CurrentUserId, RequireSessionAuth } from "./current-user.decorator";
import { validateDto } from "./auth.dto";
import { operationUuid, validateOperationBody } from "../common/http/operation-validation";
import { TotpEnrollmentService } from "./totp-enrollment.service";

// CommonJS do build e namespace com default do carregador TypeScript de testes.
const qrcode = (qrcodeModule as typeof qrcodeModule & { default?: typeof qrcodeModule }).default ?? qrcodeModule;

const inviteBody = z.object({ grantId: operationUuid, reissue: z.boolean() }).strict();
const setupBody = z.object({
  tempToken: z.string().min(1).max(2048),
  activationToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
}).strict();
const confirmBody = setupBody.extend({ code: z.string().max(128) }).strict();

@Controller()
export class TotpEnrollmentController {
  constructor(@Inject(TotpEnrollmentService) private readonly enrollment: TotpEnrollmentService) {}

  @Post("admin/roles/totp-invitation")
  @RequireSessionAuth()
  @HttpCode(202)
  @Header("Cache-Control", "no-store")
  invite(@CurrentUserId() userId: string, @CurrentUser("sessionId") sessionId: string,
    @Body() body: unknown, @Req() request: AuthenticatedRequest) {
    const { grantId, reissue } = validateOperationBody(inviteBody, body, request);
    return this.enrollment.invite({ userId, sessionId }, grantId, reissue);
  }

  @Post("auth/2fa/enrollment/setup")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @Header("Pragma", "no-cache")
  async setup(@Body() body: unknown) {
    const result = await this.enrollment.enroll(validateDto(setupBody, body));
    if (!result.otpauthUri || !result.secret) throw new Error("TOTP_ENROLLMENT_INVALID_SETUP");
    try {
      const qr = qrcode(0, "M");
      qr.addData(result.otpauthUri);
      qr.make();
      const size = qr.getModuleCount();
      const qrRows = Array.from({ length: size }, (_, row) =>
        Array.from({ length: size }, (_, col) => qr.isDark(row, col) ? "1" : "0").join(""));
      return { secret: result.secret, qrRows };
    } catch { throw new Error("TOTP_ENROLLMENT_QR_UNAVAILABLE"); }
  }

  @Post("auth/2fa/enrollment/confirm")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @Header("Pragma", "no-cache")
  async confirm(@Body() body: unknown) {
    const result = await this.enrollment.enroll(validateDto(confirmBody, body));
    if (!result.activated || !result.recoveryCodes) throw new Error("TOTP_ENROLLMENT_INVALID_CONFIRMATION");
    return { activated: true, recoveryCodes: result.recoveryCodes };
  }
}
