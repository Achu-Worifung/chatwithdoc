// The legacy Node build, not the default browser-oriented one — pdfjs-dist
// itself warns "Please use the `legacy` build in Node.js environments"
// otherwise.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';
import path from 'node:path';
import { getOpenAiClient } from '../../openai-client';
import { countTokens } from '../chunk-text';
import { env } from '../../env';
import type { Extractor } from './types';

// Without this, rendering falls back to default glyphs for any standard
// (non-embedded) font — degrading caption quality for text pdfjs-dist has
// to render itself. Resolved from the installed package rather than
// hardcoded, so it works the same in dev (tsx) and the compiled dist build.
// A plain filesystem path, not a file:// URL — pdfjs-dist's Node stream
// reader (fs.createReadStream) receives this as a raw string, and a
// file:// URL *string* (as opposed to a URL object) is treated as a
// literal, nonexistent path rather than parsed.
const STANDARD_FONT_DATA_URL = `${path.join(
  path.dirname(require.resolve('pdfjs-dist/package.json')),
  'standard_fonts',
)}${path.sep}`;

const CAPTION_TOKEN_THRESHOLD = 20;
const RENDER_SCALE = 1.75;
const VISION_MODEL = 'gpt-4o-mini';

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

export const pdfExtractor: Extractor = {
  mimeTypes: ['application/pdf'],
  async extract(buffer) {
    const doc = await getDocument({
      data: new Uint8Array(buffer),
      standardFontDataUrl: STANDARD_FONT_DATA_URL,
    }).promise;

    try {
      const pages: string[] = [];

      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        let text = content.items.map((item) => ('str' in item ? item.str : '')).join(' ');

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
            const pngBuffer = canvas.toBuffer('image/png');
            const caption = await captionPage(pngBuffer);
            if (caption) {
              text = text
                ? `${text}\n\n[Image/diagram on this page]: ${caption}`
                : `[Image/diagram on this page]: ${caption}`;
            }
          } catch (err) {
            // Best-effort enhancement layered on extraction — never fail
            // the whole document over one page's render/caption error.
            // Falls back to whatever real text-layer content this page
            // has (even if empty), exactly like today's behavior for a
            // blank page.
            const message = err instanceof Error ? err.message : String(err);
            console.warn(`[worker] page ${i} captioning failed, using text-layer only: ${message}`);
          }
        }

        pages.push(text);
      }

      return { pages, fullText: pages.join('\n\n') };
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
