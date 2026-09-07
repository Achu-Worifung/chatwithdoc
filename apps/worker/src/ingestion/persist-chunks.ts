import { randomUUID } from 'node:crypto';
import { prisma } from '@chatwithdoc/db';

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

function approximateTokenCount(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * document_chunks.embedding is an Unsupported("vector(1536)") Prisma field —
 * invisible to the normal client API, so writes go through raw SQL. The
 * whole document's chunk set is inserted in one transaction so a mid-batch
 * failure never leaves partial rows.
 */
export async function persistChunks(chunks: ChunkToPersist[]): Promise<void> {
  await prisma.$transaction(
    chunks.map((chunk) => {
      const id = randomUUID();
      const embeddingLiteral = toVectorLiteral(chunk.embedding);
      const tokenCount = approximateTokenCount(chunk.content);
      return prisma.$executeRaw`
        INSERT INTO document_chunks
          (id, document_id, user_id, chunk_index, content, page_number, embedding, token_count, created_at)
        VALUES
          (${id}, ${chunk.documentId}, ${chunk.userId}, ${chunk.chunkIndex}, ${chunk.content},
           ${chunk.pageNumber}, ${embeddingLiteral}::vector, ${tokenCount}, now())
      `;
    }),
  );
}
