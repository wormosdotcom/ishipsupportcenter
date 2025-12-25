import { Module } from '@nestjs/common';
import { EmailAdminController } from './email-admin.controller';
import { EmailIngestionModule } from '../email-ingestion/email-ingestion.module';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SystemController } from './system.controller';

@Module({
  imports: [AuthModule, PrismaModule, EmailIngestionModule],
  controllers: [EmailAdminController, SystemController],
})
export class AdminModule {}
