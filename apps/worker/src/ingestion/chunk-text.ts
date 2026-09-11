import { getEncoding } from 'js-tiktoken';

export interface ChunkTextOptions {
  chunkSize?: number; // tokens
  chunkOverlap?: number; // tokens
}

// 700 / 105 chosen from the retrieval-eval sweep (see
// scripts/retrieval-eval.results.md): best MRR (0.86 vs 0.74 at the old
// 500/75) with Recall@5 and negative-rejection held. Overridable per
// ingestion via env CHUNK_SIZE / CHUNK_OVERLAP.
const DEFAULT_CHUNK_SIZE = 700;
const DEFAULT_CHUNK_OVERLAP = 105;

// Joins a section heading to the front of each chunk from that section, so a
// chunk like "Positional encoding — Because the model contains no recurrence…"
// carries its own locator into the embedding. See chunkDocument.
const HEADING_SEPARATOR = ' — ';

// cl100k_base is the encoding used by text-embedding-3-small (our embedding
// model). gpt-4o-mini technically uses a newer encoding, but this is close
// enough for consistent chunk sizing — the goal here is bounded, predictable
// chunk token counts, not exact prompt-token accounting.
const encoding = getEncoding('cl100k_base');

export function countTokens(text: string): number {
  return encoding.encode(text).length;
}

/**
 * Splits text into overlapping chunks sized by token count (not characters),
 * preferring paragraph/sentence boundaries and falling back to a hard
 * token-boundary cut when a single paragraph/sentence exceeds chunkSize on
 * its own.
 */
export function chunkText(text: string, options: ChunkTextOptions = {}): string[] {
  const chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE;
  const chunkOverlap = options.chunkOverlap ?? DEFAULT_CHUNK_OVERLAP;

  const paragraphs = splitIntoUnits(text.trim(), /\n{2,}/, chunkSize);
  const chunks: string[] = [];
  let buffer = '';

  for (const paragraph of paragraphs) {
    const candidate = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
    if (countTokens(candidate) <= chunkSize) {
      buffer = candidate;
      continue;
    }

    if (buffer) {
      chunks.push(buffer);
      buffer = `${tailByTokens(buffer, chunkOverlap)}\n\n${paragraph}`.trimStart();
      if (countTokens(buffer) <= chunkSize) {
        continue;
      }
    }

    // The paragraph alone (plus overlap) still exceeds chunkSize — hard cut.
    if (countTokens(paragraph) > chunkSize) {
      chunks.push(...hardCutByTokens(paragraph, chunkSize, chunkOverlap));
      buffer = '';
    } else {
      buffer = paragraph;
    }
  }

  if (buffer.trim()) {
    chunks.push(buffer);
  }

  return chunks.filter((c) => c.trim().length > 0);
}

export interface DocumentChunk {
  /** Ready to embed and store — heading prefix already applied when enabled. */
  text: string;
  heading: string | null;
  /** `text` without the heading prefix — the literal piece produced by
   * chunkText, before any heading was prepended. Used to locate the chunk's
   * span in the source page text for highlight-rect matching (see
   * highlight-rects.ts); embedding/storage should keep using `text`. */
  body: string;
}

export interface ChunkDocumentOptions extends ChunkTextOptions {
  /** Prepend the section heading to each chunk from that section. Default true. */
  headingPrefix?: boolean;
}

/**
 * Conservative section-heading detector. Returns the heading's display text, or
 * null. Deliberately biased toward false negatives — mis-tagging a prose line as
 * a heading pollutes every chunk under it, so anything ambiguous is left alone.
 * Recognises: Markdown ATX (`## Foo`), numbered sections (`3.2 Attention`), and
 * ALL-CAPS lines. Ordinary Title Case lines are NOT treated as headings.
 */
export function detectHeading(line: string): string | null {
  const t = line.trim();
  if (!t || t.length > 80) return null;

  const md = /^#{1,6}\s+(.+?)\s*#*$/.exec(t);
  if (md) return md[1]!.trim();

  if (t.split(/\s+/).length > 8) return null;
  if (/[.!?,;:]$/.test(t)) return null;

  if (/^\d+(\.\d+)*\.?\s+\S/.test(t)) return t; // "3.2 Attention", "4 Why Self-Attention"

  const letters = t.replace(/[^A-Za-z]/g, '');
  if (letters.length >= 3 && letters === letters.toUpperCase()) return t; // "TRAINING"

  return null;
}

/** Splits text into (heading, body) sections at detected heading lines. Text
 * before the first heading is a section with heading = null. */
function splitByHeadings(text: string): Array<{ heading: string | null; body: string }> {
  const sections: Array<{ heading: string | null; body: string[] }> = [{ heading: null, body: [] }];
  for (const line of text.split('\n')) {
    const heading = detectHeading(line);
    if (heading) {
      sections.push({ heading, body: [] });
    } else {
      sections[sections.length - 1]!.body.push(line);
    }
  }
  return sections
    .map((s) => ({ heading: s.heading, body: s.body.join('\n').trim() }))
    .filter((s) => s.body.length > 0);
}

/**
 * Section-aware chunking: split on headings first, chunk each section's body,
 * then (by default) prefix every chunk with its section heading. Falls back to
 * a plain chunkText pass for text with no detectable headings.
 */
export function chunkDocument(text: string, options: ChunkDocumentOptions = {}): DocumentChunk[] {
  const headingPrefix = options.headingPrefix ?? true;
  const out: DocumentChunk[] = [];

  for (const section of splitByHeadings(text)) {
    for (const piece of chunkText(section.body, options)) {
      const withHeading =
        headingPrefix && section.heading
          ? `${section.heading}${HEADING_SEPARATOR}${piece}`
          : piece;
      out.push({ text: withHeading, heading: section.heading, body: piece });
    }
  }

  if (out.length === 0) {
    for (const piece of chunkText(text, options)) {
      out.push({ text: piece, heading: null, body: piece });
    }
  }

  return out;
}

function splitIntoUnits(text: string, separator: RegExp, maxUnitTokens: number): string[] {
  const units = text.split(separator).filter((u) => u.trim().length > 0);
  // Further split any unit that's itself larger than maxUnitTokens on sentence boundaries.
  return units.flatMap((unit) =>
    countTokens(unit) > maxUnitTokens ? unit.split(/(?<=[.!?])\s+/).filter((s) => s.trim()) : [unit],
  );
}

/** The last `maxTokens` tokens of `text`, decoded back to a string. */
function tailByTokens(text: string, maxTokens: number): string {
  const tokens = encoding.encode(text);
  if (tokens.length <= maxTokens) {
    return text;
  }
  return encoding.decode(tokens.slice(-maxTokens));
}

/** Hard-splits text that's larger than chunkSize into overlapping token-bounded pieces. */
function hardCutByTokens(text: string, chunkSize: number, chunkOverlap: number): string[] {
  const tokens = encoding.encode(text);
  const pieces: string[] = [];
  const step = Math.max(1, chunkSize - chunkOverlap);
  for (let i = 0; i < tokens.length; i += step) {
    pieces.push(encoding.decode(tokens.slice(i, i + chunkSize)));
  }
  return pieces;
}
