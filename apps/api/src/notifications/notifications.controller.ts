import { Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUser } from '../common/current-user.decorator';
import type { RequestWithUser } from '../auth/jwt-auth.guard';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: RequestWithUser['user']) {
    return this.prisma.notification.findMany({
      where: { orgId: user.orgId },
      orderBy: { sentAt: 'desc' },
      take: 100,
    });
  }

  @Patch(':id/mark-read')
  async markRead(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
  ) {
    await this.prisma.notification.updateMany({
      where: { id, orgId: user.orgId },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }
}
