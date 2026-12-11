# ArenaGO — inventário HTTP e contratos

Referência: 10/12/2026, commit `18bb819`. Inventário estático de **97 rotas** declaradas nos controllers de backend/src, com prefixo global /api/v1. Não há chamada HTTP nesta revisão. Os controllers são ligados pelos módulos de Auth, Events/AdminEvents, Participations, Profile, Games e PushNotifications. As rotas com parâmetro action aceitam somente as ações validadas pelo controller; não autorizam comandos arbitrários.

## Convenções

Requisições protegidas usam Bearer e sessão vigente. RequireSessionAuth/SessionAuthGuard abaixo são a camada HTTP; papéis, fator e concessão são revalidados pelos serviços. Ausência de decorador de papel não torna uma operação administrativa pública. Mutação idempotente exige Idempotency-Key quando o controller a valida; refresh tem protocolo próprio, não esse replay. Cabeçalhos no-store são listados quando declarados. Respostas de erro seguem Problem Details; detalhes de códigos estão nos mapeadores de problema e services. Schemas estritos e limites são os definidos no código linkado.

Cada rota indica handler, argumentos do controller (inclusive Body/Query/Param), decoradores e validação local. Quando handler delega a helper comum, consultar a fonte do controller e os DTOs abaixo. Não substituir unknown de entrada por ausência de validação: parse/validate ocorre no corpo do método/helper. [Arquitetura](ARQUITETURA_ARENAGO.md) resume formatos de requisição/resposta e invariantes.

## AdminRoleManagementController

[backend/src/auth/admin-role-management.controller.ts](../../backend/src/auth/admin-role-management.controller.ts).

### GET /api/v1/admin/roles/admins

