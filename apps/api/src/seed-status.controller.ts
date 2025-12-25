import { Controller, Get } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';

@Controller()
export class SeedStatusController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('seed-status')
  async seedStatus() {
    const org = await this.prisma.org.findFirst({
      include: { users: { select: { email: true } } },
    });

    if (!org) {
      return { seeded: false };
    }

    return {
      seeded: true,
      orgId: org.id,
      users: org.users.map((u) => u.email),
    };
  }
}
