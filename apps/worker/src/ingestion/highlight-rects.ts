import type { TextItemBox } from './extractors/types';

export interface HighlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Locates `needle` inside `haystack` while ignoring whitespace differences
 * (chunkText re-joins sentences/paragraphs with `\n\n`, while a PDF page's
 * text layer is a single space-joined line — the words never change, only
 * the whitespace between them). Returns the matched span as
 * [start, end) character offsets into the *original* `haystack`, or null if
 * `needle` isn't a whitespace-insensitive substring of it.
 */
function findNormalizedMatch(needleRaw: string, haystack: string): [number, number] | null {
  const needle = needleRaw.replace(/\s+/g, ' ').trim();
  if (!needle) return null;

  // normalized[k] came from haystack[indexMap[k]] — collapsing every run of
  // whitespace in haystack to a single space, same as `needle` above.
  let normalized = '';
  const indexMap: number[] = [];
  let inWhitespace = false;
  for (let i = 0; i < haystack.length; i++) {
    const ch = haystack[i]!;
    if (/\s/.test(ch)) {
      if (!inWhitespace && normalized.length > 0) {
        normalized += ' ';
        indexMap.push(i);
      }
      inWhitespace = true;
    } else {
      normalized += ch;
      indexMap.push(i);
      inWhitespace = false;
    }
  }

  const idx = normalized.indexOf(needle);
  if (idx === -1) return null;
  const start = indexMap[idx]!;
  const end = indexMap[idx + needle.length - 1]! + 1;
  return [start, end];
}

/**
 * Best-effort mapping from a chunk's raw text to the bounding boxes of the
 * PDF text-layer items it came from, for the citation viewer's highlight
 * overlay. `items` must be a single page's boxes in the same order used to
 * build that page's text (see TextItemBox). Returns null when the chunk's
 * text can't be located on the page (vision-captioned content with no
 * matching text layer, or any other match failure) — callers should treat
 * that as "no highlight available", not an error.
 */
export function computeHighlightRects(chunkBody: string, items: TextItemBox[] | undefined): HighlightRect[] | null {
  if (!items || items.length === 0) return null;

  const flatText = items.map((b) => b.str).join(' ');
  const match = findNormalizedMatch(chunkBody, flatText);
  if (!match) return null;
  const [matchStart, matchEnd] = match;

  const rects: HighlightRect[] = [];
  let cursor = 0;
  for (const item of items) {
    const itemStart = cursor;
    const itemEnd = itemStart + item.str.length;
    cursor = itemEnd + 1; // +1 for the join(' ') separator
    if (itemEnd <= matchStart || itemStart >= matchEnd) continue;
    if (item.str.trim().length === 0) continue;
    rects.push({ x: item.x, y: item.y, width: item.width, height: item.height });
  }

  return rects.length > 0 ? rects : null;
}
