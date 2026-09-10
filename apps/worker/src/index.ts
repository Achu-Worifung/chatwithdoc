// Must run before any other import — see instrument.ts.
import './instrument';

import * as Sentry from '@sentry/node';
import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { DOCUMENT_INGESTION_QUEUE } from '@chatwithdoc/shared-types';
import { env } from './env';
import { processDocumentIngestion } from './processors/document-ingestion.processor';

const connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });

const worker = new Worker(DOCUMENT_INGESTION_QUEUE, processDocumentIngestion, {
  connection,
  concurrency: env.WORKER_CONCURRENCY,
});

worker.on('ready', () => {
  console.log(`[worker] connected to redis, waiting for jobs on "${DOCUMENT_INGESTION_QUEUE}"`);
});

// Worker-level failures (lost Redis connection, and so on) rather than a
// single job's — a worker that can't reach Redis stops ingesting everything,
// so it should page someone rather than only reach stdout.
worker.on('error', (err) => {
  console.error('[worker] error:', err);
  Sentry.captureException(err, { tags: { scope: 'worker' } });
});

worker.on('failed', (job, err) => {
  const attemptsMade = job?.attemptsMade ?? 0;
  const maxAttempts = job?.opts.attempts ?? 1;
  console.error(
    `[worker] job ${job?.id} failed (attempt ${attemptsMade}/${maxAttempts}):`,
    err.message,
  );

  // `failed` fires once per attempt, so reporting every one would file three
  // Sentry events for a single bad document. Wait until BullMQ has exhausted
  // its retries — the same point at which the processor marks the document
  // `failed` in the database.
  if (attemptsMade < maxAttempts) {
    return;
  }
  Sentry.captureException(err, {
    tags: { scope: 'job', queue: DOCUMENT_INGESTION_QUEUE },
    extra: { jobId: job?.id, documentId: job?.data.documentId, attemptsMade },
  });
});

async function shutdown(): Promise<void> {
  await worker.close();
  await connection.quit();
  // Sentry buffers events; without this, anything captured in the seconds
  // before a deploy or restart is lost when the process exits.
  await Sentry.flush(2000);
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
