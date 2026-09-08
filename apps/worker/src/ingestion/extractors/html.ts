import * as cheerio from 'cheerio';
import type { Extractor } from './types';

export const htmlExtractor: Extractor = {
  mimeTypes: ['text/html'],
  async extract(buffer) {
    const $ = cheerio.load(buffer.toString('utf-8'));
    $('script, style, noscript').remove();
    const fullText = $('body')
      .text()
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { pages: null, fullText };
  },
};
