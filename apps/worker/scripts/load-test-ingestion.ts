/**
 * Load-tests the document ingestion pipeline end-to-end: seeds a fixture
 * blob into a natively-run Azurite instance (same "native instead of
 * Docker" pattern as this repo's local Postgres/Redis), inserts N real
 * Document rows, enqueues N real BullMQ jobs against local Redis, and runs
 * an in-process BullMQ Worker (using the exact same processDocumentIngestion
 * function the real worker runs) at a configurable concurrency to process
 * them — then reports wall-clock, p50/p95 latency, throughput, and failures.
 *
 * Usage:
 *   pnpm load-test -- --count 20 --concurrency 5          # real OpenAI key
 *   pnpm load-test -- --count 20 --concurrency 5 --mock   # no key needed
 */
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Worker, Queue } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '@chatwithdoc/db';
import { BlobStorageClient, buildDocumentBlobKey } from '@chatwithdoc/storage';
import { DOCUMENT_INGESTION_QUEUE } from '@chatwithdoc/shared-types';
// Deliberately NOT a static top-level import: apps/worker/src/env.ts reads
// process.env.AZURE_STORAGE_* once at module-load time, so
// processDocumentIngestion must only be imported (dynamically, below) after
// this script has pointed those vars at Azurite — a static import here
// would be hoisted above that assignment and capture undefined.
type ProcessorModule = typeof import('../src/processors/document-ingestion.processor');

const AZURITE_BLOB_PORT = 10000;
const AZURITE_CONNECTION_STRING =
  'DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;' +
  'AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;' +
  `BlobEndpoint=http://127.0.0.1:${AZURITE_BLOB_PORT}/devstoreaccount1;`;
const CONTAINER_NAME = 'load-test-documents';
const LOAD_TEST_USER_ID = 'load-test-user';

interface Args {
  count: number;
  concurrency: number;
  mock: boolean;
}

function parseArgs(): Args {
  const argv = process.argv.slice(2);
  const get = (flag: string, fallback: number): number => {
    const i = argv.indexOf(flag);
    return i === -1 ? fallback : Number(argv[i + 1]);
  };
  return {
    count: get('--count', 20),
    concurrency: get('--concurrency', 5),
    mock: argv.includes('--mock'),
  };
}

function buildFixtureText(): string {
  // Real (if generic) English sentences, repeated across enough paragraphs
  // to produce several ~500-token chunks per document — a single sentence
  // or an empty/degenerate document wouldn't exercise chunk-text.ts's
  // overlap logic meaningfully.
  const paragraph =
    'The quick brown fox jumps over the lazy dog near the riverbank every morning before sunrise. ' +
    'Documentation systems that let users converse directly with their files reduce the time spent ' +
    'searching through long reports for a single relevant fact. Retrieval-augmented generation combines ' +
    'a vector similarity search over document chunks with a language model that grounds its answer in ' +
    'the retrieved text, citing the specific passage each claim came from. This pattern scales well when ' +
    'ingestion, chunking, embedding, and storage are each isolated, retryable steps rather than one long ' +
    'unrecoverable pipeline.';
  return Array.from({ length: 12 }, () => paragraph).join('\n\n');
}

async function startAzurite(): Promise<{ process: ChildProcess | null; location: string }> {
  const location = mkdtempSync(path.join(tmpdir(), 'chatwithdoc-load-test-azurite-'));
  const bin = path.resolve(__dirname, '../node_modules/.bin/azurite-blob');

  return new Promise((resolve, reject) => {
    const child = spawn(
      bin,
      [
        '--silent',
        '--location',
        location,
        '--blobHost',
        '127.0.0.1',
        '--blobPort',
        String(AZURITE_BLOB_PORT),
        '--disableTelemetry',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );

    const timeout = setTimeout(() => {
      cleanup();
      resolve({ process: child, location }); // assume ready even without explicit log match
    }, 5000);

    function cleanup(): void {
      clearTimeout(timeout);
      child.stdout?.removeAllListeners('data');
      child.stderr?.removeAllListeners('data');
    }

    child.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('successfully listening')) {
        cleanup();
        resolve({ process: child, location });
      }
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      if (text.includes('EADDRINUSE')) {
        // A matching Azurite instance is already running (e.g. from a
        // previous run that didn't clean up) — reuse it, don't own it.
        cleanup();
        resolve({ process: null, location });
      }
    });
    child.on('error', (err) => {
      cleanup();
      reject(err);
    });
  });
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx]!;
}

