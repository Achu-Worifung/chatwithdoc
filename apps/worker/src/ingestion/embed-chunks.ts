import { getOpenAiClient } from '../openai-client';

const EMBEDDING_MODEL = 'text-embedding-3-small';
const EMBEDDING_DIMENSIONS = 1536;
const BATCH_SIZE = 100;

/** A random unit vector — same shape as a real (normalized) OpenAI embedding, no semantic meaning. */
function randomUnitVector(dimensions: number): number[] {
  const vector = Array.from({ length: dimensions }, () => Math.random() * 2 - 1);
  const magnitude = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0));
  return vector.map((v) => v / magnitude);
}

/** Batches chunk texts into OpenAI embeddings calls, returning one vector per input text, in order. */
export async function embedChunks(texts: string[]): Promise<number[][]> {
  // Narrow, explicitly-labeled escape hatch for load-test-ingestion.ts to
  // exercise BullMQ scheduling/DB throughput without a real OpenAI key —
  // never set outside that script.
  if (process.env.LOAD_TEST_MOCK_EMBEDDINGS === '1') {
    return texts.map(() => randomUnitVector(EMBEDDING_DIMENSIONS));
  }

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
