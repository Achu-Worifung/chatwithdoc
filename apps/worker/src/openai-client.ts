import OpenAI from 'openai';
import { env } from './env';

let client: OpenAI | null = null;

/** Constructed lazily so the worker process can still boot with no OPENAI_API_KEY set. */
export function getOpenAiClient(): OpenAI {
  if (client) {
    return client;
  }
  if (!env.OPENAI_API_KEY) {
    throw new Error('OpenAI is not configured (missing OPENAI_API_KEY)');
  }
  client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  return client;
}
