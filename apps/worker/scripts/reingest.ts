/**
 * Re-enqueue ingestion for existing documents so they pick up the current
 * chunking / heading / doc-metadata pipeline. The processor's persistChunks
 * already DELETEs prior chunks for the document and summarizeDocument fills
 * doc_title/summary/keywords, so re-running on a `ready` doc is idempotent.
 *
 *   pnpm --filter @chatwithdoc/worker reingest              # all non-failed docs
 *   pnpm --filter @chatwithdoc/worker reingest -- <id> <id> # specific docs
 *
 * The running worker process consumes the jobs. Nothing here does the work.
 */
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { DOCUMENT_INGESTION_QUEUE } from '@chatwithdoc/shared-types';
import { prisma } from '@chatwithdoc/db';
import { env } from '../src/env';

async function main(): Promise<void> {
  const ids = process.argv.slice(2);
  const docs = await prisma.document.findMany({
    where: ids.length > 0 ? { id: { in: ids } } : { status: { not: 'failed' } },
    select: { id: true, filename: true, status: true },
  });
  if (docs.length === 0) {
    console.log('no matching documents');
    return;
  }

  const connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
  const queue = new Queue(DOCUMENT_INGESTION_QUEUE, { connection });

  for (const doc of docs) {
    // Deterministic jobId means a lingering completed/failed job would swallow
    // a plain re-add — drop it first (mirrors DocumentsService.retry).
    await queue.remove(doc.id).catch(() => {});
    await queue.add(
      'ingest',
      { documentId: doc.id },
      { jobId: doc.id, attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
    );
    console.log(`enqueued ${doc.id}  ${doc.filename} (was ${doc.status})`);
  }

  await queue.close();
  await connection.quit();
  await prisma.$disconnect();
  console.log(`\n${docs.length} document(s) queued — watch the worker log for "ready".`);
}

void main();
