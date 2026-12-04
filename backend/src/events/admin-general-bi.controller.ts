import { Body, Controller, Get, HttpCode, Inject, Post, Query, UseGuards, type CanActivate } from '@nestjs/common';
import { CurrentUser, CurrentUserId } from '../auth/current-user.decorator';
import { SessionAuthGuard } from '../auth/session-auth.guard';
import { generalBiEventsRequest, generalBiExportRequest, generalBiRequest } from './admin-general-bi.dto';
import { AdminGeneralBiService, generalBiProblem } from './admin-general-bi.service';
import { exportGeneralBi } from './admin-general-bi.export';

const generalBiNoStoreGuard: CanActivate = {
  canActivate(context) {
    context.switchToHttp().getResponse<{ setHeader(name: string, value: string): void }>()
      .setHeader('Cache-Control', 'no-store');
    return true;
  },
};

@Controller('admin/bi')
@UseGuards(generalBiNoStoreGuard, SessionAuthGuard)
export class AdminGeneralBiController {
  constructor(@Inject(AdminGeneralBiService) private readonly bi: AdminGeneralBiService) {}

  @Get('events')
  events(@CurrentUserId() userId: string, @CurrentUser('sessionId') sessionId: string, @Query() value: unknown) {
    const input = generalBiEventsRequest.safeParse(value);
    if (!input.success) throw generalBiProblem('VALIDATION_ERROR', 'Confira o período, a pesquisa e a página.');
    return this.bi.events({ userId, sessionId }, input.data);
  }

  @Post('report')
  @HttpCode(200)
  report(@CurrentUserId() userId: string, @CurrentUser('sessionId') sessionId: string, @Body() value: unknown) {
    const input = generalBiRequest.safeParse(value);
    if (!input.success) throw generalBiProblem('VALIDATION_ERROR', 'Confira o período e os eventos selecionados.');
    return this.bi.report({ userId, sessionId }, input.data);
  }

  @Post('export')
  @HttpCode(200)
  async export(@CurrentUserId() userId: string, @CurrentUser('sessionId') sessionId: string, @Body() value: unknown) {
    const input = generalBiExportRequest.safeParse(value);
    if (!input.success) throw generalBiProblem('VALIDATION_ERROR', 'Confira os filtros e o formato da exportação.');
    return exportGeneralBi(await this.bi.report({ userId, sessionId }, input.data.report), input.data.format);
  }
}
