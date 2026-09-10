// The legacy Node build, not the default browser-oriented one — pdfjs-dist
// itself warns "Please use the `legacy` build in Node.js environments"
// otherwise.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';
import path from 'node:path';
import { getOpenAiClient } from '../../openai-client';
import { countTokens } from '../chunk-text';
import { env } from '../../env';
import type { Extractor, TextItemBox } from './types';

// Without this, rendering falls back to default glyphs for any standard
// (non-embedded) font — degrading caption quality for text pdfjs-dist has
// to render itself. Resolved from the installed package rather than
// hardcoded, so it works the same in dev (tsx) and the compiled dist build.
// A plain filesystem path, not a file:// URL — pdfjs-dist's Node stream
// reader (fs.createReadStream) receives this as a raw string, and a
// file:// URL *string* (as opposed to a URL object) is treated as a
// literal, nonexistent path rather than parsed.
// Must end with "/" (forward slash, not path.sep) — pdfjs-dist v6's
// getFactoryUrlProp rejects a url that doesn't `.endsWith("/")`, so a
// Windows "\" terminator throws before parsing. Node's fs accepts the
// forward slash on Windows regardless.
const STANDARD_FONT_DATA_URL = `${path.join(
  path.dirname(require.resolve('pdfjs-dist/package.json')),
  'standard_fonts',
)}/`;

const CAPTION_TOKEN_THRESHOLD = 20;
const RENDER_SCALE = 1.75;
const VISION_MODEL = 'gpt-4o-mini';
// Vision captioning is network-bound (OpenAI round-trip latency), so pages
// needing it are captioned with this many requests in flight at once rather
// than strictly one-at-a-time — a 40-page scanned PDF at ~1-3s/call would
// otherwise take 1-2 minutes of pure sequential network wait.
const CAPTION_CONCURRENCY = 4;

const CAPTION_PROMPT = [
  'This image is one page of a document. Transcribe any visible or scanned text verbatim.',
  'Also describe any charts, diagrams, tables, or photos in enough detail that someone',
  'could answer questions about them without seeing the image.',
].join(' ');

async function captionPage(pngBuffer: Buffer): Promise<string> {
  const client = getOpenAiClient();
  const base64 = pngBuffer.toString('base64');
  const response = await client.chat.completions.create({
    model: VISION_MODEL,
    max_tokens: 500,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: CAPTION_PROMPT },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${base64}` } },
        ],
      },
    ],
  });
  return response.choices[0]?.message?.content ?? '';
}

/** Runs `fn` over `items` with at most `limit` calls in flight at once. */
async function mapWithConcurrency<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const item = items[next++]!;
      await fn(item);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
}

export const pdfExtractor: Extractor = {
  mimeTypes: ['application/pdf'],
  async extract(buffer) {
    const doc = await getDocument({
      data: new Uint8Array(buffer),
      standardFontDataUrl: STANDARD_FONT_DATA_URL,
    }).promise;

    try {
      const pages: string[] = [];
      // Parallel to `pages` — each page's text-layer items, in the same
      // join order used to build that page's string (see TextItemBox on
      // `pages[i] === pageItems[i].map(b => b.str).join(' ')`). Feeds the
      // ingestion processor's chunk -> bounding-box matching.
      const pageItems: TextItemBox[][] = [];
      const captionTargets: Array<{ pageIndex: number; pngBuffer: Buffer }> = [];

      // Pass 1: text extraction + rendering, sequential. Rendering is
      // local/CPU-bound (not the latency source) and pdfjs-dist page
      // rendering isn't safe to parallelize within one document, so this
      // stays a plain loop.
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        // transform[4]/[5] are the item's (x, y) in PDF user-space points,
        // bottom-left-anchored. Non-TextItem entries (TextMarkedContent, e.g.
        // marked-content boundaries) contribute an empty box so the array
        // stays index-aligned with the join below.
        const boxes: TextItemBox[] = content.items.map((item) =>
          'str' in item
            ? { str: item.str, x: item.transform[4], y: item.transform[5], width: item.width, height: item.height }
            : { str: '', x: 0, y: 0, width: 0, height: 0 },
        );
        const text = boxes.map((b) => b.str).join(' ');
        pages.push(text);
        pageItems.push(boxes);

        const shouldCaption = env.PDF_CAPTION_ALL_PAGES || countTokens(text) < CAPTION_TOKEN_THRESHOLD;
        if (shouldCaption) {
          try {
            const viewport = page.getViewport({ scale: RENDER_SCALE });
            const canvas = createCanvas(viewport.width, viewport.height);
            // pdfjs-dist's RenderParameters types canvas/canvasContext
            // against the browser DOM lib (HTMLCanvasElement/
            // CanvasRenderingContext2D globals), which this Node-only
            // project deliberately doesn't include in tsconfig's `lib` —
            // @napi-rs/canvas's Canvas is structurally compatible with
            // what pdfjs-dist's Node rendering path actually needs at
            // runtime, so pass it through as `any` rather than pulling in
            // the DOM lib for one call site.
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await page.render({ canvas: canvas as any, viewport }).promise;
            captionTargets.push({ pageIndex: i - 1, pngBuffer: canvas.toBuffer('image/png') });
          } catch (err) {
            // Best-effort enhancement layered on extraction — never fail
            // the whole document over one page's render error. Falls back
            // to whatever real text-layer content this page has (even if
            // empty), exactly like today's behavior for a blank page.
            const message = err instanceof Error ? err.message : String(err);
            console.warn(`[worker] page ${i} render failed, using text-layer only: ${message}`);
          }
        }
      }

      // Pass 2: vision captioning, batched with bounded concurrency (see
      // CAPTION_CONCURRENCY) since each call is a network round-trip.
      // Per-target try/catch keeps the same failure isolation as before —
      // one page's caption failure only affects that page.
      await mapWithConcurrency(captionTargets, CAPTION_CONCURRENCY, async ({ pageIndex, pngBuffer }) => {
        try {
          const caption = await captionPage(pngBuffer);
          if (caption) {
            const text = pages[pageIndex]!;
            pages[pageIndex] = text
              ? `${text}\n\n[Image/diagram on this page]: ${caption}`
              : `[Image/diagram on this page]: ${caption}`;
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.warn(`[worker] page ${pageIndex + 1} captioning failed, using text-layer only: ${message}`);
        }
      });

      return { pages, pageItems, fullText: pages.join('\n\n') };
    } finally {
      // This worker process is long-lived and handles many documents over
      // its lifetime — releases pdfjs-dist's internal caches/decoded
      // streams for this document rather than leaking them. (cleanup(),
      // not destroy() — destroy() lives on the loading task returned by
      // getDocument(), not on the resolved PDFDocumentProxy.)
      await doc.cleanup();
    }
  },
};
