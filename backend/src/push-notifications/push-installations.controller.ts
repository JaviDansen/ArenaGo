import { Body, Controller, Delete, Header, HttpCode, Inject, Param, Put, Req } from "@nestjs/common";
import { CurrentUserId, RequireSessionAuth } from "../auth/current-user.decorator";
import { mutationSession } from "../auth/mutation-session";
import type { AuthenticatedRequest } from "../auth/session-auth.guard";
import { validateOperationBody, validateOperationParams } from "../common/http/operation-validation";
import { installationBody, installationDelete, installationParams } from "./push-installations.dto";
import { PushInstallationsService } from "./push-installations.service";

@Controller("me/push-installations")
@RequireSessionAuth()
export class PushInstallationsController {
  constructor(@Inject(PushInstallationsService) private readonly installations: PushInstallationsService) {}
  @Put(":installationId")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  register(@CurrentUserId() userId: string, @Param() params: unknown, @Body() body: unknown, @Req() req: AuthenticatedRequest) {
    const { installationId } = validateOperationParams(installationParams, params);
    const input = validateOperationBody(installationBody, body, req);
    return this.installations.register(mutationSession(req, userId), installationId, input);
  }
  @Delete(":installationId")
  @HttpCode(204)
  @Header("Cache-Control", "no-store")
  unlink(@CurrentUserId() userId: string, @Param() params: unknown, @Body() body: unknown, @Req() req: AuthenticatedRequest) {
    const { installationId } = validateOperationParams(installationParams, params);
    const { bindingId } = validateOperationBody(installationDelete, body, req);
    return this.installations.unlink(mutationSession(req, userId), installationId, bindingId);
  }
}
