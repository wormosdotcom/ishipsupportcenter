import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    orgId: string;
    actorId?: string | null;
    entityType: string;
    entityId: string;
    action: string;
    summary?: string;
    metaJson?: Record<string, any>;
  }) {
    const { orgId, actorId, entityType, entityId, action, summary, metaJson } =
      params;
    try {
      await this.prisma.auditLog.create({
        data: {
          orgId,
          actorId: actorId ?? null,
          entityType,
          entityId,
          action,
          summary,
          metaJson,
        },
      });
    } catch (err) {
      // Audit failures should never block the request
      // eslint-disable-next-line no-console
      console.warn('Audit log failed', (err as Error).message);
    }
  }
}