async function main(): Promise<void> {
  const { count, concurrency, mock } = parseArgs();
  if (mock) {
    process.env.LOAD_TEST_MOCK_EMBEDDINGS = '1';
  } else if (!process.env.OPENAI_API_KEY) {
    console.error('No OPENAI_API_KEY set and --mock not passed. Pass --mock to run without a real key.');
    process.exit(1);
  }

  console.log(`[load-test] starting Azurite on :${AZURITE_BLOB_PORT}...`);
  const azurite = await startAzurite();

  console.log(`[load-test] seeding fixture blob + ${count} document rows (mock embeddings: ${mock})...`);
  const blobClient = new BlobStorageClient(AZURITE_CONNECTION_STRING, CONTAINER_NAME);
  await blobClient.createContainerIfNotExists();

  await prisma.user.upsert({
    where: { id: LOAD_TEST_USER_ID },
    create: { id: LOAD_TEST_USER_ID, clerkUserId: `clerk-${LOAD_TEST_USER_ID}`, email: 'load-test@example.com' },
    update: {},
  });

  const fixtureText = buildFixtureText();
  const fixtureBuffer = Buffer.from(fixtureText, 'utf-8');
  const documentIds: string[] = [];

  for (let i = 0; i < count; i++) {
    const documentId = randomUUID();
    const blobKey = buildDocumentBlobKey(LOAD_TEST_USER_ID, documentId, 'txt');
    await blobClient.uploadBuffer(blobKey, fixtureBuffer, 'text/plain');
    await prisma.document.create({
      data: {
        id: documentId,
        userId: LOAD_TEST_USER_ID,
        filename: `load-test-${i}.txt`,
        mimeType: 'text/plain',
        sizeBytes: fixtureBuffer.length,
        blobKey,
        status: 'uploaded',
      },
    });
    documentIds.push(documentId);
  }

  // The real worker downloads via AZURE_STORAGE_CONNECTION_STRING /
  // AZURE_STORAGE_CONTAINER read from env — point those at Azurite so
  // processDocumentIngestion (imported dynamically below, unmodified)
  // resolves blobs from the fixture container we just seeded. Must happen
  // before that import — see the type-only import comment above.
  process.env.AZURE_STORAGE_CONNECTION_STRING = AZURITE_CONNECTION_STRING;
  process.env.AZURE_STORAGE_CONTAINER = CONTAINER_NAME;
  const { processDocumentIngestion }: ProcessorModule = await import(
    '../src/processors/document-ingestion.processor'
  );

  const connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
  });
  const queue = new Queue(DOCUMENT_INGESTION_QUEUE, { connection });

  console.log(`[load-test] enqueuing ${count} jobs...`);
  const enqueueStart = Date.now();
  await Promise.all(
    documentIds.map((documentId) =>
      queue.add('ingest', { documentId }, { attempts: 3, backoff: { type: 'exponential', delay: 5000 } }),
    ),
  );

  const jobStartedAt = new Map<string, number>();
  const latenciesMs: number[] = [];
  let succeeded = 0;
  let failed = 0;

  await new Promise<void>((resolve) => {
    const worker = new Worker(DOCUMENT_INGESTION_QUEUE, processDocumentIngestion, {
      connection,
      concurrency,
    });

    worker.on('active', (job) => {
      jobStartedAt.set(job.id!, Date.now());
    });
    worker.on('completed', (job) => {
      const start = jobStartedAt.get(job.id!) ?? Date.now();
      latenciesMs.push(Date.now() - start);
      succeeded++;
      if (succeeded + failed === count) {
        void worker.close().then(resolve);
      }
    });
    worker.on('failed', (job, err) => {
      // attempts:3 means BullMQ retries — this fires once per attempt, not
      // just on final failure. Only count/settle once retries are exhausted.
      const attemptsMade = job?.attemptsMade ?? 0;
      const maxAttempts = job?.opts.attempts ?? 1;
      console.error(`[load-test] job ${job?.id} attempt ${attemptsMade}/${maxAttempts} failed: ${err.message}`);
      if (attemptsMade < maxAttempts) {
        return;
      }
      const start = job ? (jobStartedAt.get(job.id!) ?? Date.now()) : Date.now();
      latenciesMs.push(Date.now() - start);
      failed++;
      if (succeeded + failed === count) {
        void worker.close().then(resolve);
      }
    });
  });

  const totalMs = Date.now() - enqueueStart;
  const sorted = [...latenciesMs].sort((a, b) => a - b);

  console.log('\n[load-test] results');
  console.log(`  documents:     ${count}`);
  console.log(`  concurrency:   ${concurrency}`);
  console.log(`  succeeded:     ${succeeded}`);
  console.log(`  failed:        ${failed}`);
  console.log(`  wall clock:    ${(totalMs / 1000).toFixed(1)}s`);
  console.log(`  throughput:    ${(count / (totalMs / 1000)).toFixed(2)} docs/sec`);
  console.log(`  p50 latency:   ${(percentile(sorted, 50) / 1000).toFixed(1)}s`);
  console.log(`  p95 latency:   ${(percentile(sorted, 95) / 1000).toFixed(1)}s`);

  console.log('\n[load-test] cleaning up...');
  await queue.close();
  await connection.quit();
  await prisma.document.deleteMany({ where: { userId: LOAD_TEST_USER_ID } });
  await prisma.user.delete({ where: { id: LOAD_TEST_USER_ID } });
  await prisma.$disconnect();
  if (azurite.process) {
    azurite.process.kill();
  }
  rmSync(azurite.location, { recursive: true, force: true });

  process.exit(failed > 0 ? 1 : 0);
}

void main();
