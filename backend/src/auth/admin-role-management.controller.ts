import { Body, Controller, Get, Header, HttpCode, Inject, Post, Query, Req } from "@nestjs/common";
import { CurrentUser, CurrentUserId, RequireSessionAuth } from "./current-user.decorator";
import type { AuthenticatedRequest } from "./session-auth.guard";
import { validateOperationBody, validateOperationIdempotencyKey, validateOperationParams } from "../common/http/operation-validation";
import { AdminIdempotencyPolicy } from "../events/admin-idempotency.policy";
import { grantAdminRoleBody, listGlobalAdminsQuery, lookupAdminAccountBody, revokeAdminRoleBody } from "./admin-role-management.dto";
import { executeAdminRoleManagement } from "./admin-role-management.problem";
import { AdminRoleManagementService } from "./admin-role-management.service";

@Controller("admin/roles")
@RequireSessionAuth()
export class AdminRoleManagementController {
  constructor(
    @Inject(AdminRoleManagementService) private readonly roles: AdminRoleManagementService,
    @Inject(AdminIdempotencyPolicy) private readonly idempotency: AdminIdempotencyPolicy,
  ) {}

  @Get("admins")
  @Header("Cache-Control", "no-store")
  listAdmins(@CurrentUserId() userId: string, @CurrentUser("sessionId") sessionId: string, @Query() query: unknown) {
    const { cursor } = validateOperationParams(listGlobalAdminsQuery, query);
    return executeAdminRoleManagement(() => this.roles.listAdmins({ userId, sessionId }, cursor));
  }

  @Post("admins/lookup")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  lookupAccount(@CurrentUserId() userId: string, @CurrentUser("sessionId") sessionId: string,
    @Body() body: unknown, @Req() request: AuthenticatedRequest) {
    const { email } = validateOperationBody(lookupAdminAccountBody, body, request);
    return executeAdminRoleManagement(() => this.roles.lookupAccount({ userId, sessionId }, email));
  }

  @Post("grant")
  @HttpCode(201)
  grant(@CurrentUserId() userId: string, @CurrentUser("sessionId") sessionId: string,
    @Body() body: unknown, @Req() request: AuthenticatedRequest) {
    const payload = validateOperationBody(grantAdminRoleBody, body, request);
    const idempotencyKey = validateOperationIdempotencyKey(request);
    return executeAdminRoleManagement(() => this.roles.grant({ userId, sessionId, body: payload, idempotencyKey,
      expiresAt: this.idempotency.expiresAt() }));
  }

  @Post("revoke")
  @HttpCode(200)
  revoke(@CurrentUserId() userId: string, @CurrentUser("sessionId") sessionId: string,
    @Body() body: unknown, @Req() request: AuthenticatedRequest) {
    const payload = validateOperationBody(revokeAdminRoleBody, body, request);
    const idempotencyKey = validateOperationIdempotencyKey(request);
    return executeAdminRoleManagement(() => this.roles.revoke({ userId, sessionId, grantId: payload.grantId,
      idempotencyKey, expiresAt: this.idempotency.expiresAt() }));
  }
}
