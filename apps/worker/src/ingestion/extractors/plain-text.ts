import type { Extractor } from './types';

/**
 * Raw passthrough for plain text and Markdown — no stripping of markdown
 * syntax, since embeddings/GPT handle markdown natively fine, and heading
 * structure is arguably useful context to keep rather than discard.
 */
export const plainTextExtractor: Extractor = {
  mimeTypes: ['text/plain', 'text/markdown'],
  async extract(buffer) {
    return { pages: null, fullText: buffer.toString('utf-8') };
  },
};
