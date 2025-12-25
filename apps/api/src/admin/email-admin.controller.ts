import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { EmailIngestionService } from '../email-ingestion/email-ingestion.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUser } from '../common/current-user.decorator';
import type { RequestWithUser } from '../auth/jwt-auth.guard';

@Controller('admin/email/ingestion')
@UseGuards(JwtAuthGuard)
export class EmailAdminController {
  constructor(
    private readonly ingestionService: EmailIngestionService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('run-once')
  async runOnce() {
    await this.ingestionService.triggerRun();
    return { enqueued: true };
  }

  @Get('status')
  async status(@CurrentUser() user: RequestWithUser['user']) {
    const state = await this.prisma.emailIngestionState.findFirst({
      where: { orgId: user.orgId },
    });
    return {
      lastUid: state?.lastUid ?? 0,
      lastRunAt: state?.lastRunAt,
      lastError: state?.lastError,
    };
  }
}
