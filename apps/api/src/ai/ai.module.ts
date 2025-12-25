import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { AiService } from './ai.service';
import { CommonModule } from '../common/common.module';

@Module({
  imports: [ConfigModule, PrismaModule, CommonModule],
  providers: [AiService],
  exports: [AiService],
})
export class AiModule {}
