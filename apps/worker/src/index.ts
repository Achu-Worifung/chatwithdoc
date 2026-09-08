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

worker.on('error', (err) => {
  console.error('[worker] error:', err);
});

worker.on('failed', (job, err) => {
  console.error(`[worker] job ${job?.id} failed:`, err.message);
});

async function shutdown(): Promise<void> {
  await worker.close();
  await connection.quit();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
