import { randomUUID } from 'node:crypto';
import { prisma } from '@chatwithdoc/db';
import { countTokens } from './chunk-text';
import type { HighlightRect } from './highlight-rects';

export interface ChunkToPersist {
  documentId: string;
  userId: string;
  chunkIndex: number;
  content: string;
  pageNumber: number | null;
  highlightRects: HighlightRect[] | null;
  embedding: number[];
}

function toVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(',')}]`;
}

/**
 * document_chunks.embedding is an Unsupported("vector(1536)") Prisma field —
 * invisible to the normal client API, so writes go through raw SQL. Deletes
 * any chunks from a previous attempt first (a retried document would
 * otherwise accumulate duplicate/stale rows across attempts), then inserts
 * the whole new chunk set — all in one transaction, so a mid-batch failure
 * never leaves the document with partial or missing chunks.
 *
 * document_chunks has row-level security FORCEd on for every role, so the
 * transaction must set the app.user_id session variable (via set_config's
 * transaction-local `true` flag) before the DELETE/INSERTs, or RLS's
 * default-deny means they'd silently touch zero rows.
 */
export async function persistChunks(
  documentId: string,
  userId: string,
  chunks: ChunkToPersist[],
): Promise<void> {
  await prisma.$transaction([
    prisma.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`,
    prisma.$executeRaw`DELETE FROM document_chunks WHERE document_id = ${documentId}`,
    ...chunks.map((chunk) => {
      const id = randomUUID();
      const embeddingLiteral = toVectorLiteral(chunk.embedding);
      const tokenCount = countTokens(chunk.content);
      const highlightRectsLiteral = chunk.highlightRects ? JSON.stringify(chunk.highlightRects) : null;
      return prisma.$executeRaw`
        INSERT INTO document_chunks
          (id, document_id, user_id, chunk_index, content, page_number, highlight_rects, embedding, token_count, created_at)
        VALUES
          (${id}, ${chunk.documentId}, ${chunk.userId}, ${chunk.chunkIndex}, ${chunk.content},
           ${chunk.pageNumber}, ${highlightRectsLiteral}::jsonb, ${embeddingLiteral}::vector, ${tokenCount}, now())
      `;
    }),
  ]);
}
