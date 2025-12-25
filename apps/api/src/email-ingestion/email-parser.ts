import { simpleParser } from 'mailparser';
import { normalizeSubject } from './subject-normalizer';

export interface ParsedEmail {
  messageId: string | null;
  inReplyTo?: string | null;
  references?: string[];
  subject?: string;
  subjectNormalized?: string;
  fromEmail?: string;
  fromName?: string;
  to?: string;
  cc?: string;
  date?: Date;
  bodyText?: string;
  bodyHtml?: string;
  rawHeaders?: Record<string, unknown>;
  attachments?: Array<{
    filename?: string | null;
    contentType?: string | null;
    size?: number | null;
  }>;
}

export async function parseEmail(raw: Buffer): Promise<ParsedEmail> {
  const parsed = await simpleParser(raw);
  const fromAddress = parsed.from?.value?.[0];
  const refs: string[] = [];
  if (parsed.references) {
    refs.push(...parsed.references);
  } else if (parsed.headerLines) {
    const refHeader = parsed.headerLines.find(
      (h) => h.key.toLowerCase() === 'references',
    );
    if (refHeader?.line) {
      refHeader.line
        .replace(/references:/i, '')
        .split(/[\s,]+/)
        .filter(Boolean)
        .forEach((r) => refs.push(r.trim()));
    }
  }

  return {
    messageId: parsed.messageId ?? null,
    inReplyTo: parsed.inReplyTo ?? null,
    references: refs.length ? refs : undefined,
    subject: parsed.subject ?? undefined,
    subjectNormalized: normalizeSubject(parsed.subject ?? undefined),
    fromEmail: fromAddress?.address,
    fromName: fromAddress?.name,
    to: parsed.to?.text,
    cc: parsed.cc?.text,
    date: parsed.date ?? undefined,
    bodyText: parsed.text ?? undefined,
    bodyHtml: parsed.html as string | undefined,
    rawHeaders: Object.fromEntries(parsed.headers ?? []),
    attachments:
      parsed.attachments?.map((a) => ({
        filename: a.filename,
        contentType: a.contentType,
        size: a.size,
      })) ?? [],
  };
}
