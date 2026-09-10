import type { Job } from 'bullmq';
import { prisma } from '@chatwithdoc/db';
import { getBlobClient } from '../blob-client';
import { env } from '../env';
import { extractText } from '../ingestion/extract-text';
import { chunkDocument } from '../ingestion/chunk-text';
import { embedChunks } from '../ingestion/embed-chunks';
import { persistChunks, type ChunkToPersist } from '../ingestion/persist-chunks';
import { summarizeDocument } from '../ingestion/summarize-document';
import { computeHighlightRects, type HighlightRect } from '../ingestion/highlight-rects';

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
    // the whole document (pageNumber stays null). chunkDocument splits on
    // section headings and prefixes each chunk with its heading.
    const chunkOptions = { chunkSize: env.CHUNK_SIZE, chunkOverlap: env.CHUNK_OVERLAP };
    const chunkTexts: Array<{ text: string; pageNumber: number | null; highlightRects: HighlightRect[] | null }> = [];
    if (extracted.pages) {
      extracted.pages.forEach((pageText, pageIndex) => {
        const pageItems = extracted.pageItems?.[pageIndex];
        for (const chunk of chunkDocument(pageText, chunkOptions)) {
          chunkTexts.push({
            text: chunk.text,
            pageNumber: pageIndex + 1,
            // Best-effort — a vision-captioned page (no text layer) or any
            // match failure just means no highlight for this chunk, never
            // an ingestion failure.
            highlightRects: computeHighlightRects(chunk.body, pageItems),
          });
        }
      });
    } else {
      for (const chunk of chunkDocument(extracted.fullText, chunkOptions)) {
        chunkTexts.push({ text: chunk.text, pageNumber: null, highlightRects: null });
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
      highlightRects: chunk.highlightRects,
      embedding: embeddings[index]!,
    }));
    await persistChunks(document.id, document.userId, rows);

    // Document-level orientation for the chat prompt (see chat.service.ts).
    // Best-effort — summarizeDocument swallows its own errors.
    const metadata = await summarizeDocument(extracted.fullText);

    await prisma.document.update({
      where: { id: documentId },
      data: {
        status: 'ready',
        pageCount: extracted.pages?.length ?? null,
        errorMessage: null,
      },
    });
    // Raw UPDATE for the metadata columns (doc_title/summary/keywords) so this
    // keeps working against a not-yet-regenerated Prisma client.
    await prisma.$executeRaw`
      UPDATE documents
      SET doc_title = ${metadata.docTitle},
          summary = ${metadata.summary},
          keywords = ${metadata.keywords}::text[]
      WHERE id = ${documentId}
    `;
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