Handler: [backend/src/auth/admin-role-management.controller.ts](../../backend/src/auth/admin-role-management.controller.ts#L18) — `listAdmins`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Query() query: unknown`.
- Decoradores: `@Controller("admin/roles")`; `@RequireSessionAuth()`; `@Get("admins")`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `validateOperationParams(listGlobalAdminsQuery, query)`

### POST /api/v1/admin/roles/admins/lookup

Handler: [backend/src/auth/admin-role-management.controller.ts](../../backend/src/auth/admin-role-management.controller.ts#L25) — `lookupAccount`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("admin/roles")`; `@RequireSessionAuth()`; `@Post("admins/lookup")`; `@HttpCode(200)`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `validateOperationBody(lookupAdminAccountBody, body, request)`

### POST /api/v1/admin/roles/grant

Handler: [backend/src/auth/admin-role-management.controller.ts](../../backend/src/auth/admin-role-management.controller.ts#L34) — `grant`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("admin/roles")`; `@RequireSessionAuth()`; `@Post("grant")`; `@HttpCode(201)`.
- Validação/delegação: `validateOperationBody(grantAdminRoleBody, body, request)`; `validateOperationIdempotencyKey(request)`

### POST /api/v1/admin/roles/revoke

Handler: [backend/src/auth/admin-role-management.controller.ts](../../backend/src/auth/admin-role-management.controller.ts#L44) — `revoke`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("admin/roles")`; `@RequireSessionAuth()`; `@Post("revoke")`; `@HttpCode(200)`.
- Validação/delegação: `validateOperationBody(revokeAdminRoleBody, body, request)`; `validateOperationIdempotencyKey(request)`

## AuthController

[backend/src/auth/auth.controller.ts](../../backend/src/auth/auth.controller.ts).

### POST /api/v1/auth/register

Handler: [backend/src/auth/auth.controller.ts](../../backend/src/auth/auth.controller.ts#L41) — `register`.

- Parâmetros: `@Body() body: unknown`; `@Req() req: AuthenticatedRequest`.
- Decoradores: `@Controller("auth")`; `@Post("register")`; `@Header("Cache-Control", "no-store")`; `@Header("Pragma", "no-cache")`; `@HttpCode(HttpStatus.CREATED)`.
- Validação/delegação: `validateDto(registerSchema, body)`

### POST /api/v1/auth/login

Handler: [backend/src/auth/auth.controller.ts](../../backend/src/auth/auth.controller.ts#L53) — `login`.

- Parâmetros: `@Body() body: unknown`; `@Req() req: AuthenticatedRequest`.
- Decoradores: `@Controller("auth")`; `@Post("login")`; `@Header("Cache-Control", "no-store")`; `@Header("Pragma", "no-cache")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateDto(loginSchema, body)`

### POST /api/v1/auth/2fa/verify

Handler: [backend/src/auth/auth.controller.ts](../../backend/src/auth/auth.controller.ts#L65) — `verifyTwoFactor`.

- Parâmetros: `@Body() body: unknown`; `@Req() req: AuthenticatedRequest`.
- Decoradores: `@Controller("auth")`; `@Post("2fa/verify")`; `@Header("Cache-Control", "no-store")`; `@Header("Pragma", "no-cache")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateDto(twoFactorVerifySchema, body)`

### POST /api/v1/auth/refresh

Handler: [backend/src/auth/auth.controller.ts](../../backend/src/auth/auth.controller.ts#L77) — `refresh`.

- Parâmetros: `@Body() body: unknown`.
- Decoradores: `@Controller("auth")`; `@Post("refresh")`; `@Header("Cache-Control", "no-store")`; `@Header("Pragma", "no-cache")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateDto(refreshSchema, body)`

### GET /api/v1/auth/me

Handler: [backend/src/auth/auth.controller.ts](../../backend/src/auth/auth.controller.ts#L86) — `getMe`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`.
- Decoradores: `@Controller("auth")`; `@Get("me")`; `@RequireSessionAuth()`; `@Header("Cache-Control", "no-store")`; `@Header("Pragma", "no-cache")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### POST /api/v1/auth/logout

Handler: [backend/src/auth/auth.controller.ts](../../backend/src/auth/auth.controller.ts#L95) — `logout`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`.
- Decoradores: `@Controller("auth")`; `@Post("logout")`; `@RequireSessionAuth()`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### POST /api/v1/auth/verify-email/request

Handler: [backend/src/auth/auth.controller.ts](../../backend/src/auth/auth.controller.ts#L104) — `requestEmailVerification`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Body() body: unknown`.
- Decoradores: `@Controller("auth")`; `@Post("verify-email/request")`; `@RequireSessionAuth()`; `@HttpCode(HttpStatus.ACCEPTED)`.
- Validação/delegação: `validateDto(emailVerificationRequestSchema, body)`

### POST /api/v1/auth/verify-email/confirm

Handler: [backend/src/auth/auth.controller.ts](../../backend/src/auth/auth.controller.ts#L112) — `confirmEmailVerification`.

- Parâmetros: `@Body() body: unknown`.
- Decoradores: `@Controller("auth")`; `@Post("verify-email/confirm")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateDto(emailVerificationConfirmSchema, body)`

## PasswordResetController

[backend/src/auth/password-reset.controller.ts](../../backend/src/auth/password-reset.controller.ts).

### POST /api/v1/auth/forgot-password

Handler: [backend/src/auth/password-reset.controller.ts](../../backend/src/auth/password-reset.controller.ts#L21) — `request`.

- Parâmetros: `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("auth")`; `@Post("forgot-password")`; `@Header("Cache-Control", "no-store")`; `@Header("Pragma", "no-cache")`; `@HttpCode(202)`.
- Validação/delegação: `validateDto(forgotPasswordSchema, body)`

### POST /api/v1/auth/reset-password

Handler: [backend/src/auth/password-reset.controller.ts](../../backend/src/auth/password-reset.controller.ts#L38) — `reset`.

- Parâmetros: `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("auth")`; `@Post("reset-password")`; `@Header("Cache-Control", "no-store")`; `@Header("Pragma", "no-cache")`; `@HttpCode(200)`.
- Validação/delegação: `validateDto(resetPasswordSchema, body)`

## TotpActivationController

[backend/src/auth/totp-activation.controller.ts](../../backend/src/auth/totp-activation.controller.ts).

### POST /api/v1/auth/2fa/setup

Handler: [backend/src/auth/totp-activation.controller.ts](../../backend/src/auth/totp-activation.controller.ts#L17) — `setup`.

- Parâmetros: `@Body() body: unknown`.
- Decoradores: `@Controller("auth/2fa")`; `@Post("setup")`; `@HttpCode(200)`; `@Header("Cache-Control", "no-store")`; `@Header("Pragma", "no-cache")`.
- Validação/delegação: `validateDto(setupSchema, body))`

### POST /api/v1/auth/2fa/confirm

Handler: [backend/src/auth/totp-activation.controller.ts](../../backend/src/auth/totp-activation.controller.ts#L23) — `confirm`.

- Parâmetros: `@Body() body: unknown`.
- Decoradores: `@Controller("auth/2fa")`; `@Post("confirm")`; `@HttpCode(200)`; `@Header("Cache-Control", "no-store")`; `@Header("Pragma", "no-cache")`.
- Validação/delegação: `validateDto(confirmSchema, body))`

## TotpEnrollmentController

[backend/src/auth/totp-enrollment.controller.ts](../../backend/src/auth/totp-enrollment.controller.ts).

### POST /api/v1/admin/roles/totp-invitation

Handler: [backend/src/auth/totp-enrollment.controller.ts](../../backend/src/auth/totp-enrollment.controller.ts#L24) — `invite`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller()`; `@Post("admin/roles/totp-invitation")`; `@RequireSessionAuth()`; `@HttpCode(202)`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `validateOperationBody(inviteBody, body, request)`

### POST /api/v1/auth/2fa/enrollment/setup

Handler: [backend/src/auth/totp-enrollment.controller.ts](../../backend/src/auth/totp-enrollment.controller.ts#L34) — `setup`.

- Parâmetros: `@Body() body: unknown`.
- Decoradores: `@Controller()`; `@Post("auth/2fa/enrollment/setup")`; `@HttpCode(200)`; `@Header("Cache-Control", "no-store")`; `@Header("Pragma", "no-cache")`.
- Validação/delegação: `validateDto(setupBody, body))`

### POST /api/v1/auth/2fa/enrollment/confirm

Handler: [backend/src/auth/totp-enrollment.controller.ts](../../backend/src/auth/totp-enrollment.controller.ts#L52) — `confirm`.

- Parâmetros: `@Body() body: unknown`.
- Decoradores: `@Controller()`; `@Post("auth/2fa/enrollment/confirm")`; `@HttpCode(200)`; `@Header("Cache-Control", "no-store")`; `@Header("Pragma", "no-cache")`.
- Validação/delegação: `validateDto(confirmBody, body))`

## EvaluationReadController

[backend/src/evaluations/evaluation-read.controller.ts](../../backend/src/evaluations/evaluation-read.controller.ts).

### GET /api/v1/participations/history

Handler: [backend/src/evaluations/evaluation-read.controller.ts](../../backend/src/evaluations/evaluation-read.controller.ts#L19) — `history`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Query() query: unknown`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Get("participations/history")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `historyQuery.safeParse(query)`

### GET /api/v1/participations/return-state

Handler: [backend/src/evaluations/evaluation-read.controller.ts](../../backend/src/evaluations/evaluation-read.controller.ts#L28) — `returnState`.

- Parâmetros: `@CurrentUserId() userId: string`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Get("participations/return-state")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### GET /api/v1/evaluations/pending

Handler: [backend/src/evaluations/evaluation-read.controller.ts](../../backend/src/evaluations/evaluation-read.controller.ts#L32) — `pending`.

- Parâmetros: `@CurrentUserId() userId: string`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Get("evaluations/pending")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### GET /api/v1/participations/:participationId/evaluation-eligibility

Handler: [backend/src/evaluations/evaluation-read.controller.ts](../../backend/src/evaluations/evaluation-read.controller.ts#L36) — `eligibility`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Get("participations/:participationId/evaluation-eligibility")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(evaluationParams, params)`

### GET /api/v1/participations/:participationId/evaluation

Handler: [backend/src/evaluations/evaluation-read.controller.ts](../../backend/src/evaluations/evaluation-read.controller.ts#L43) — `evaluation`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Get("participations/:participationId/evaluation")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(evaluationParams, params)`

### GET /api/v1/participations/:participationId/completed-experiences

Handler: [backend/src/evaluations/evaluation-read.controller.ts](../../backend/src/evaluations/evaluation-read.controller.ts#L50) — `completedExperiences`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Get("participations/:participationId/completed-experiences")`; `@Header("Cache-Control", "no-store")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(evaluationParams, params)`

## EvaluationWriteController

[backend/src/evaluations/evaluation-write.controller.ts](../../backend/src/evaluations/evaluation-write.controller.ts).

### POST /api/v1/participations/:participationId/evaluation

Handler: [backend/src/evaluations/evaluation-write.controller.ts](../../backend/src/evaluations/evaluation-write.controller.ts#L32) — `submit`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Post("participations/:participationId/evaluation")`; `@HttpCode(201)`.
- Validação/delegação: `validateOperationParams(evaluationParams, params), payload = validateOperationBody(submitEvaluationBody, body, request)`; `validateOperationIdempotencyKey(request), expiresAt: this.policy.expiresAt() }, mutationSession(request, userId)))`

### PATCH /api/v1/evaluations/:evaluationId

Handler: [backend/src/evaluations/evaluation-write.controller.ts](../../backend/src/evaluations/evaluation-write.controller.ts#L38) — `edit`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Patch("evaluations/:evaluationId")`; `@HttpCode(200)`.
- Validação/delegação: `validateOperationParams(writeEvaluationParams, params), payload = validateOperationBody(editEvaluationBody, body, request)`; `validateOperationIdempotencyKey(request), expiresAt: this.policy.expiresAt() }, mutationSession(request, userId)))`

## AdminCloseController

[backend/src/events/admin-close.controller.ts](../../backend/src/events/admin-close.controller.ts).

### POST /api/v1/admin/events/:eventId/close

Handler: [backend/src/events/admin-close.controller.ts](../../backend/src/events/admin-close.controller.ts#L21) — `close`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("admin/events/:eventId/close")`; `@RequireSessionAuth()`; `@Post()`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(adminCloseParams, params), change = validateOperationBody(adminCloseBody, body, request)`; `validateOperationIdempotencyKey(request)`

## AdminConfigurationController

[backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts).

### GET /api/v1/admin/events

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L20) — `list`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Query() query:unknown`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Get()`; `@HttpCode(200)`.
- Validação/delegação: `configurationQuery.safeParse(query)`

### POST /api/v1/admin/events

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L26) — `create`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Body() body:unknown`; `@Req() request:AuthenticatedRequest`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Post()`; `@HttpCode(201)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### GET /api/v1/admin/events/:eventId/readiness

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L29) — `readiness`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Param() params:unknown`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Get(':eventId/readiness')`; `@HttpCode(200)`.
- Validação/delegação: `validateOperationParams(configurationEventParams,params)`

### GET /api/v1/admin/events/:eventId/experiences

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L32) — `experiences`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Param() params:unknown`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Get(':eventId/experiences')`; `@HttpCode(200)`.
- Validação/delegação: `validateOperationParams(configurationEventParams,params)`

### GET /api/v1/admin/events/:eventId/staff

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L35) — `staff`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser('sessionId') sessionId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Get(':eventId/staff')`; `@Header('Cache-Control', 'no-store')`.
- Validação/delegação: `validateOperationParams(configurationEventParams, params)`

### GET /api/v1/admin/events/:eventId/operation

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L41) — `operation`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser('sessionId') sessionId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Get(':eventId/operation')`; `@Header('Cache-Control', 'no-store')`.
- Validação/delegação: `validateOperationParams(configurationEventParams, params)`

### GET /api/v1/admin/events/:eventId/bi

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L47) — `bi`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser('sessionId') sessionId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Get(':eventId/bi')`; `@Header('Cache-Control', 'no-store')`.
- Validação/delegação: `validateOperationParams(configurationEventParams, params)`

### GET /api/v1/admin/events/history

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L53) — `history`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser('sessionId') sessionId: string`; `@Query() query: unknown`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Get('history')`; `@Header('Cache-Control', 'no-store')`.
- Validação/delegação: `historyQuery.safeParse(query)`

### GET /api/v1/admin/events/:eventId/comments

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L61) — `comments`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser('sessionId') sessionId: string`; `@Param() params: unknown`; `@Query() query: unknown`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Get(':eventId/comments')`; `@Header('Cache-Control', 'no-store')`.
- Validação/delegação: `validateOperationParams(configurationEventParams, params)`; `eventCommentsQuery.safeParse(query)`

### GET /api/v1/admin/events/:eventId/audience

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L70) — `audience`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser('sessionId') sessionId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Get(':eventId/audience')`; `@Header('Cache-Control', 'no-store')`.
- Validação/delegação: `validateOperationParams(configurationEventParams, params)`

### GET /api/v1/admin/events/:eventId/summary

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L76) — `summary`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser('sessionId') sessionId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Get(':eventId/summary')`; `@Header('Cache-Control', 'no-store')`.
- Validação/delegação: `validateOperationParams(configurationEventParams, params)`

### GET /api/v1/admin/events/:eventId

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L82) — `event`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Param() params:unknown`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Get(':eventId')`; `@HttpCode(200)`.
- Validação/delegação: `validateOperationParams(configurationEventParams,params)`

### PATCH /api/v1/admin/events/:eventId

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L85) — `update`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Param() params:unknown`; `@Body() body:unknown`; `@Req() request:AuthenticatedRequest`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Patch(':eventId')`; `@HttpCode(200)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

- Corpo estrito de `updateEventBody` com `name?`, `iconKey?`, `location?` e `reason?`. Ao menos um dos três campos de informação é obrigatório. Nome até 180 caracteres, localização até 240 com normalização e branco convertido em null. Ícone e localização aceitam null.
- Grava os campos modificados em um PATCH transacional e idempotente. Não recebe `expectedUpdatedAt`. Participação registrada bloqueia todos os três campos com 409 `EVENT_CONFIGURATION_LOCKED`. Prazo encerrado usa 409 `EVENT_OPERATION_ENDED`. Preserva os dados oficiais e exige reconciliação de resultado incerto antes de repetir.

### POST /api/v1/admin/events/:eventId/experiences

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L88) — `createExperience`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Param() params:unknown`; `@Body() body:unknown`; `@Req() request:AuthenticatedRequest`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Post(':eventId/experiences')`; `@HttpCode(201)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### PATCH /api/v1/admin/events/:eventId/experiences/:experienceId

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L91) — `updateExperience`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Param() params:unknown`; `@Body() body:unknown`; `@Req() request:AuthenticatedRequest`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Patch(':eventId/experiences/:experienceId')`; `@HttpCode(200)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### POST /api/v1/admin/events/:eventId/experiences/:experienceId/stations

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L94) — `createStation`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Param() params:unknown`; `@Body() body:unknown`; `@Req() request:AuthenticatedRequest`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Post(':eventId/experiences/:experienceId/stations')`; `@HttpCode(201)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### PATCH /api/v1/admin/events/:eventId/experiences/:experienceId/stations/:stationId

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L97) — `updateStation`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Param() params:unknown`; `@Body() body:unknown`; `@Req() request:AuthenticatedRequest`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Patch(':eventId/experiences/:experienceId/stations/:stationId')`; `@HttpCode(200)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### POST /api/v1/admin/events/:eventId/experiences/:experienceId/stations/:stationId/remove

Handler: [backend/src/events/admin-configuration.controller.ts](../../backend/src/events/admin-configuration.controller.ts#L100) — `removeStation`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Param() params:unknown`; `@Body() body:unknown`; `@Req() request:AuthenticatedRequest`.
- Decoradores: `@Controller('admin/events')`; `@RequireSessionAuth()`; `@Post(':eventId/experiences/:experienceId/stations/:stationId/remove')`; `@HttpCode(200)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

## AdminExperienceTemplatesController

[backend/src/events/admin-experience-templates.controller.ts](../../backend/src/events/admin-experience-templates.controller.ts).

### GET /api/v1/admin/experience-templates

Handler: [backend/src/events/admin-experience-templates.controller.ts](../../backend/src/events/admin-experience-templates.controller.ts#L21) — `list`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Query() query: unknown`.
- Decoradores: `@Controller("admin/experience-templates")`; `@RequireSessionAuth()`; `@Get()`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `templateQuery.safeParse(query)`

- Query estrita `templateQuery` com `status=active|archived` (padrão active), `search?`, `limit?` e `cursor?`. Pesquisa com trim, até 160 pontos de código e sem controles ou surrogate isolado. Limite padrão 20, máximo 50.
- Resposta com `items`, `nextCursor` e `counts: { active, archived }`. Não recebe categoria. Query inválida retorna 400 `VALIDATION_ERROR`. Exige autorização administrativa de leitura.

### GET /api/v1/admin/experience-templates/:id

Handler: [backend/src/events/admin-experience-templates.controller.ts](../../backend/src/events/admin-experience-templates.controller.ts#L32) — `detail`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller("admin/experience-templates")`; `@RequireSessionAuth()`; `@Get(":id")`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `validateOperationParams(templateParams, params)`

- `id` UUID. Resposta `{ template }` com os campos de `templateView`, inclusive `defaultStations` e `linkedEventCount`. Sessão e autorização Admin são revalidadas na leitura. Recurso ausente retorna 404 `RESOURCE_NOT_FOUND`.

### POST /api/v1/admin/experience-templates

Handler: [backend/src/events/admin-experience-templates.controller.ts](../../backend/src/events/admin-experience-templates.controller.ts#L39) — `create`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("admin/experience-templates")`; `@RequireSessionAuth()`; `@Post()`; `@HttpCode(201)`.
- Validação/delegação: `validateOperationBody(createTemplateBody, body, request) })`

- Corpo estrito de `createTemplateBody` com `name` e `iconKey` obrigatórios, `description` e `defaultStations` opcionais. Nome segue `configurationName(160)`. Descrição tem até 200 pontos de código, sem NUL ou surrogate isolado. Estações padrão têm labels normalizados de até 120 caracteres, distintos, até 100 itens.
- Resposta HTTP 201 com `{ template }` validado por `templateResponse`. Inclui identificador, campos do modelo, `createdAt`, `updatedAt`, `archivedAt`, `linkedEventCount` e `defaultStations`.
- Exige sessão Admin autorizada e um `Idempotency-Key` válido. Nome já usado retorna 409 `EXPERIENCE_TEMPLATE_NAME_ALREADY_USED`. Conflito de chave ou operação em curso retorna 409. Erros de entrada usam 400 `VALIDATION_ERROR`. Falhas de sessão/fator ou permissão usam os mapeamentos 401/403 de configuração.

### PATCH /api/v1/admin/experience-templates/:id

Handler: [backend/src/events/admin-experience-templates.controller.ts](../../backend/src/events/admin-experience-templates.controller.ts#L46) — `edit`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("admin/experience-templates")`; `@RequireSessionAuth()`; `@Patch(":id")`; `@HttpCode(200)`.
- Validação/delegação: `validateOperationParams(templateParams, params)`; `validateOperationBody(editTemplateBody, body, request) })`

- Parâmetro `id` UUID. Corpo estrito de `editTemplateBody` aceita apenas `name?`, `description?`, `iconKey?` e `defaultStations?`, com ao menos um informado. `description` aceita null para remoção. Aplicam-se os limites da criação.
- Resposta HTTP 200 com `{ template }`. Exige sessão Admin e `Idempotency-Key`. O lock do modelo, revalidação de autorização, auditoria e resultado idempotente pertencem à transação.
- `updatedAt` é informação de leitura. O corpo não recebe categoria nem `expectedUpdatedAt`, e não realiza comparação otimista de versão. Modelo inexistente retorna 404 `RESOURCE_NOT_FOUND`. Nome usado retorna 409 `EXPERIENCE_TEMPLATE_NAME_ALREADY_USED`. Entrada inválida, autorização e conflitos de idempotência seguem o mapeamento da criação.

### POST /api/v1/admin/experience-templates/:id/archive

Handler: [backend/src/events/admin-experience-templates.controller.ts](../../backend/src/events/admin-experience-templates.controller.ts#L54) — `archive`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("admin/experience-templates")`; `@RequireSessionAuth()`; `@Post(":id/archive")`; `@HttpCode(200)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

- `id` UUID, corpo estrito `{ reason }` com justificativa obrigatória segundo `configurationUnicodeReason` e um `Idempotency-Key`. Resposta HTTP 200 com `{ template }`.
- Arquivamento altera o modelo e preserva experiências e estações existentes. A transição não recebe versão esperada nem categoria. Ausência do recurso, autorização, corpo inválido e conflito de idempotência seguem o mapeador de configuração.

### POST /api/v1/admin/experience-templates/:id/reactivate

Handler: [backend/src/events/admin-experience-templates.controller.ts](../../backend/src/events/admin-experience-templates.controller.ts#L61) — `reactivate`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("admin/experience-templates")`; `@RequireSessionAuth()`; `@Post(":id/reactivate")`; `@HttpCode(200)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

- `id` UUID, corpo estrito `{ reason }` com justificativa obrigatória segundo `configurationUnicodeReason` e um `Idempotency-Key`. Resposta HTTP 200 com `{ template }`.
- Reativação usa transação e idempotência, sem campo de versão esperada. Ausência do recurso, autorização, corpo inválido e conflitos seguem o mapeador de configuração.

## AdminExternalQueueController

[backend/src/events/admin-external-queue.controller.ts](../../backend/src/events/admin-external-queue.controller.ts).

### PATCH /api/v1/admin/events/:eventId/external-queue

Handler: [backend/src/events/admin-external-queue.controller.ts](../../backend/src/events/admin-external-queue.controller.ts#L30) — `set`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("admin/events/:eventId/external-queue")`; `@RequireSessionAuth()`; `@Patch()`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(adminExternalQueueParams, params)`; `validateOperationBody(adminExternalQueueBody, body, request)`; `validateOperationIdempotencyKey(request)`

## AdminGeneralBiController

[backend/src/events/admin-general-bi.controller.ts](../../backend/src/events/admin-general-bi.controller.ts).

### GET /api/v1/admin/bi/events

Handler: [backend/src/events/admin-general-bi.controller.ts](../../backend/src/events/admin-general-bi.controller.ts#L21) — `events`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser('sessionId') sessionId: string`; `@Query() value: unknown`.
- Decoradores: `@Controller('admin/bi')`; `@UseGuards(generalBiNoStoreGuard, SessionAuthGuard)`; `@Get('events')`.
- Validação/delegação: `generalBiEventsRequest.safeParse(value)`

### POST /api/v1/admin/bi/report

Handler: [backend/src/events/admin-general-bi.controller.ts](../../backend/src/events/admin-general-bi.controller.ts#L28) — `report`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser('sessionId') sessionId: string`; `@Body() value: unknown`.
- Decoradores: `@Controller('admin/bi')`; `@UseGuards(generalBiNoStoreGuard, SessionAuthGuard)`; `@Post('report')`; `@HttpCode(200)`.
- Validação/delegação: `generalBiRequest.safeParse(value)`

### POST /api/v1/admin/bi/export

Handler: [backend/src/events/admin-general-bi.controller.ts](../../backend/src/events/admin-general-bi.controller.ts#L36) — `export`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser('sessionId') sessionId: string`; `@Body() value: unknown`.
- Decoradores: `@Controller('admin/bi')`; `@UseGuards(generalBiNoStoreGuard, SessionAuthGuard)`; `@Post('export')`; `@HttpCode(200)`.
- Validação/delegação: `generalBiExportRequest.safeParse(value)`

## AdminScheduleController

[backend/src/events/admin-schedule.controller.ts](../../backend/src/events/admin-schedule.controller.ts).

### PATCH /api/v1/admin/events/:eventId/schedule

Handler: [backend/src/events/admin-schedule.controller.ts](../../backend/src/events/admin-schedule.controller.ts#L32) — `set`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("admin/events/:eventId/schedule")`; `@RequireSessionAuth()`; `@Patch()`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(adminScheduleParams, params)`; `validateOperationBody(adminScheduleBody, body, request)`; `validateOperationIdempotencyKey(request)`

- Corpo estrito de `adminScheduleBody` com `officialEndsAt`, `operationalDeadlineAt` e `reason`, mais `startsAt?` e `expectedUpdatedAt?`.
- `expectedUpdatedAt` exige UTC com seis casas decimais e é obrigatório ao alterar início ou enviar programação com precisão estendida, conforme refinement. O ramo sem esses campos preserva a compatibilidade prevista no DTO. A margem operacional deve ficar entre zero e 60 minutos.
- O serviço compara a versão quando fornecida e revalida os cortes temporais. As condições de horário e participação permanecem próprias desse comando. Informações gerais e catálogo têm contratos distintos.

## ExperienceQueueControlController

[backend/src/events/experience-queue-control.controller.ts](../../backend/src/events/experience-queue-control.controller.ts).

### PATCH /api/v1/staff/events/:eventId/experiences/:experienceId/queue

Handler: [backend/src/events/experience-queue-control.controller.ts](../../backend/src/events/experience-queue-control.controller.ts#L18) — `set`.

- Parâmetros: `@CurrentUserId() userId:string`; `@CurrentUser('sessionId') sessionId:string`; `@Param() params:unknown`; `@Body() body:unknown`; `@Req() request:AuthenticatedRequest`.
- Decoradores: `@Controller('staff/events/:eventId/experiences/:experienceId/queue')`; `@RequireSessionAuth()`; `@Patch()`; `@HttpCode(200)`.
- Validação/delegação: `validateOperationParams(experienceQueueControlParams,params),payload=validateOperationBody(experienceQueueControlBody,body,request)`; `validateOperationIdempotencyKey(request),expiresAt:this.policy.expiresAt()})`

## ExperiencesController

[backend/src/events/experiences.controller.ts](../../backend/src/events/experiences.controller.ts).

### GET /api/v1/events/:eventId/experiences

Handler: [backend/src/events/experiences.controller.ts](../../backend/src/events/experiences.controller.ts#L15) — `get`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller("events/:eventId/experiences")`; `@RequireSessionAuth()`; `@Get()`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(paramsSchema, params)`

## ParticipantQueueController

[backend/src/events/participant-queue.controller.ts](../../backend/src/events/participant-queue.controller.ts).

### POST /api/v1/participations/:participationId/queue-entries

Handler: [backend/src/events/participant-queue.controller.ts](../../backend/src/events/participant-queue.controller.ts#L23) — `join`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("participations/:participationId")`; `@RequireSessionAuth()`; `@Post("queue-entries")`; `@HttpCode(HttpStatus.CREATED)`.
- Validação/delegação: `validateOperationParams(participationQueueParamsSchema, params)`; `validateOperationBody(queueJoinBodySchema, body, request)`; `validateOperationIdempotencyKey(request)`

### GET /api/v1/participations/:participationId/queue

Handler: [backend/src/events/participant-queue.controller.ts](../../backend/src/events/participant-queue.controller.ts#L37) — `get`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller("participations/:participationId")`; `@RequireSessionAuth()`; `@Get("queue")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(participationQueueParamsSchema, params)`

### POST /api/v1/participations/:participationId/queue-entries/:queueEntryId/withdraw

Handler: [backend/src/events/participant-queue.controller.ts](../../backend/src/events/participant-queue.controller.ts#L47) — `withdraw`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("participations/:participationId")`; `@RequireSessionAuth()`; `@Post("queue-entries/:queueEntryId/withdraw")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(queueWithdrawalParamsSchema, params)`; `validateOperationBody(emptyOperationBody, body, request, true)`; `validateOperationIdempotencyKey(request)`

## StaffCalledRemovalController

[backend/src/events/staff-called-removal.controller.ts](../../backend/src/events/staff-called-removal.controller.ts).

### POST /api/v1/staff/events/:eventId/service-sessions/:serviceSessionId/remove

Handler: [backend/src/events/staff-called-removal.controller.ts](../../backend/src/events/staff-called-removal.controller.ts#L19) — `remove`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller('staff/events/:eventId/service-sessions/:serviceSessionId/remove')`; `@UseGuards(StaffEntryNoStoreGuard, SessionAuthGuard)`; `@Post()`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateStaffParams(serviceSessionParamsSchema, params)`; `validateOperationBody(emptyOperationBody, body, request, true)`; `validateOperationIdempotencyKey(request),`

## StaffHistoryController

[backend/src/events/staff-history.controller.ts](../../backend/src/events/staff-history.controller.ts).

### GET /api/v1/staff/events/:eventId/experiences/:experienceId/stations/:stationId/history/call-next

Handler: [backend/src/events/staff-history.controller.ts](../../backend/src/events/staff-history.controller.ts#L23) — `call`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Param() params: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("staff/events")`; `@UseGuards(StaffHistoryNoStoreGuard, SessionAuthGuard)`; `@Get(":eventId/experiences/:experienceId/stations/:stationId/history/call-next")`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `validateStaffParams(callNextParamsSchema, params)`

### GET /api/v1/staff/events/:eventId/service-sessions/:serviceSessionId/history/complete

Handler: [backend/src/events/staff-history.controller.ts](../../backend/src/events/staff-history.controller.ts#L30) — `complete`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Param() params: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("staff/events")`; `@UseGuards(StaffHistoryNoStoreGuard, SessionAuthGuard)`; `@Get(":eventId/service-sessions/:serviceSessionId/history/complete")`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `validateStaffParams(serviceSessionParamsSchema, params)`

### GET /api/v1/staff/events/:eventId/service-sessions/:serviceSessionId/history/absent

Handler: [backend/src/events/staff-history.controller.ts](../../backend/src/events/staff-history.controller.ts#L37) — `absent`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Param() params: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("staff/events")`; `@UseGuards(StaffHistoryNoStoreGuard, SessionAuthGuard)`; `@Get(":eventId/service-sessions/:serviceSessionId/history/absent")`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `validateStaffParams(serviceSessionParamsSchema, params)`

## StaffOperationsController

[backend/src/events/staff-operations.controller.ts](../../backend/src/events/staff-operations.controller.ts).

### POST /api/v1/staff/events/:eventId/experiences/:experienceId/stations/:stationId/call-next

Handler: [backend/src/events/staff-operations.controller.ts](../../backend/src/events/staff-operations.controller.ts#L22) — `callNext`.

- Parâmetros: `@CurrentUserId() staffUserId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("staff/events")`; `@RequireSessionAuth()`; `@Post(":eventId/experiences/:experienceId/stations/:stationId/call-next")`; `@HttpCode(HttpStatus.CREATED)`.
- Validação/delegação: `validateStaffParams(callNextParamsSchema, params)`; `validateStaffRequest(body, request)`

### POST /api/v1/staff/events/:eventId/service-sessions/:serviceSessionId/complete

Handler: [backend/src/events/staff-operations.controller.ts](../../backend/src/events/staff-operations.controller.ts#L32) — `complete`.

- Parâmetros: `@CurrentUserId() staffUserId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("staff/events")`; `@RequireSessionAuth()`; `@Post(":eventId/service-sessions/:serviceSessionId/complete")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateStaffParams(serviceSessionParamsSchema, params)`; `validateStaffRequest(body, request)`

### POST /api/v1/staff/events/:eventId/service-sessions/:serviceSessionId/absent

Handler: [backend/src/events/staff-operations.controller.ts](../../backend/src/events/staff-operations.controller.ts#L42) — `absent`.

- Parâmetros: `@CurrentUserId() staffUserId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("staff/events")`; `@RequireSessionAuth()`; `@Post(":eventId/service-sessions/:serviceSessionId/absent")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateStaffParams(serviceSessionParamsSchema, params)`; `validateStaffRequest(body, request)`

## StaffQueriesController

[backend/src/events/staff-queries.controller.ts](../../backend/src/events/staff-queries.controller.ts).

### GET /api/v1/staff/events

Handler: [backend/src/events/staff-queries.controller.ts](../../backend/src/events/staff-queries.controller.ts#L20) — `events`.

- Parâmetros: `@CurrentUserId() userId: string`.
- Decoradores: `@Controller("staff/events")`; `@RequireSessionAuth()`; `@Get()`; `@HttpCode(HttpStatus.OK)`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### GET /api/v1/staff/events/:eventId/experiences

Handler: [backend/src/events/staff-queries.controller.ts](../../backend/src/events/staff-queries.controller.ts#L32) — `experiences`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller("staff/events")`; `@RequireSessionAuth()`; `@Get(":eventId/experiences")`; `@HttpCode(HttpStatus.OK)`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `validateOperationParams(eventParams, params)`

### GET /api/v1/staff/events/:eventId/stations

Handler: [backend/src/events/staff-queries.controller.ts](../../backend/src/events/staff-queries.controller.ts#L42) — `stations`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller("staff/events")`; `@RequireSessionAuth()`; `@Get(":eventId/stations")`; `@HttpCode(HttpStatus.OK)`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `validateOperationParams(eventParams, params)`

### GET /api/v1/staff/events/:eventId/experiences/:experienceId/queue

Handler: [backend/src/events/staff-queries.controller.ts](../../backend/src/events/staff-queries.controller.ts#L55) — `queue`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`.
- Decoradores: `@Controller("staff/events")`; `@RequireSessionAuth()`; `@Get(":eventId/experiences/:experienceId/queue")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(queueParams, params)`

## StaffQueueRemovalController

[backend/src/events/staff-queue-removal.controller.ts](../../backend/src/events/staff-queue-removal.controller.ts).

### POST /api/v1/staff/events/:eventId/experiences/:experienceId/queue-entries/:queueEntryId/remove

Handler: [backend/src/events/staff-queue-removal.controller.ts](../../backend/src/events/staff-queue-removal.controller.ts#L20) — `remove`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller('staff/events/:eventId/experiences/:experienceId/queue-entries/:queueEntryId/remove')`; `@UseGuards(StaffEntryNoStoreGuard, SessionAuthGuard)`; `@Post()`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(paramsSchema, params)`; `validateOperationBody(emptyOperationBody, body, request, true)`; `validateOperationIdempotencyKey(request), expiresAt: this.policy.expiresAt() })`

## StaffStationStateController

[backend/src/events/staff-station-state.controller.ts](../../backend/src/events/staff-station-state.controller.ts).

### GET /api/v1/staff/events/:eventId/experiences/:experienceId/stations/:stationId/operational-state

Handler: [backend/src/events/staff-station-state.controller.ts](../../backend/src/events/staff-station-state.controller.ts#L18) — `read`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Param() params: unknown`.
- Decoradores: `@Controller('staff/events/:eventId/experiences/:experienceId/stations/:stationId/operational-state')`; `@UseGuards(StaffEntryNoStoreGuard, SessionAuthGuard)`; `@Get()`.
- Validação/delegação: `validateOperationParams(paramsSchema, params)`

## StationAvailabilityController

[backend/src/events/station-availability.controller.ts](../../backend/src/events/station-availability.controller.ts).

### PATCH /api/v1/staff/events/:eventId/stations/:stationId/availability

Handler: [backend/src/events/station-availability.controller.ts](../../backend/src/events/station-availability.controller.ts#L27) — `set`.

- Parâmetros: `@CurrentUserId() userId: string`; `@CurrentUser("sessionId") sessionId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("staff/events/:eventId/stations/:stationId/availability")`; `@RequireSessionAuth()`; `@Patch()`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationParams(paramsSchema, params)`; `validateOperationBody(bodySchema, body, request)`

## GamesController

[backend/src/games/games.controller.ts](../../backend/src/games/games.controller.ts).

### GET /api/v1/games

Handler: [backend/src/games/games.controller.ts](../../backend/src/games/games.controller.ts#L19) — `listGames`.

- Parâmetros: `@Query() rawQuery: Record<string, unknown>`.
- Decoradores: `@Controller("games")`; `@Get()`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateGamesQuery(rawQuery)`

## ParticipantAdmissionController

[backend/src/participations/participant-admission.controller.ts](../../backend/src/participations/participant-admission.controller.ts).

### POST /api/v1/events/lookup

Handler: [backend/src/participations/participant-admission.controller.ts](../../backend/src/participations/participant-admission.controller.ts#L80) — `lookup`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Post("events/lookup")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationBody(lookupBody, body, request)`

- Corpo estrito `{ accessCode }` e sessão autenticada. Código é normalizado pela função canônica de ingresso. Resposta HTTP 200 com `event` (id, nome, fuso, horários e fila externa) e `eligibility: { eligible, blockingReasons }`.
- Código inválido retorna 400 `VALIDATION_ERROR`, evento ausente retorna 404 `EVENT_NOT_FOUND`. Uma consulta bem-sucedida não garante a elegibilidade de uma criação futura, que é revalidada pelo POST de participação.

### POST /api/v1/participations

Handler: [backend/src/participations/participant-admission.controller.ts](../../backend/src/participations/participant-admission.controller.ts#L101) — `join`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Post("participations")`; `@HttpCode(HttpStatus.CREATED)`.
- Validação/delegação: `validateOperationBody(joinBody, body, request)`; `validateOperationIdempotencyKey(request)`

- Corpo JSON estrito `{ eventId }` com UUID, sessão autenticada e um `Idempotency-Key`. O servidor reavalia elegibilidade e cria ou reconcilia a participação. Resposta HTTP 201 com `{ participationId }`, inclusive no replay concluído válido.
- Bloqueios priorizados pelo controller são 404 `EVENT_NOT_FOUND`, 401 `USER_NOT_FOUND`, 403 `USER_INACTIVE`, **422 `PROFILE_INCOMPLETE`** e 409 para participação corrente, evento ainda não iniciado, inscrições encerradas ou evento sem prontidão. A guarda de sessão pode recusar antes desses ramos.
- Conflitos de idempotência usam 409 `IDEMPOTENCY_KEY_REUSED` ou `IDEMPOTENCY_IN_PROGRESS`. Intenção definitivamente abandonada usa 409 `ADMISSION_INTENT_ABANDONED`. Corpo, UUID ou chave inválidos usam 400 `VALIDATION_ERROR`. Resposta perdida exige consulta da intenção antes do reenvio.

### POST /api/v1/participations/admission-intents/lookup

Handler: [backend/src/participations/participant-admission.controller.ts](../../backend/src/participations/participant-admission.controller.ts#L116) — `lookupIntent`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Post("participations/admission-intents/lookup")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationBody(intentBody, body, request)`; `validateOperationIdempotencyKey(request)`

### POST /api/v1/participations/admission-intents/abandon

Handler: [backend/src/participations/participant-admission.controller.ts](../../backend/src/participations/participant-admission.controller.ts#L125) — `abandonIntent`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller()`; `@RequireSessionAuth()`; `@Post("participations/admission-intents/abandon")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: `validateOperationBody(intentBody, body, request)`; `validateOperationIdempotencyKey(request)`

## ParticipationLifecycleController

[backend/src/participations/participation-lifecycle.controller.ts](../../backend/src/participations/participation-lifecycle.controller.ts).

### GET /api/v1/participations/current

Handler: [backend/src/participations/participation-lifecycle.controller.ts](../../backend/src/participations/participation-lifecycle.controller.ts#L35) — `current`.

- Parâmetros: `@CurrentUserId() userId:string`.
- Decoradores: `@Controller("participations")`; `@UseGuards(participationNoStoreGuard, SessionAuthGuard)`; `@Get("current")`; `@HttpCode(200)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### GET /api/v1/participations/:participationId

Handler: [backend/src/participations/participation-lifecycle.controller.ts](../../backend/src/participations/participation-lifecycle.controller.ts#L38) — `byId`.

- Parâmetros: `@CurrentUserId() userId:string`; `@Param() params:unknown`.
- Decoradores: `@Controller("participations")`; `@UseGuards(participationNoStoreGuard, SessionAuthGuard)`; `@Get(":participationId")`; `@HttpCode(200)`.
- Validação/delegação: `validateOperationParams(lifecycleParams,params),participation=await this.queries.byId(userId,participationId)`

### POST /api/v1/participations/:participationId/cancel

Handler: [backend/src/participations/participation-lifecycle.controller.ts](../../backend/src/participations/participation-lifecycle.controller.ts#L44) — `cancel`.

- Parâmetros: `@CurrentUserId() userId:string`; `@Param() params:unknown`; `@Body() body:unknown`; `@Req() request:AuthenticatedRequest`.
- Decoradores: `@Controller("participations")`; `@UseGuards(participationNoStoreGuard, SessionAuthGuard)`; `@Post(":participationId/cancel")`; `@HttpCode(200)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### POST /api/v1/participations/:participationId/finish

Handler: [backend/src/participations/participation-lifecycle.controller.ts](../../backend/src/participations/participation-lifecycle.controller.ts#L47) — `finish`.

- Parâmetros: `@CurrentUserId() userId:string`; `@Param() params:unknown`; `@Body() body:unknown`; `@Req() request:AuthenticatedRequest`.
- Decoradores: `@Controller("participations")`; `@UseGuards(participationNoStoreGuard, SessionAuthGuard)`; `@Post(":participationId/finish")`; `@HttpCode(200)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

## StaffEntryController

[backend/src/participations/staff-entry.controller.ts](../../backend/src/participations/staff-entry.controller.ts).

### GET /api/v1/staff/events/:eventId/entry-control

Handler: [backend/src/participations/staff-entry.controller.ts](../../backend/src/participations/staff-entry.controller.ts#L30) — `read`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Param() params: unknown`.
- Decoradores: `@Controller("staff/events/:eventId/entry-control")`; `@UseGuards(StaffEntryNoStoreGuard, SessionAuthGuard)`; `@Get()`.
- Validação/delegação: `validateOperationParams(eventParams, params)`

### POST /api/v1/staff/events/:eventId/entry-control/participants/:participationId/confirm

Handler: [backend/src/participations/staff-entry.controller.ts](../../backend/src/participations/staff-entry.controller.ts#L36) — `confirm`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("staff/events/:eventId/entry-control")`; `@UseGuards(StaffEntryNoStoreGuard, SessionAuthGuard)`; `@Post("participants/:participationId/confirm")`; `@HttpCode(200)`.
- Validação/delegação: `validateOperationParams(confirmationParams, params)`; `validateOperationBody(emptyOperationBody, body, request, true)`; `validateOperationIdempotencyKey(request), expiresAt: this.policy.expiresAt() })`

### POST /api/v1/staff/events/:eventId/entry-control/call-next

Handler: [backend/src/participations/staff-entry.controller.ts](../../backend/src/participations/staff-entry.controller.ts#L46) — `callNext`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("staff/events/:eventId/entry-control")`; `@UseGuards(StaffEntryNoStoreGuard, SessionAuthGuard)`; `@Post('call-next')`; `@HttpCode(200)`.
- Validação/delegação: `validateOperationParams(eventParams, params)`; `validateOperationBody(emptyOperationBody, body, request, true)`; `validateOperationIdempotencyKey(request), expiresAt: this.policy.expiresAt() })`

- `eventId` UUID, corpo vazio `{}` ou ausente, sessão Staff do evento e `Idempotency-Key`. Chama o primeiro elegível em FIFO e responde HTTP 200 no formato `entryCallResult`, também usado pela resolução abaixo.
- Retorna 409 `ENTRY_CALL_PENDING` se já existe chamada, `ENTRY_QUEUE_EMPTY` se não há aguardando ou `EVENT_ENTRY_UNAVAILABLE` se ingresso não está permitido. Conflitos de chave usam `IDEMPOTENCY_REQUEST_CONFLICT` e `IDEMPOTENCY_IN_PROGRESS`.

### POST /api/v1/staff/events/:eventId/entry-control/calls/:callId/:action

Handler: [backend/src/participations/staff-entry.controller.ts](../../backend/src/participations/staff-entry.controller.ts#L55) — `resolve`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("staff/events/:eventId/entry-control")`; `@UseGuards(StaffEntryNoStoreGuard, SessionAuthGuard)`; `@Post('calls/:callId/:action')`; `@HttpCode(200)`.
- Validação/delegação valida eventId e callId como UUIDs e action com z.enum([confirm, absent, remove]). `validateOperationBody(emptyOperationBody, body, request, true)`; `validateOperationIdempotencyKey(request), expiresAt: this.policy.expiresAt() })`

- `eventId` e `callId` UUIDs. **`action` aceita exclusivamente `confirm`, `absent` ou `remove`**. Corpo vazio `{}` ou ausente, com `Content-Type: application/json` quando houver corpo e um `Idempotency-Key` único, não vazio, sem controles e de até 128 caracteres.
- HTTP 200 com `{ eventId, call, participation, requeued }`, validado por `entryCallResult`. `call` inclui id, participationId, status, calledAt e resolvedAt. `participation` inclui id, status, arenaEnteredAt, finishReason e externalQueueOrder. Ordens são strings ou null.
- `confirm` registra entrada e ativa a participação sob os critérios atuais. `absent` reinsere somente antes do corte permitido, informando `requeued`. Após o corte, finaliza com o motivo próprio. `remove` cancela a espera com `staff_external_wait_removed`. Nenhuma dessas ações altera catálogo ou uma estação.
- Validação usa 400 `VALIDATION_ERROR`. Sessão inválida usa 401. Acesso ao evento recusado ou chamada ausente usa 404 `RESOURCE_NOT_FOUND`. Chamada já resolvida usa 409 `ENTRY_CALL_NOT_PENDING`. Entrada indisponível usa 409 `EVENT_ENTRY_UNAVAILABLE`. Conflitos de chave usam 409 `IDEMPOTENCY_REQUEST_CONFLICT` ou `IDEMPOTENCY_IN_PROGRESS`.
- A transação revalida autorização após locks e reserva idempotência por ação e chamada. Replay válido usa a mesma chave e corpo. Consultar o estado antes de repetir uma resposta incerta. Fontes em [StaffEntryCallService](../../backend/src/participations/staff-entry-call.service.ts) e [validação HTTP](../../backend/src/common/http/operation-validation.ts).

### PATCH /api/v1/staff/events/:eventId/entry-control

Handler: [backend/src/participations/staff-entry.controller.ts](../../backend/src/participations/staff-entry.controller.ts#L65) — `setEnabled`.

- Parâmetros: `@CurrentUser() principal: AuthenticatedPrincipal`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() request: AuthenticatedRequest`.
- Decoradores: `@Controller("staff/events/:eventId/entry-control")`; `@UseGuards(StaffEntryNoStoreGuard, SessionAuthGuard)`; `@Patch()`.
- Validação/delegação: `validateOperationParams(eventParams, params)`; `validateOperationBody(toggleBody, body, request)`; `validateOperationIdempotencyKey(request), expiresAt: this.policy.expiresAt() })`

## ProfileQuestionnaireController

[backend/src/profile/profile-questionnaire.controller.ts](../../backend/src/profile/profile-questionnaire.controller.ts).

### GET /api/v1/profile/questionnaire

Handler: [backend/src/profile/profile-questionnaire.controller.ts](../../backend/src/profile/profile-questionnaire.controller.ts#L25) — `getQuestionnaire`.

- Parâmetros: `@CurrentUserId() userId: string`.
- Decoradores: `@Controller("profile")`; `@RequireSessionAuth()`; `@Get("questionnaire")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### PUT /api/v1/profile/questionnaire

Handler: [backend/src/profile/profile-questionnaire.controller.ts](../../backend/src/profile/profile-questionnaire.controller.ts#L33) — `saveQuestionnaire`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Body() body: unknown`.
- Decoradores: `@Controller("profile")`; `@RequireSessionAuth()`; `@Put("questionnaire")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

## ProfileController

[backend/src/profile/profile.controller.ts](../../backend/src/profile/profile.controller.ts).

### GET /api/v1/profile

Handler: [backend/src/profile/profile.controller.ts](../../backend/src/profile/profile.controller.ts#L21) — `getProfile`.

- Parâmetros: `@CurrentUserId() userId: string`.
- Decoradores: `@Controller("profile")`; `@RequireSessionAuth()`; `@Get()`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### GET /api/v1/profile/statistics

Handler: [backend/src/profile/profile.controller.ts](../../backend/src/profile/profile.controller.ts#L27) — `getStatistics`.

- Parâmetros: `@CurrentUserId() userId: string`.
- Decoradores: `@Controller("profile")`; `@RequireSessionAuth()`; `@Get("statistics")`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

### PATCH /api/v1/profile

Handler: [backend/src/profile/profile.controller.ts](../../backend/src/profile/profile.controller.ts#L33) — `updateProfile`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Body() body: unknown`.
- Decoradores: `@Controller("profile")`; `@RequireSessionAuth()`; `@Patch()`; `@HttpCode(HttpStatus.OK)`.
- Validação/delegação: Consulte o handler e os serviços delegados na fonte; validação pode ocorrer no helper comum.

## PushInstallationsController

[backend/src/push-notifications/push-installations.controller.ts](../../backend/src/push-notifications/push-installations.controller.ts).

### PUT /api/v1/me/push-installations/:installationId

Handler: [backend/src/push-notifications/push-installations.controller.ts](../../backend/src/push-notifications/push-installations.controller.ts#L13) — `register`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() req: AuthenticatedRequest`.
- Decoradores: `@Controller("me/push-installations")`; `@RequireSessionAuth()`; `@Put(":installationId")`; `@HttpCode(200)`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `validateOperationParams(installationParams, params)`; `validateOperationBody(installationBody, body, req)`

### DELETE /api/v1/me/push-installations/:installationId

Handler: [backend/src/push-notifications/push-installations.controller.ts](../../backend/src/push-notifications/push-installations.controller.ts#L21) — `unlink`.

- Parâmetros: `@CurrentUserId() userId: string`; `@Param() params: unknown`; `@Body() body: unknown`; `@Req() req: AuthenticatedRequest`.
- Decoradores: `@Controller("me/push-installations")`; `@RequireSessionAuth()`; `@Delete(":installationId")`; `@HttpCode(204)`; `@Header("Cache-Control", "no-store")`.
- Validação/delegação: `validateOperationParams(installationParams, params)`; `validateOperationBody(installationDelete, body, req)`

## Índice dos DTOs de entrada e projeções de saída

Os arquivos abaixo contêm os schemas vigentes (Zod), tipos e parsers. Os nomes de declarações são extraídos do fonte; os limites dependem também de refinements e helpers, não somente do nome do schema. Controllers também usam schemas locais: auth/totp-enrollment.controller.ts, events/admin-event-history.ts, admin-event-details.ts, admin-bi.ts e admin-audience.ts.

| Fonte | Schemas, parsers e tipos exportados |
| --- | --- |
| [backend/src/auth/admin-role-management.dto.ts](../../backend/src/auth/admin-role-management.dto.ts) | `grantAdminRoleBody`, `revokeAdminRoleBody`, `listGlobalAdminsQuery`, `lookupAdminAccountBody`, `globalAdminListResponse`, `adminAccountLookupResponse`, `managedRoleView`, `managedRoleResponse`, `GrantAdminRoleBody`, `RevokeAdminRoleBody` |
| [backend/src/auth/auth.dto.ts](../../backend/src/auth/auth.dto.ts) | `normalizeEmail`, `normalizeName`, `registerSchema`, `loginSchema`, `refreshSchema`, `twoFactorVerifySchema`, `RegisterDto`, `LoginDto`, `RefreshDto`, `TwoFactorVerifyDto`, `validateDto` |
| [backend/src/auth/email-verification.dto.ts](../../backend/src/auth/email-verification.dto.ts) | `emailVerificationConfirmSchema`, `emailVerificationRequestSchema` |
| [backend/src/evaluations/evaluation-read.dto.ts](../../backend/src/evaluations/evaluation-read.dto.ts) | `evaluationParams`, `isPreciseInstant`, `HistoryCursor`, `encodeHistoryCursor`, `historyQuery`, `HistoryPage` |
| [backend/src/evaluations/evaluation-write.dto.ts](../../backend/src/evaluations/evaluation-write.dto.ts) | `EVALUATION_COMMENT_LIMIT`, `submitEvaluationBody`, `editEvaluationBody`, `SubmitEvaluationBody`, `EditEvaluationBody`, `writeEvaluationParams`, `evaluationWriteResponse` |
| [backend/src/events/admin-close.dto.ts](../../backend/src/events/admin-close.dto.ts) | `adminCloseParams`, `adminCloseBody`, `AdminCloseBody` |
| [backend/src/events/admin-configuration.dto.ts](../../backend/src/events/admin-configuration.dto.ts) | `configurationName`, `configurationTimezone`, `createEventBody`, `updateEventBody`, `experienceBody`, `configurationUnicodeReason`, `createExperienceBody`, `stationBody`, `configurationBodies`, `ConfigOperation`, `configurationEventParams`, `configurationStaffMember`, `configurationExperienceParams`, `configurationStationParams`, `effectivePhase`, `encodeConfigurationCursor`, `configurationQuery`, `ConfigurationPage`, `configurationOperationViewSchema`, `configurationEventViewSchema`, `configurationExperienceViewSchema`, `parseConfigurationExperienceRow`, `configurationStationViewSchema` |
| [backend/src/events/admin-experience-templates.dto.ts](../../backend/src/events/admin-experience-templates.dto.ts) | `templateView`, `templateResponse`, `templateCounts`, `templateParams`, `createTemplateBody`, `editTemplateBody`, `transitionTemplateBody`, `templateQuery`, `TemplatePage`, `TemplateView`, `TemplateMutation` |
| [backend/src/events/admin-external-queue.dto.ts](../../backend/src/events/admin-external-queue.dto.ts) | `adminExternalQueueParams`, `adminExternalQueueBody` |
| [backend/src/events/admin-general-bi.dto.ts](../../backend/src/events/admin-general-bi.dto.ts) | `BI_EVENT_LIMIT`, `BI_RANKING_LIMIT`, `generalBiRequest`, `generalBiExportRequest`, `generalBiEventsRequest`, `GeneralBiRequest`, `GeneralBiPeriod`, `GeneralBiEventsRequest`, `generalBiEvent`, `generalBiRanking`, `generalBiEventMetrics`, `generalBiOverviewEventMetrics`, `generalBiOverviewMetrics`, `GeneralBiReport` |
| [backend/src/events/admin-schedule.dto.ts](../../backend/src/events/admin-schedule.dto.ts) | `normalizeScheduleInstant`, `adminScheduleParams`, `adminScheduleBody` |
| [backend/src/events/experience-queue-control.dto.ts](../../backend/src/events/experience-queue-control.dto.ts) | `experienceQueueControlParams`, `experienceQueueControlBody`, `experienceQueueControlState`, `ExperienceQueueControlState` |
| [backend/src/events/participant-queue.dto.ts](../../backend/src/events/participant-queue.dto.ts) | `participationQueueParamsSchema`, `queueWithdrawalParamsSchema`, `queueJoinBodySchema` |
| [backend/src/events/staff-operation.dto.ts](../../backend/src/events/staff-operation.dto.ts) | `callNextParamsSchema`, `serviceSessionParamsSchema`, `validateStaffRequest` |
| [backend/src/games/games.dto.ts](../../backend/src/games/games.dto.ts) | `DEFAULT_GAMES_LIMIT`, `MIN_GAMES_LIMIT`, `MAX_GAMES_LIMIT`, `MAX_GAME_NAME_LENGTH`, `listGamesQuerySchema`, `ListGamesQueryDto`, `validateGamesQuery` |
| [backend/src/participations/participation-lifecycle.dto.ts](../../backend/src/participations/participation-lifecycle.dto.ts) | `lifecycleParams`, `externalEntryCallView`, `participationView`, `finishedParticipationView`, `ExternalEntryCallView`, `ParticipationView`, `FinishedParticipationView` |
| [backend/src/profile/profile-questionnaire.dto.ts](../../backend/src/profile/profile-questionnaire.dto.ts) | `getReferenceCivilTimezone`, `isValidGregorianCivilDate`, `getServerCivilDateToday`, `buildUpsertQuestionnaireSchema`, `UpsertQuestionnaireDto`, `validateUpsertQuestionnaireDto` |
| [backend/src/profile/profile.dto.ts](../../backend/src/profile/profile.dto.ts) | `updateProfileSchema`, `UpdateProfileDto`, `validateUpdateProfileDto` |
| [backend/src/push-notifications/push-installations.dto.ts](../../backend/src/push-notifications/push-installations.dto.ts) | `installationParams`, `installationBody`, `InstallationInput`, `installationDelete` |

## Respostas, erros e evolução

As respostas administrativas são validadas por configurationEventViewSchema, configurationExperienceViewSchema e configurationStationViewSchema, eventBiSchema e schemas de Histórico/BI Geral. O frontend faz parsing nos serviços correspondentes; campos opcionais recém-adicionados preservam respostas antigas quando o parser explicitamente o aceita. Não generalizar tolerância para corpos de escrita estritos.

O endpoint PATCH /admin/events/:eventId aceita nome/ícone/localização em um comando e não aceita expectedUpdatedAt. PATCH de schedule valida expectedUpdatedAt nas condições de seu DTO. Comandos de catálogo não recebem versão esperada e utilizam lock/transação e idempotência. POST remove de estação não remove modelo nem experiências de outros eventos. GET de experiências Participante é diferente da projeção administrativa e não é o antigo GET /events/:eventId proposto.

Falhas de entrada 400, sessão 401, concessão 403, recurso 404, conflito/elegibilidade 409, perfil incompleto 422, limitação 429 e indisponibilidade 503 são determinadas por domínio, sem enumerar dados protegidos indevidamente. O status isolado não prova resultado de uma operação cuja resposta se perdeu. Consulte [filtro](../../backend/src/common/errors/problem-details.filter.ts), [validação de operação](../../backend/src/common/http/operation-validation.ts) e mapeadores *.problem.ts. Não há promessa de que toda rota publique OpenAPI nem exemplo de erro único que substitua os mapeadores.
