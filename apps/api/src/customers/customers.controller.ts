import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  CustomersService,
  CreateCustomerDto,
  AddWhatsappContactDto,
} from './customers.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import type { RequestWithUser } from '../auth/jwt-auth.guard';

@Controller('customers')
@UseGuards(JwtAuthGuard)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  findAll(@CurrentUser() user: RequestWithUser['user']) {
    return this.customersService.findAll(user.orgId);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
  ) {
    return this.customersService.findOne(user.orgId, id);
  }

  @Post()
  create(
    @CurrentUser() user: RequestWithUser['user'],
    @Body() dto: CreateCustomerDto,
  ) {
    return this.customersService.create(user.orgId, dto);
  }

  @Post(':id/contacts/whatsapp')
  addWhatsapp(
    @CurrentUser() user: RequestWithUser['user'],
    @Param('id') id: string,
    @Body() dto: AddWhatsappContactDto,
  ) {
    return this.customersService.addWhatsappContact(user.orgId, id, dto);
  }
}
