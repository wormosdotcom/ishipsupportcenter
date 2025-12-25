import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { KnowledgeService } from './knowledge.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import type { RequestWithUser } from '../auth/jwt-auth.guard';
import multer from 'multer';

@Controller('knowledge')
@UseGuards(JwtAuthGuard)
export class KnowledgeController {
  constructor(private readonly knowledge: KnowledgeService) {}

  @Post('files/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 25 * 1024 * 1024 },
      storage: multer.memoryStorage(),
      fileFilter: (_req, file, cb) => {
        const allowed = ['application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
        if (allowed.includes(file.mimetype)) return cb(null, true);
        cb(new Error('Unsupported file type'));
      },
    }),
  )
  upload(
    @CurrentUser() user: RequestWithUser['user'],
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.knowledge.handleUpload(user, file);
  }

  @Get('files')
  list(@CurrentUser() user: RequestWithUser['user']) {
    return this.knowledge.listFiles(user.orgId);
  }

  @Get('files/:id')
  getFile(@CurrentUser() user: RequestWithUser['user'], @Param('id') id: string) {
    return this.knowledge.getFile(user.orgId, id);
  }

  @Post('search')
  search(@CurrentUser() user: RequestWithUser['user'], @Body() body: { queryText: string; topK?: number }) {
    return this.knowledge.search(user.orgId, body.queryText, body.topK ?? 6);
  }

  @Post('ask')
  ask(
    @CurrentUser() user: RequestWithUser['user'],
    @Body() body: { queryText: string; optionalContext?: string; topK?: number },
  ) {
    return this.knowledge.ask(user, body.queryText, body.optionalContext ?? '', body.topK ?? 6);
  }
}
