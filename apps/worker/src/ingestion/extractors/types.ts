/** One text-layer item's position on a PDF page, in PDF user-space points
 * (bottom-left-anchored, y grows upward — pdfjs's own convention). */
export interface TextItemBox {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExtractedText {
  /** Per-page text (PDF pages, PPTX slides) so chunks can carry an exact page/slide number; null otherwise. */
  pages: string[] | null;
  /**
   * PDF-only: per-page text-layer item boxes, parallel to `pages` (same
   * length/order) — `pages[i]` is exactly `pageItems[i].map(b => b.str).join(' ')`
   * for every page that has a text layer. Used by the ingestion processor to
   * map a chunk's text back to bounding boxes for the citation viewer's
   * highlight overlay (see highlight-rects.ts). Undefined for every other
   * extractor.
   */
  pageItems?: TextItemBox[][];
  fullText: string;
}

/** A pluggable ingestion-format extractor — one file per mime type (or family of mime types) under this directory. */
export interface Extractor {
  mimeTypes: string[];
  extract(buffer: Buffer): Promise<ExtractedText>;
}
