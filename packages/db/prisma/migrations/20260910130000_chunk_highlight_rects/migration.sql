-- PDF-only, best-effort bounding boxes for the citation viewer's highlight
-- overlay (document-ingestion.processor.ts / highlight-rects.ts). Nullable:
-- non-PDF docs, vision-captioned pages with no text layer, and chunks
-- ingested before this column existed all just fall back to a page-only
-- jump in the viewer.
ALTER TABLE "document_chunks"
  ADD COLUMN "highlight_rects" JSONB;
