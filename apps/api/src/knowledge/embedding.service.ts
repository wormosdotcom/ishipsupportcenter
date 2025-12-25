import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OpenAI } from 'openai';

@Injectable()
export class EmbeddingService {
  private client: OpenAI | null;
  private model: string;

  constructor(private readonly config: ConfigService) {
    const apiKey = this.config.get<string>('OPENAI_API_KEY');
    this.client = apiKey ? new OpenAI({ apiKey }) : null;
    this.model = this.config.get<string>('OPENAI_EMBEDDINGS_MODEL') ?? 'text-embedding-3-small';
  }

  async embed(text: string): Promise<number[]> {
    if (!this.client) {
      return new Array(1536).fill(0);
    }
    const cleaned = text.slice(0, 8000);
    const resp = await this.client.embeddings.create({
      model: this.model,
      input: cleaned,
    });
    return resp.data[0]?.embedding ?? [];
  }
}
