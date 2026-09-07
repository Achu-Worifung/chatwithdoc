function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const env = {
  // The worker process itself must always start and stay listening on the
  // queue, even with no third-party credentials configured yet — only an
  // individual job that needs one of the optional vars below should fail
  // (caught in the processor, written to Document.errorMessage), not the
  // whole process. See document-ingestion.processor.ts.
  REDIS_URL: required('REDIS_URL'),
  DATABASE_URL: required('DATABASE_URL'),

  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  AZURE_STORAGE_CONNECTION_STRING: process.env.AZURE_STORAGE_CONNECTION_STRING,
  AZURE_STORAGE_CONTAINER: process.env.AZURE_STORAGE_CONTAINER,

  // How many ingestion jobs this worker process runs at once. embed-chunks.ts
  // already batches up to 100 chunks per OpenAI call, so the real fan-out
  // constraint is concurrent *documents*, not chunks — 5 is a starting
  // point (see load-test-ingestion.ts), not a tier-tuned value.
  WORKER_CONCURRENCY: Number(process.env.WORKER_CONCURRENCY ?? 5),
};
