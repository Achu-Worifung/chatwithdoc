export interface ChunkTextOptions {
  chunkSize?: number;
  chunkOverlap?: number;
}

const DEFAULT_CHUNK_SIZE = 3000; // ~750 tokens at a ~4-chars/token heuristic
const DEFAULT_CHUNK_OVERLAP = 400; // ~100 tokens

/**
 * Splits text into overlapping chunks, preferring paragraph/sentence
 * boundaries and falling back to a hard character cut when a single
 * paragraph/sentence exceeds chunkSize on its own.
 */
export function chunkText(text: string, options: ChunkTextOptions = {}): string[] {
  const chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE;
  const chunkOverlap = options.chunkOverlap ?? DEFAULT_CHUNK_OVERLAP;

  const paragraphs = splitIntoUnits(text.trim(), /\n{2,}/, chunkSize);
  const chunks: string[] = [];
  let buffer = '';

  for (const paragraph of paragraphs) {
    const candidate = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
    if (candidate.length <= chunkSize) {
      buffer = candidate;
      continue;
    }

    if (buffer) {
      chunks.push(buffer);
      buffer = `${buffer.slice(-chunkOverlap)}\n\n${paragraph}`.trimStart();
      if (buffer.length <= chunkSize) {
        continue;
      }
    }

    // The paragraph alone (plus overlap) still exceeds chunkSize — hard cut.
    buffer = paragraph.length > chunkSize ? '' : paragraph;
    if (paragraph.length > chunkSize) {
      for (let i = 0; i < paragraph.length; i += chunkSize - chunkOverlap) {
        chunks.push(paragraph.slice(i, i + chunkSize));
      }
    }
  }

  if (buffer.trim()) {
    chunks.push(buffer);
  }

  return chunks.filter((c) => c.trim().length > 0);
}

function splitIntoUnits(text: string, separator: RegExp, maxUnitLength: number): string[] {
  const units = text.split(separator).filter((u) => u.trim().length > 0);
  // Further split any unit that's itself larger than maxUnitLength on sentence boundaries.
  return units.flatMap((unit) =>
    unit.length > maxUnitLength ? unit.split(/(?<=[.!?])\s+/).filter((s) => s.trim()) : [unit],
  );
}
