import JSZip from 'jszip';
import type { Extractor } from './types';

const SLIDE_PATH_RE = /^ppt\/slides\/slide(\d+)\.xml$/;
const TEXT_RUN_RE = /<a:t>([^<]*)<\/a:t>/g;

/**
 * DrawingML text runs (`<a:t>plain text</a:t>` inside `<a:r>`) never nest
 * other tags, so a flat regex captures all visible slide text with nothing
 * lost that this pipeline needs (shape/layout structure isn't used for
 * embedding). A full XML parser would only be justified if we needed that
 * structure back — over-engineering for flat-text extraction, and one
 * fewer new dependency.
 */
function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export const pptxExtractor: Extractor = {
  mimeTypes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  async extract(buffer) {
    const zip = await JSZip.loadAsync(buffer);

    const slideFiles = Object.keys(zip.files)
      .map((name) => ({ name, match: SLIDE_PATH_RE.exec(name) }))
      .filter((entry): entry is { name: string; match: RegExpExecArray } => entry.match !== null)
      // Numeric sort — slide10.xml must sort after slide2.xml, not before.
      .sort((a, b) => Number(a.match[1]) - Number(b.match[1]))
      .map((entry) => entry.name);

    const pages: string[] = [];
    for (const name of slideFiles) {
      const xml = await zip.files[name]!.async('string');
      const text = [...xml.matchAll(TEXT_RUN_RE)]
        .map((m) => decodeXmlEntities(m[1] ?? ''))
        .join(' ')
        .trim();
      pages.push(text);
    }

    // pages doubles as "slides" here — reuses the existing generic
    // pageNumber/pageCount fields, no schema change needed.
    return { pages, fullText: pages.join('\n\n') };
  },
};
