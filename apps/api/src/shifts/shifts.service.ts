import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.service';

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listSlots(orgId: string) {
    return this.prisma.shiftSlot.findMany({
      where: { orgId },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  async createSlot(orgId: string, data: { agentId: string; dayOfWeek: number; startTime: string; endTime: string }) {
    const slot = await this.prisma.shiftSlot.create({
      data: { orgId, agentId: data.agentId, dayOfWeek: data.dayOfWeek, startTime: data.startTime, endTime: data.endTime },
    });
    await this.audit.log({
      orgId,
      actorId: data.agentId,
      entityType: 'SHIFT',
      entityId: slot.id,
      action: 'SHIFT_SLOT_CREATED',
      summary: `Slot for agent ${data.agentId} on day ${data.dayOfWeek}`,
    });
    return slot;
  }

  async updateSlot(orgId: string, id: string, data: Partial<{ agentId: string; dayOfWeek: number; startTime: string; endTime: string; isActive: boolean }>) {
    const existing = await this.prisma.shiftSlot.findFirst({ where: { id, orgId } });
    if (!existing) throw new NotFoundException('Slot not found');
    const updated = await this.prisma.shiftSlot.update({
      where: { id },
      data,
    });
    await this.audit.log({
      orgId,
      actorId: data.agentId ?? undefined,
      entityType: 'SHIFT',
      entityId: id,
      action: 'SHIFT_SLOT_UPDATED',
      summary: 'Shift slot updated',
      metaJson: data,
    });
    return updated;
  }

  async deleteSlot(orgId: string, id: string) {
    await this.prisma.shiftSlot.delete({ where: { id } });
    await this.audit.log({
      orgId,
      entityType: 'SHIFT',
      entityId: id,
      action: 'SHIFT_SLOT_DELETED',
      summary: 'Shift slot removed',
    });
    return { deleted: true };
  }
}
