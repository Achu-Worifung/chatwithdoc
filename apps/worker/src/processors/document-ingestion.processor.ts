import type { Job } from 'bullmq';
import { prisma } from '@chatwithdoc/db';
import { getBlobClient } from '../blob-client';
import { extractText } from '../ingestion/extract-text';
import { chunkText } from '../ingestion/chunk-text';
import { embedChunks } from '../ingestion/embed-chunks';
import { persistChunks, type ChunkToPersist } from '../ingestion/persist-chunks';

interface IngestionJobData {
  documentId: string;
}

export async function processDocumentIngestion(job: Job<IngestionJobData>): Promise<void> {
  const { documentId } = job.data;
  const document = await prisma.document.findUnique({ where: { id: documentId } });
  if (!document) {
    console.warn(`[worker] document ${documentId} not found, skipping job ${job.id}`);
    return;
  }

  await prisma.document.update({ where: { id: documentId }, data: { status: 'processing' } });

  try {
    const buffer = await getBlobClient().downloadToBuffer(document.blobKey);
    const extracted = await extractText(buffer, document.mimeType);

    // PDFs chunk per-page (exact pageNumber per chunk); other formats chunk
    // the whole document (pageNumber stays null).
    const chunkTexts: Array<{ text: string; pageNumber: number | null }> = [];
    if (extracted.pages) {
      extracted.pages.forEach((pageText, pageIndex) => {
        for (const chunk of chunkText(pageText)) {
          chunkTexts.push({ text: chunk, pageNumber: pageIndex + 1 });
        }
      });
    } else {
      for (const chunk of chunkText(extracted.fullText)) {
        chunkTexts.push({ text: chunk, pageNumber: null });
      }
    }

    if (chunkTexts.length === 0) {
      throw new Error('No extractable text found in document');
    }

    const embeddings = await embedChunks(chunkTexts.map((c) => c.text));

    const rows: ChunkToPersist[] = chunkTexts.map((chunk, index) => ({
      documentId: document.id,
      userId: document.userId,
      chunkIndex: index,
      content: chunk.text,
      pageNumber: chunk.pageNumber,
      embedding: embeddings[index]!,
    }));
    await persistChunks(document.id, document.userId, rows);

    await prisma.document.update({
      where: { id: documentId },
      data: {
        status: 'ready',
        pageCount: extracted.pages?.length ?? null,
        errorMessage: null,
      },
    });
    console.log(`[worker] document ${documentId} ready (${rows.length} chunks)`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Only surface `failed` (which enables the UI's manual Retry button)
    // once BullMQ has exhausted its own automatic retries. Flipping to
    // `failed` on every attempt let a manual retry get enqueued while a
    // BullMQ-scheduled retry was still pending in its backoff window,
    // racing two concurrent ingestions of the same document.
    const maxAttempts = job.opts.attempts ?? 1;
    const isFinalAttempt = job.attemptsMade + 1 >= maxAttempts;
    await prisma.document.update({
      where: { id: documentId },
      data: isFinalAttempt
        ? { status: 'failed', errorMessage: message }
        : { errorMessage: message },
    });
    throw err; // rethrow so BullMQ retries per the job's attempts/backoff config
  }
}
