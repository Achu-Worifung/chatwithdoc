import './extractors/index'; // registration side effect — see that file
import { getExtractor } from './extractors/registry';
export type { ExtractedText } from './extractors/types';
import type { ExtractedText } from './extractors/types';

export async function extractText(buffer: Buffer, mimeType: string): Promise<ExtractedText> {
  const extractor = getExtractor(mimeType);
  if (!extractor) {
    throw new Error(`Unsupported mime type: ${mimeType}`);
  }
  return extractor.extract(buffer);
}
