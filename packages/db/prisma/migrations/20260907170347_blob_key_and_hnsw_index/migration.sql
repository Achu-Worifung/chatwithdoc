-- Rename (not drop+add) to preserve any existing data.
ALTER TABLE "documents" RENAME COLUMN "s3_key" TO "blob_key";

-- Cosine-distance HNSW index for pgvector similarity search (PLAN.md §4).
CREATE INDEX "document_chunks_embedding_hnsw_idx" ON "document_chunks" USING hnsw ("embedding" vector_cosine_ops);
