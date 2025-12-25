import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import type { RequestWithUser } from '../auth/jwt-auth.guard';

@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('kpis')
  async kpis(@CurrentUser() user: RequestWithUser['user']) {
    return this.analytics.getKpis(user);
  }

  @Get('agents')
  async agents(@CurrentUser() user: RequestWithUser['user']) {
    return this.analytics.getAgentMetrics(user);
  }

  @Get('sentiment-trends')
  async sentiment(
    @CurrentUser() user: RequestWithUser['user'],
    @Query('range') range?: string,
  ) {
    return this.analytics.sentimentTrends(user, range);
  }

  @Get('ticket-volume')
  async volume(
    @CurrentUser() user: RequestWithUser['user'],
    @Query('range') range?: string,
  ) {
    return this.analytics.ticketVolume(user, range);
  }
}
