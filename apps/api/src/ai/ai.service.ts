import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OpenAI } from 'openai';
import { PrismaService } from '../prisma/prisma.service';
import { Sentiment, Ticket } from '@prisma/client';
import { AuditService } from '../common/audit.service';

const DEFAULT_MODEL = 'gpt-4o-mini';

export type RewriteTone = 'SOC_PROFESSIONAL' | 'FORMAL' | 'FRIENDLY' | 'CONCISE' | 'VERY_SHORT';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private client: OpenAI | null;
  private model: string;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {
    const apiKey = this.config.get<string>('OPENAI_API_KEY');
    this.client = apiKey ? new OpenAI({ apiKey }) : null;
    this.model = this.config.get<string>('OPENAI_MODEL') ?? DEFAULT_MODEL;
  }

  async chat(messages: OpenAI.Chat.ChatCompletionMessageParam[], maxTokens?: number) {
    if (!this.client) {
      return { content: '[[AI disabled: no API key]]' };
    }
    const completion = await this.client.chat.completions.create({
      model: this.model,
      messages,
      max_tokens: maxTokens,
      temperature: 0.3,
    });
    const content = completion.choices[0]?.message?.content ?? '';
    return { content, completion };
  }

  async logAi(params: {
    orgId: string;
    ticketId?: string;
    ticketMessageId?: string;
    action: string;
    input: unknown;
    output: unknown;
    model?: string;
  }) {
    try {
      await this.prisma.aILog.create({
        data: {
          orgId: params.orgId,
          ticketId: params.ticketId,
          ticketMessageId: params.ticketMessageId,
          action: params.action,
          inputJson: params.input as any,
          outputJson: params.output as any,
          model: params.model ?? this.model,
        },
      });
    } catch (err) {
      this.logger.warn(`Failed to persist AI log ${params.action}: ${(err as Error).message}`);
    }
  }

  async rewriteEmailReply(input: {
    orgId: string;
    ticketId?: string;
    ticketContext?: string;
    customerContext?: string;
    draftText: string;
    tone: RewriteTone;
  }) {
    const prompt = [
      {
        role: 'system' as const,
        content:
          'Rewrite the following email reply into the requested iShip Support tone. Keep it concise, clear, and professional. Provide only the rewritten body.',
      },
      {
        role: 'user' as const,
        content: `Tone: ${input.tone}\nContext: ${input.ticketContext ?? ''}\nCustomer context: ${
          input.customerContext ?? ''
        }\nDraft:\n${input.draftText}`,
      },
    ];
    const maxTokens = Number(this.config.get<string>('AI_MAX_TOKENS_REPLY') ?? '800');
    const result = await this.chat(prompt, maxTokens);
    const rewrittenText = result.content.trim();
    await this.logAi({
      orgId: input.orgId,
      ticketId: input.ticketId,
      action: 'REWRITE',
      input,
      output: { rewrittenText },
      model: this.model,
    });
    await this.audit.log({
      orgId: input.orgId,
      entityType: 'AI',
      entityId: input.ticketId ?? 'rewrite',
      action: 'REWRITE',
      summary: 'AI rewrite generated',
    });
    return {
      rewrittenText,
      rewrittenHtml: `<p>${rewrittenText}</p>`,
      confidence: 0.9,
      keyChanges: ['Tone adjusted', 'Clarity improved'],
    };
  }

  async generateWhatsappUpdate(input: {
    orgId: string;
    ticketId?: string;
    subject: string;
    lastReplySummary: string;
  }) {
    const prompt = [
      {
        role: 'system' as const,
        content:
          'Create a short WhatsApp-safe update (max 240 chars). Mention that an email reply was sent. Keep it friendly and concise.',
      },
      {
        role: 'user' as const,
        content: `Ticket subject: ${input.subject}\nReply summary: ${input.lastReplySummary}`,
      },
    ];
    const result = await this.chat(prompt, 120);
    const text = result.content.trim().slice(0, 240);
    await this.logAi({
      orgId: input.orgId,
      ticketId: input.ticketId,
      action: 'WHATSAPP_UPDATE',
      input,
      output: { text },
      model: this.model,
    });
    await this.audit.log({
      orgId: input.orgId,
      entityType: 'AI',
      entityId: input.ticketId ?? 'whatsapp-update',
      action: 'WHATSAPP_UPDATE',
      summary: 'AI WhatsApp update drafted',
    });
    return { text };
  }

  async detectCustomerSentiment(input: { orgId: string; ticketId?: string; emailBodyText?: string; subject?: string }) {
    const prompt = [
      {
        role: 'system' as const,
        content:
          'Detect customer sentiment: one of CALM, NEUTRAL, FRUSTRATED, ANGRY, URGENT. Return urgencyScore 0-1 and detectedSignals keywords.',
      },
      {
        role: 'user' as const,
        content: `Subject: ${input.subject ?? ''}\nBody:\n${input.emailBodyText ?? ''}`,
      },
    ];
    const result = await this.chat(prompt, 120);
    const text = result.content.toUpperCase();
    const sentiment: Sentiment =
      text.includes('URGENT') || text.includes('CRITICAL')
        ? Sentiment.URGENT
        : text.includes('ANGRY')
          ? Sentiment.ANGRY
          : text.includes('FRUSTRATED')
            ? Sentiment.FRUSTRATED
            : text.includes('CALM')
              ? Sentiment.CALM
              : Sentiment.NEUTRAL;
    const output = { sentiment, urgencyScore: sentiment === Sentiment.URGENT ? 0.95 : 0.4, detectedSignals: [sentiment] };
    await this.logAi({
      orgId: input.orgId,
      ticketId: input.ticketId,
      action: 'SENTIMENT',
      input,
      output,
      model: this.model,
    });
    await this.audit.log({
      orgId: input.orgId,
      entityType: 'AI',
      entityId: input.ticketId ?? 'sentiment',
      action: 'SENTIMENT',
      summary: `Sentiment detected: ${output.sentiment}`,
    });
    return output;
  }

  async generateClosureSummary(input: {
    orgId: string;
    ticket: Ticket;
    timelineMessages: { direction: string; bodyText?: string | null }[];
  }) {
    const prompt = [
      {
        role: 'system' as const,
        content:
          'Summarize this ticket with two views: internal support summary and customer-facing summary. Provide actionsTaken and recommendations bullets.',
      },
      {
        role: 'user' as const,
        content: `Ticket: ${input.ticket.subject}\nStatus: ${input.ticket.status}\nMessages:\n${input.timelineMessages
          .map((m) => `${m.direction}: ${m.bodyText ?? ''}`)
          .join('\n')}`,
      },
    ];
    const maxTokens = Number(this.config.get<string>('AI_MAX_TOKENS_SUMMARY') ?? '600');
    const result = await this.chat(prompt, maxTokens);
    const text = result.content ?? '';
    const output = {
      internalSummary: text,
      customerSummary: text,
      actionsTaken: ['Investigated issue', 'Responded to customer'],
      recommendations: ['Monitor for recurrence'],
    };
    await this.logAi({
      orgId: input.orgId,
      ticketId: input.ticket.id,
      action: 'CLOSURE_SUMMARY',
      input,
      output,
      model: this.model,
    });
    await this.audit.log({
      orgId: input.orgId,
      entityType: 'AI',
      entityId: input.ticket.id,
      action: 'CLOSURE_SUMMARY',
      summary: 'Closure summary generated',
    });
    return output;
  }
}
