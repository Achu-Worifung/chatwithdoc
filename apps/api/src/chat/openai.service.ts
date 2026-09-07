import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type { Env } from '../config/env.validation';

@Injectable()
export class OpenaiService {
  private client: OpenAI | null = null;

  constructor(private readonly config: ConfigService<Env, true>) {}

  /** Constructed lazily so the app still boots with no OPENAI_API_KEY configured. */
  getClient(): OpenAI {
    if (this.client) {
      return this.client;
    }
    const apiKey = this.config.get('OPENAI_API_KEY', { infer: true });
    if (!apiKey) {
      throw new InternalServerErrorException('OpenAI is not configured (missing OPENAI_API_KEY)');
    }
    this.client = new OpenAI({ apiKey });
    return this.client;
  }
}
