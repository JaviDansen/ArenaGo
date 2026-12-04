import { Body, Controller, Get, Header, HttpCode, Inject, Param, Patch, Post, Query, Req } from "@nestjs/common";
import { CurrentUser, CurrentUserId, RequireSessionAuth } from "../auth/current-user.decorator";
import type { AuthenticatedRequest } from "../auth/session-auth.guard";
import { ProblemException } from "../common/errors/problem.exception";
import { validateOperationBody, validateOperationIdempotencyKey, validateOperationParams } from "../common/http/operation-validation";
import { executeConfiguration } from "./admin-configuration.problem";
import {
  createTemplateBody, editTemplateBody, templateParams, templateQuery, transitionTemplateBody, type TemplateMutation,
} from "./admin-experience-templates.dto";
import { AdminExperienceTemplatesService } from "./admin-experience-templates.service";
import { AdminIdempotencyPolicy } from "./admin-idempotency.policy";

@Controller("admin/experience-templates")
@RequireSessionAuth()
export class AdminExperienceTemplatesController {
  constructor(
    @Inject(AdminExperienceTemplatesService) private readonly templates: AdminExperienceTemplatesService,
    @Inject(AdminIdempotencyPolicy) private readonly policy: AdminIdempotencyPolicy,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  list(@CurrentUserId() userId: string, @CurrentUser("sessionId") sessionId: string, @Query() query: unknown) {
    const decoded = templateQuery.safeParse(query);
    if (!decoded.success) throw new ProblemException({
      status: 400, code: "VALIDATION_ERROR", typeSlug: "validation-error",
      title: "Requisição inválida", detail: "Confira os filtros e o cursor do catálogo.",
    });
    return executeConfiguration(() => this.templates.list({ userId, sessionId }, decoded.data));
  }

  @Get(":id")
  @Header("Cache-Control", "no-store")
  detail(@CurrentUserId() userId: string, @CurrentUser("sessionId") sessionId: string, @Param() params: unknown) {
    const { id } = validateOperationParams(templateParams, params);
    return executeConfiguration(() => this.templates.detail({ userId, sessionId }, id));
  }

  @Post()
  @HttpCode(201)
  create(@CurrentUserId() userId: string, @CurrentUser("sessionId") sessionId: string,
    @Body() body: unknown, @Req() request: AuthenticatedRequest) {
    return this.mutate(userId, sessionId, request, { action: "create", body: validateOperationBody(createTemplateBody, body, request) });
  }

  @Patch(":id")
  @HttpCode(200)
  edit(@CurrentUserId() userId: string, @CurrentUser("sessionId") sessionId: string,
    @Param() params: unknown, @Body() body: unknown, @Req() request: AuthenticatedRequest) {
    const { id } = validateOperationParams(templateParams, params);
    return this.mutate(userId, sessionId, request, { action: "edit", id, body: validateOperationBody(editTemplateBody, body, request) });
  }

  @Post(":id/archive")
  @HttpCode(200)
  archive(@CurrentUserId() userId: string, @CurrentUser("sessionId") sessionId: string,
    @Param() params: unknown, @Body() body: unknown, @Req() request: AuthenticatedRequest) {
    return this.transition("archive", userId, sessionId, params, body, request);
  }

  @Post(":id/reactivate")
  @HttpCode(200)
  reactivate(@CurrentUserId() userId: string, @CurrentUser("sessionId") sessionId: string,
    @Param() params: unknown, @Body() body: unknown, @Req() request: AuthenticatedRequest) {
    return this.transition("reactivate", userId, sessionId, params, body, request);
  }

  private transition(action: "archive" | "reactivate", userId: string, sessionId: string,
    params: unknown, body: unknown, request: AuthenticatedRequest) {
    const { id } = validateOperationParams(templateParams, params);
    return this.mutate(userId, sessionId, request, { action, id, body: validateOperationBody(transitionTemplateBody, body, request, true) });
  }

  private mutate(userId: string, sessionId: string, request: AuthenticatedRequest, input: TemplateMutation) {
    const idempotencyKey = validateOperationIdempotencyKey(request);
    return executeConfiguration(async () => {
      const result = await this.templates.mutate({ ...input, userId, sessionId, idempotencyKey, expiresAt: this.policy.expiresAt() });
      return result.body;
    });
  }
}
