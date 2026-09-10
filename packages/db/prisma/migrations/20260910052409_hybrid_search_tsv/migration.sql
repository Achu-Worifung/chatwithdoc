-- Lexical half of hybrid retrieval. chat.service.ts#retrieveRelevantChunks
-- runs a vector search AND a full-text search over document_chunks and fuses
-- the two rankings (Reciprocal Rank Fusion), so exact-term questions
-- ("what BLEU score", "InstallSnapshot RPC") land even when the embedding
-- similarity is middling.
--
-- GENERATED ALWAYS ... STORED: Postgres keeps content_tsv in sync with
-- content on every insert/update and backfills existing rows now, so the
-- worker's chunk-insert path (persist-chunks.ts) needs no change.
ALTER TABLE "document_chunks"
  ADD COLUMN "content_tsv" tsvector
  GENERATED ALWAYS AS (to_tsvector('english', "content")) STORED;

CREATE INDEX "document_chunks_content_tsv_idx"
  ON "document_chunks" USING GIN ("content_tsv");

-- NOTE: Prisma's migrate diff wants to DROP "document_chunks_embedding_hnsw_idx"
-- here because that index is hand-created (20260907170347) and invisible to the
-- Prisma schema. It must stay — do not add that DROP.
