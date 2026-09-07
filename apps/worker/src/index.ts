import { Worker, type Job } from 'bullmq';
import IORedis from 'ioredis';
import { DOCUMENT_INGESTION_QUEUE } from '@chatwithdoc/shared-types';
import { env } from './env';

/**
 * Phase 0: a no-op processor that just proves the worker can connect to Redis
 * and receive jobs. Phase 1 replaces this body with the real ingestion
 * pipeline (download from S3 -> parse -> chunk -> embed -> upsert), per
 * PLAN.md §3.2 and §8 (apps/api/src/documents/ingestion.processor.ts).
 */
async function processDocumentIngestion(job: Job): Promise<void> {
  console.log(`[worker] received job ${job.id} on ${DOCUMENT_INGESTION_QUEUE}:`, job.data);
}

const connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });

const worker = new Worker(DOCUMENT_INGESTION_QUEUE, processDocumentIngestion, { connection });

worker.on('ready', () => {
  console.log(`[worker] connected to redis, waiting for jobs on "${DOCUMENT_INGESTION_QUEUE}"`);
});

worker.on('error', (err) => {
  console.error('[worker] error:', err);
});

async function shutdown(): Promise<void> {
  await worker.close();
  await connection.quit();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
