import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ChannelType } from '@prisma/client';

export class CreateCustomerDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class AddWhatsappContactDto {
  @IsString()
  @MaxLength(40)
  whatsappNumber!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;
}

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(orgId: string, dto: CreateCustomerDto) {
    return this.prisma.customer.create({
      data: {
        orgId,
        name: dto.name,
        notes: dto.notes,
      },
    });
  }

  async findAll(orgId: string) {
    return this.prisma.customer.findMany({
      where: { orgId },
      include: { contacts: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(orgId: string, id: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { orgId, id },
      include: { contacts: true },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  private normalizeNumber(input: string) {
    const digits = input.replace(/[^\d+]/g, '');
    if (!digits) throw new BadRequestException('Invalid WhatsApp number');
    return digits.startsWith('+') ? digits : `+${digits}`;
  }

  async addWhatsappContact(
    orgId: string,
    customerId: string,
    dto: AddWhatsappContactDto,
  ) {
    const customer = await this.prisma.customer.findFirst({
      where: { orgId, id: customerId },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    const normalized = this.normalizeNumber(dto.whatsappNumber);
    const existing = await this.prisma.customerContact.findFirst({
      where: { orgId, whatsappNumber: normalized },
    });
    if (existing && existing.customerId === customerId) {
      return existing;
    }
    if (existing && existing.customerId !== customerId) {
      throw new BadRequestException(
        'Number already linked to another customer',
      );
    }

    return this.prisma.customerContact.create({
      data: {
        orgId,
        customerId,
        contactType: ChannelType.WHATSAPP,
        whatsappNumber: normalized,
        phone: normalized,
        label: dto.label ?? 'WhatsApp',
        isPrimary: existing ? existing.isPrimary : true,
      },
    });
  }
}
