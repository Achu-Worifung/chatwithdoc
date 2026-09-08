import { registerExtractor } from './registry';
import { plainTextExtractor } from './plain-text';
import { docxExtractor } from './docx';
import { pdfExtractor } from './pdf';
import { htmlExtractor } from './html';
import { csvExtractor } from './csv';
import { pptxExtractor } from './pptx';

// Adding a new format: write one extractors/<format>.ts exporting an
// Extractor, then add it to this list. Nothing else in the ingestion
// pipeline needs to change — see extract-text.ts's dispatcher.
[plainTextExtractor, docxExtractor, pdfExtractor, htmlExtractor, csvExtractor, pptxExtractor].forEach(
  registerExtractor,
);
