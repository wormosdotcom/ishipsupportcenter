import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { KnowledgeIngestionWorker } from './knowledge.worker';
import { promises as fs } from 'fs';
import path from 'path';
import { v4 as uuid } from 'uuid';
import { EmbeddingService } from './embedding.service';
import { KnowledgeFileStatus } from '@prisma/client';
import { AiService } from '../ai/ai.service';

const STORAGE_ROOT = path.join(process.cwd(), 'storage', 'knowledge');

@Injectable()
export class KnowledgeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly worker: KnowledgeIngestionWorker,
    private readonly embeddings: EmbeddingService,
    private readonly ai: AiService,
  ) {}

  private async ensureDir(dir: string) {
    await fs.mkdir(dir, { recursive: true });
  }

  async handleUpload(user: { orgId: string; sub: string }, file: Express.Multer.File) {
    const id = uuid();
    const dir = path.join(STORAGE_ROOT, user.orgId, id);
    await this.ensureDir(dir);
    const storagePath = path.join(dir, 'original');
    await fs.writeFile(storagePath, file.buffer);
    await this.prisma.knowledgeBaseFile.create({
      data: {
        id,
        orgId: user.orgId,
        fileName: file.originalname,
        originalName: file.originalname,
        mimeType: file.mimetype,
        fileSize: file.size,
        storagePath,
        uploadedById: user.sub,
        status: KnowledgeFileStatus.UPLOADED,
      },
    });
    await this.worker.enqueue({ fileId: id, orgId: user.orgId, path: storagePath, mimeType: file.mimetype });
    return { id, status: 'enqueued' };
  }

  async listFiles(orgId: string) {
    return this.prisma.knowledgeBaseFile.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getFile(orgId: string, id: string) {
    const file = await this.prisma.knowledgeBaseFile.findFirst({ where: { id, orgId }, include: { uploader: true } });
    if (!file) throw new NotFoundException('File not found');
    return file;
  }

  async search(orgId: string, queryText: string, topK = 6) {
    const embedding = await this.embeddings.embed(queryText);
    const vectorLiteral = `[${embedding.join(',')}]`;
    const rows = await this.prisma.$queryRawUnsafe<any[]>(
      `SELECT c."id", c."fileId", c."chunkIndex", c."contentText", c."sourceLabel", c."metaJson", kb."fileName",
        1 - (c.embedding <=> $1::vector) as similarity
        FROM "KBChunk" c
        JOIN "KnowledgeBaseFile" kb ON kb.id = c."fileId"
        WHERE c."orgId" = $2
        ORDER BY c.embedding <=> $1::vector
        LIMIT $3`,
      vectorLiteral,
      orgId,
      topK,
    );
    return rows.map((r) => ({
      id: r.id,
      fileId: r.fileId,
      fileName: r.fileName,
      chunkIndex: r.chunkIndex,
      excerpt: (r.contentText as string).slice(0, 400),
      similarity: Number(r.similarity ?? 0),
      sourceLabel: r.sourceLabel,
    }));
  }

  async ask(
    user: { orgId: string; sub: string },
    queryText: string,
    optionalContext: string,
    topK = 6,
  ) {
    const chunks = await this.search(user.orgId, queryText, topK);
    const promptContext = chunks
      .map((c) => `Source ${c.sourceLabel}: ${c.excerpt}`)
      .join('\n');
    const chatRes = await this.ai.chat(
      [
        {
          role: 'system',
          content:
            'Answer using only provided sources. Cite source labels. If not found, say Not found in KB.',
        },
        { role: 'user', content: `Question: ${queryText}\nContext: ${optionalContext}\nSources:\n${promptContext}` },
      ],
      400,
    );
    await this.ai.logAi({
      orgId: user.orgId,
      action: 'KNOWLEDGE_ASK',
      ticketId: undefined,
      ticketMessageId: undefined,
      input: { queryText, optionalContext },
      output: { answer: chatRes.content, citations: chunks },
      model: undefined,
    });
    return { answerText: chatRes.content, citations: chunks };
  }

  async suggestForTicket(user: { orgId: string; sub: string }, ticketId: string, mode: 'SOLUTION' | 'DRAFT_REPLY') {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id: ticketId, orgId: user.orgId },
      include: {
        threads: {
          include: {
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 3,
            },
          },
        },
        customer: true,
      },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');
    const lastInbound = ticket.threads
      .flatMap((t) => t.messages)
      .filter((m) => m.direction === 'INBOUND')
      .slice(0, 3)
      .map((m) => m.bodyText ?? '')
      .join('\n');

    const retrieval = await this.search(
      user.orgId,
      `${ticket.subject}\n${lastInbound}\n${ticket.customer?.name ?? ''}`,
      6,
    );
    const ragContext = retrieval.map((r) => `${r.sourceLabel}: ${r.excerpt}`).join('\n');
    const question =
        mode === 'SOLUTION'
          ? 'Provide a support resolution plan with steps and brief rationale. Include citations.'
          : 'Draft a concise support-style customer reply. Include citations.';
    const chatRes = await this.ai.chat(
      [
        {
          role: 'system',
          content:
            'Use the provided KB snippets to answer. Include source labels inline (e.g., [sourceLabel]). Do not invent details.',
        },
        {
          role: 'user',
          content: `Ticket: ${ticket.subject}\nMessages:\n${lastInbound}\nRequest: ${question}\nSources:\n${ragContext}`,
        },
      ],
      400,
    );
    await this.ai.logAi({
      orgId: user.orgId,
      ticketId: ticket.id,
      action: 'TICKET_SUGGESTION',
      input: { mode, ticketId },
      output: { suggestionText: chatRes.content, citations: retrieval },
      model: undefined,
    });
    return { suggestionText: chatRes.content, citations: retrieval };
  }
}
