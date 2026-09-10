import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { DOCUMENT_INGESTION_QUEUE } from '@chatwithdoc/shared-types';
import type { Env } from '../config/env.validation';

@Injectable()
export class IngestionQueueService implements OnModuleDestroy {
  private readonly connection: IORedis;
  private readonly queue: Queue;

  constructor(config: ConfigService<Env, true>) {
    this.connection = new IORedis(config.get('REDIS_URL', { infer: true }), {
      maxRetriesPerRequest: null,
    });
    this.queue = new Queue(DOCUMENT_INGESTION_QUEUE, { connection: this.connection });
  }

  /**
   * A `failed` (or `completed`) job keeps its hash under the deterministic
   * jobId, so a plain re-`add` for the same document is a silent no-op.
   * Retry-after-failure must drop the old job first. Safe on the retry
   * path specifically: the processor only writes `failed` on the final
   * attempt, so by the time this runs BullMQ's retries are spent and
   * there's no backoff-pending job to race.
   */
  async removeIngestionJob(documentId: string): Promise<void> {
    await this.queue.remove(documentId).catch(() => {});
  }

  async enqueueIngestion(documentId: string): Promise<void> {
    await this.queue.add(
      'ingest',
      { documentId },
      {
        // A deterministic jobId (rather than an auto-generated one) makes a
        // re-enqueue for a document that already has a waiting/active job a
        // no-op instead of a duplicate — closes the race where BullMQ's own
        // automatic retry (still pending in its backoff window) and a
        // manual Retry click from the UI would otherwise both process the
        // same document concurrently.
        jobId: documentId,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      },
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
    await this.connection.quit();
  }
}
