export interface ExtractedText {
  /** Per-page text (PDF pages, PPTX slides) so chunks can carry an exact page/slide number; null otherwise. */
  pages: string[] | null;
  fullText: string;
}

/** A pluggable ingestion-format extractor — one file per mime type (or family of mime types) under this directory. */
export interface Extractor {
  mimeTypes: string[];
  extract(buffer: Buffer): Promise<ExtractedText>;
}
