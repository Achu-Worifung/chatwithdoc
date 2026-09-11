'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import type { PDFPageProxy } from 'pdfjs-dist';
import type { HighlightRect } from '@chatwithdoc/shared-types';
import { useApiClient } from '@/lib/use-api-client';

// react-pdf needs pdfjs-dist's worker as a separate script; bundling it via
// `new URL(..., import.meta.url)` (Next.js's documented pattern for this)
// keeps the viewer self-contained — no CDN dependency at render time.
pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

const VIEWER_WIDTH = 720;

interface OverlayRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface DocumentViewerProps {
  documentId: string;
  documentFilename: string;
  pageNumber: number;
  /** PDF-only, best-effort — null just means "open at the page, no highlight". */
  highlightRects: HighlightRect[] | null;
  onClose: () => void;
}

/**
 * Opens a document's PDF at a specific page, with an optional highlight
 * overlay for the exact passage a citation points to. `highlightRects` are
 * PDF user-space rects (see packages/shared-types/chat.ts); converted to
 * on-screen pixels via the loaded page's own viewport so this tracks
 * whatever scale/rotation the page actually renders at.
 */
export function DocumentViewer({ documentId, documentFilename, pageNumber, highlightRects, onClose }: DocumentViewerProps) {
  const api = useApiClient();
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scale, setScale] = useState<number | null>(null);
  const pageRef = useRef<PDFPageProxy | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFileUrl(null);
    setError(null);
    api
      .get<{ url: string }>(`/documents/${documentId}/view-url`)
      .then((res) => {
        if (!cancelled) setFileUrl(res.url);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [api, documentId]);

  const handlePageLoadSuccess = useCallback((page: PDFPageProxy) => {
    pageRef.current = page;
    setScale(VIEWER_WIDTH / page.getViewport({ scale: 1 }).width);
  }, []);

  const overlayRects: OverlayRect[] = [];
  if (pageRef.current && scale != null) {
    const viewport = pageRef.current.getViewport({ scale });
    for (const r of highlightRects ?? []) {
      const [x1, y1] = viewport.convertToViewportPoint(r.x, r.y) as [number, number];
      const [x2, y2] = viewport.convertToViewportPoint(r.x + r.width, r.y + r.height) as [number, number];
      overlayRects.push({
        left: Math.min(x1, x2),
        top: Math.min(y1, y2),
        width: Math.abs(x2 - x1),
        height: Math.abs(y2 - y1),
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col border border-rule bg-paper-raised"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-rule px-5 py-3">
          <p className="truncate font-chrome text-sm font-medium text-ink">
            {documentFilename}
            <span className="tnum text-rubric">&ensp;p. {pageNumber}</span>
          </p>
          <button
            onClick={onClose}
            className="font-chrome text-xs uppercase tracking-label text-ink-faint transition-colors hover:text-ink"
          >
            Close
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {error && <p className="font-reading text-[0.9375rem] text-rubric">Couldn&rsquo;t load this document: {error}</p>}
          {!error && !fileUrl && (
            <p className="font-reading text-[0.9375rem] italic text-ink-faint">Loading…</p>
          )}
          {fileUrl && (
            <div className="relative mx-auto" style={{ width: VIEWER_WIDTH }}>
              <Document
                file={fileUrl}
                loading={<p className="font-reading text-[0.9375rem] italic text-ink-faint">Loading…</p>}
                error={<p className="font-reading text-[0.9375rem] text-rubric">Couldn&rsquo;t render this document.</p>}
              >
                <Page
                  pageNumber={pageNumber}
                  width={VIEWER_WIDTH}
                  onLoadSuccess={handlePageLoadSuccess}
                  renderAnnotationLayer={false}
                  renderTextLayer={false}
                />
              </Document>
              {overlayRects.map((r, i) => (
                <div
                  key={i}
                  className="pointer-events-none absolute bg-rubric-wash outline outline-1 outline-offset-1 outline-rubric/60"
                  style={{ left: r.left, top: r.top, width: r.width, height: r.height }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
