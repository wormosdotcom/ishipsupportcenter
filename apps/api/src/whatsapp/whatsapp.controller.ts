import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import type { RequestWithUser } from '../auth/jwt-auth.guard';
import { SendWhatsappDto } from './whatsapp.dto';

@Controller('tickets')
@UseGuards(JwtAuthGuard)
export class WhatsappTicketController {
  constructor(private readonly whatsappService: WhatsappService) {}

  @Post(':id/whatsapp-send')
  sendMessage(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
    @Body() dto: SendWhatsappDto,
  ) {
    return this.whatsappService.sendFromPortal(user, id, dto.bodyText);
  }

  @Get(':id/whatsapp-history')
  history(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
  ) {
    return this.whatsappService.getTicketHistory(user.orgId, id);
  }
}

@Controller('whatsapp')
@UseGuards(JwtAuthGuard)
export class WhatsappController {
  constructor(private readonly whatsappService: WhatsappService) {}

  @Get('chats')
  listChats() {
    return this.whatsappService.listChats();
  }

  @Get('status')
  async status(@CurrentUser() user: RequestWithUser['user']) {
    const state = await this.whatsappService.getStatus(user.orgId);
    return {
      ready: state?.status === 'CONNECTED',
      status: state?.status ?? 'DISCONNECTED',
      lastStatusAt: state?.statusAt,
      qr: state?.lastQr ?? null,
    };
  }

  @Get('qr')
  async qr(@CurrentUser() user: RequestWithUser['user']) {
    const state = await this.whatsappService.getStatus(user.orgId);
    return { qr: state?.lastQr ?? null };
  }

  @Post('restart')
  restart(@CurrentUser() user: RequestWithUser['user']) {
    return this.whatsappService.restartClient(user.orgId, 'manual restart');
  }

  @Post('logout')
  logout(@CurrentUser() user: RequestWithUser['user']) {
    return this.whatsappService.logout(user.orgId);
  }

  @Post('chats/:chatId/create-ticket')
  createTicket(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('chatId') chatId: string,
  ) {
    return this.whatsappService.createTicketFromChat(user.orgId, chatId);
  }
}
