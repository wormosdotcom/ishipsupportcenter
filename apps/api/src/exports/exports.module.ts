import { Module } from '@nestjs/common';
import { ExportsController } from './exports.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [ExportsController],
})
export class ExportsModule {}
