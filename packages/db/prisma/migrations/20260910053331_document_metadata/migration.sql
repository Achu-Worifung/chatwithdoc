-- Document-level metadata generated once at ingestion (summarize-document.ts):
-- a short summary, the document's own title, and keywords. chat.service.ts
-- injects these into every prompt as orientation so a question that retrieves
-- no chunks still gets a high-level answer.
ALTER TABLE "documents"
  ADD COLUMN "doc_title" TEXT,
  ADD COLUMN "summary"   TEXT,
  ADD COLUMN "keywords"  TEXT[] DEFAULT ARRAY[]::TEXT[];

-- NOTE: Prisma's migrate diff also wants to DROP document_chunks_content_tsv_idx
-- and document_chunks_embedding_hnsw_idx and "ALTER COLUMN content_tsv DROP
-- DEFAULT" here — all artefacts of it not modelling the GIN/HNSW indexes or the
-- GENERATED tsvector column. Do not add those statements.
