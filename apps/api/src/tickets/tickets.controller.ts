import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import type { RequestWithUser } from '../auth/jwt-auth.guard';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { ListTicketsDto } from './dto/list-tickets.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { CreateMessageDto } from './dto/create-message.dto';
import { EmailReplyDto } from './dto/email-reply.dto';
import { EmailReplyService } from './email-reply.service';
import { EmailRewriteDto } from './dto/email-rewrite.dto';
import { KnowledgeService } from '../knowledge/knowledge.service';

@Controller('tickets')
@UseGuards(JwtAuthGuard)
export class TicketsController {
  constructor(
    private readonly ticketsService: TicketsService,
    private readonly emailReplyService: EmailReplyService,
    private readonly knowledgeService: KnowledgeService,
  ) {}

  @Post()
  create(
    @CurrentUser() user: RequestWithUser['user'],
    @Body() dto: CreateTicketDto,
  ) {
    return this.ticketsService.createTicket(user, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: RequestWithUser['user'],
    @Query() query: ListTicketsDto,
  ) {
    return this.ticketsService.listTickets(user, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
  ) {
    return this.ticketsService.getTicket(user, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
    @Body() dto: UpdateTicketDto,
  ) {
    return this.ticketsService.updateTicket(user, id, dto);
  }

  @Patch(':id/assign')
  assign(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
    @Body() dto: AssignTicketDto,
  ) {
    return this.ticketsService.assignTicket(user, id, dto);
  }

  @Post(':id/messages')
  addMessage(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
    @Body() dto: CreateMessageDto,
  ) {
    return this.ticketsService.addMessage(user, id, dto);
  }

  @Post(':id/email-reply')
  sendEmailReply(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
    @Body() dto: EmailReplyDto,
  ) {
    return this.emailReplyService.sendReply(user, id, dto);
  }

  @Post(':id/email-reply/rewrite')
  rewriteEmail(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
    @Body() dto: EmailRewriteDto,
  ) {
    return this.emailReplyService.rewriteDraft(user, id, dto.draftText, dto.tone);
  }

  @Get(':id/closure-summary')
  getClosure(@CurrentUser() user: RequestWithUser['user'], @Param('id') id: string) {
    return this.ticketsService.generateClosureSummary(user, id);
  }

  @Post(':id/closure-summary/regenerate')
  regenerateClosure(@CurrentUser() user: RequestWithUser['user'], @Param('id') id: string) {
    return this.ticketsService.generateClosureSummary(user, id);
  }

  @Post(':id/ai/suggest')
  suggest(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
    @Body() body: { mode: 'SOLUTION' | 'DRAFT_REPLY'; tone?: string },
  ) {
    return this.knowledgeService.suggestForTicket(user, id, body.mode);
  }
}
