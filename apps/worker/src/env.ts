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
  S3_ENDPOINT: process.env.S3_ENDPOINT,
  S3_REGION: process.env.S3_REGION,
  S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
  S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
  S3_BUCKET: process.env.S3_BUCKET,
  S3_FORCE_PATH_STYLE: process.env.S3_FORCE_PATH_STYLE === '1',

  // How many ingestion jobs this worker process runs at once. embed-chunks.ts
  // already batches up to 100 chunks per OpenAI call, so the real fan-out
  // constraint is concurrent *documents*, not chunks — 5 is a starting
  // point (see load-test-ingestion.ts), not a tier-tuned value.
  WORKER_CONCURRENCY: Number(process.env.WORKER_CONCURRENCY ?? 5),

  // Chunking knobs (tokens). Unset => chunk-text.ts defaults (700 / 105). Kept
  // configurable so retrieval-eval.ts can sweep sizes without a code change —
  // see apps/worker/scripts/retrieval-eval.results.md for the comparison.
  CHUNK_SIZE: process.env.CHUNK_SIZE ? Number(process.env.CHUNK_SIZE) : undefined,
  CHUNK_OVERLAP: process.env.CHUNK_OVERLAP ? Number(process.env.CHUNK_OVERLAP) : undefined,

  // Forces PDF vision captioning on every page regardless of extractors/
  // pdf.ts's text-layer token-count heuristic. Off by default since it
  // multiplies OpenAI cost/latency by roughly one extra vision call per
  // page for every PDF ingested, even ones that already have a good text
  // layer. Turn on only if you also want charts/diagrams described on
  // text-heavy PDFs, at that extra cost.
  PDF_CAPTION_ALL_PAGES: process.env.PDF_CAPTION_ALL_PAGES === '1',
};
