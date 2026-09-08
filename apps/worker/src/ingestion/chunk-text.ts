import { getEncoding } from 'js-tiktoken';

export interface ChunkTextOptions {
  chunkSize?: number; // tokens
  chunkOverlap?: number; // tokens
}

const DEFAULT_CHUNK_SIZE = 500;
const DEFAULT_CHUNK_OVERLAP = 75;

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
