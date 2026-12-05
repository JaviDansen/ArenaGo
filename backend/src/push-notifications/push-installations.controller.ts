import { Body, Controller, Delete, HttpCode, HttpStatus, Inject, Param, Put, Req } from "@nestjs/common";
import { z } from "zod";
import { CurrentUserId, RequireSessionAuth } from "../auth/current-user.decorator";
import { mutationSession } from "../auth/mutation-session";
import type { AuthenticatedRequest } from "../auth/session-auth.guard";
import { ProblemException } from "../common/errors/problem.exception";
import { operationUuid, validateOperationBody, validateOperationParams } from "../common/http/operation-validation";
import { PushInstallationsService } from "./push-installations.service";

const paramsSchema = z.object({ installationId: operationUuid }).strict();
/** Formato do token Expo; nunca é devolvido nas respostas nem registrado em logs. */
const EXPO_TOKEN = /^Expo(?:nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/;
const bodySchema = z.object({
  provider: z.literal("expo"),
  platform: z.enum(["ios", "android"]),
  token: z.string().max(255).regex(EXPO_TOKEN),
}).strict();

/**
 * PARTICIPANTE-02 (Bloco C, §8.1). A conta e a sessão vêm exclusivamente do principal autenticado;
 * o cliente escolhe apenas o identificador da própria instalação (UUID gerado no aparelho por conta).
 */
@Controller("me/push-installations")
@RequireSessionAuth()
export class PushInstallationsController {
  constructor(@Inject(PushInstallationsService) private readonly installations: PushInstallationsService) {}

  /** Idempotente: repetir o mesmo corpo mantém o mesmo estado. Troca de token atualiza a instalação. */
  @Put(":installationId")
  @HttpCode(HttpStatus.OK)
  async register(@CurrentUserId() userId: string, @Param() params: unknown, @Body() body: unknown,
    @Req() request: AuthenticatedRequest) {
    const { installationId } = validateOperationParams(paramsSchema, params);
    const input = validateOperationBody(bodySchema, body, request);
    const result = await this.installations.register(installationId, input, mutationSession(request, userId));
    if (result.kind === "registered") return { installationId: result.installationId, status: "active", updatedAt: result.updatedAt };
    if (result.kind === "not_found") {
      throw new ProblemException({ status: HttpStatus.NOT_FOUND, code: "RESOURCE_NOT_FOUND", typeSlug: "resource-not-found",
        title: "Recurso não encontrado", detail: "Recurso não encontrado." });
    }
    throw new ProblemException({ status: HttpStatus.CONFLICT, code: "PUSH_INSTALLATION_CONFLICT",
      typeSlug: "push-installation-conflict", title: "Conflito operacional",
      detail: "Outro registro desta instalação foi concluído ao mesmo tempo. Repita a solicitação." });
  }

  /** Sempre 204: não revela se a instalação existe nem a quem pertence. */
  @Delete(":installationId")
  @HttpCode(HttpStatus.NO_CONTENT)
  async unregister(@CurrentUserId() userId: string, @Param() params: unknown, @Req() request: AuthenticatedRequest) {
    const { installationId } = validateOperationParams(paramsSchema, params);
    await this.installations.unregister(installationId, mutationSession(request, userId));
  }
}
