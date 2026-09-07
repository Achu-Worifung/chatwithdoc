import { randomUUID } from 'node:crypto';
import { prisma } from '@chatwithdoc/db';
import { countTokens } from './chunk-text';

export interface ChunkToPersist {
  documentId: string;
  userId: string;
  chunkIndex: number;
  content: string;
  pageNumber: number | null;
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
 */
export async function persistChunks(documentId: string, chunks: ChunkToPersist[]): Promise<void> {
  await prisma.$transaction([
    prisma.$executeRaw`DELETE FROM document_chunks WHERE document_id = ${documentId}`,
    ...chunks.map((chunk) => {
      const id = randomUUID();
      const embeddingLiteral = toVectorLiteral(chunk.embedding);
      const tokenCount = countTokens(chunk.content);
      return prisma.$executeRaw`
        INSERT INTO document_chunks
          (id, document_id, user_id, chunk_index, content, page_number, embedding, token_count, created_at)
        VALUES
          (${id}, ${chunk.documentId}, ${chunk.userId}, ${chunk.chunkIndex}, ${chunk.content},
           ${chunk.pageNumber}, ${embeddingLiteral}::vector, ${tokenCount}, now())
      `;
    }),
  ]);
}
