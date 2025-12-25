import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ShiftsService } from './shifts.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import type { RequestWithUser } from '../auth/jwt-auth.guard';

@Controller('shifts')
@UseGuards(JwtAuthGuard)
export class ShiftsController {
  constructor(private readonly shifts: ShiftsService) {}

  @Get('slots')
  list(@CurrentUser() user: RequestWithUser['user']) {
    return this.shifts.listSlots(user.orgId);
  }

  @Post('slots')
  create(
    @CurrentUser() user: RequestWithUser['user'],
    @Body() body: { agentId: string; dayOfWeek: number; startTime: string; endTime: string },
  ) {
    return this.shifts.createSlot(user.orgId, body);
  }

  @Patch('slots/:id')
  update(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
    @Body() body: Partial<{ agentId: string; dayOfWeek: number; startTime: string; endTime: string; isActive: boolean }>,
  ) {
    return this.shifts.updateSlot(user.orgId, id, body);
  }

  @Delete('slots/:id')
  delete(@CurrentUser() user: RequestWithUser['user'], @Param('id') id: string) {
    return this.shifts.deleteSlot(user.orgId, id);
  }
}
