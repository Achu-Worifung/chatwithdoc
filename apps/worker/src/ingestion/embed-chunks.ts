import { getOpenAiClient } from '../openai-client';

const EMBEDDING_MODEL = 'text-embedding-3-small';
const BATCH_SIZE = 100;

/** Batches chunk texts into OpenAI embeddings calls, returning one vector per input text, in order. */
export async function embedChunks(texts: string[]): Promise<number[][]> {
  const client = getOpenAiClient();
  const embeddings: number[][] = [];

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const response = await client.embeddings.create({ model: EMBEDDING_MODEL, input: batch });
    for (const item of response.data) {
      embeddings.push(item.embedding);
    }
  }

  return embeddings;
}
