import mammoth from 'mammoth';
import type { Extractor } from './types';

export const docxExtractor: Extractor = {
  mimeTypes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  async extract(buffer) {
    const { value } = await mammoth.extractRawText({ buffer });
    return { pages: null, fullText: value };
  },
};
