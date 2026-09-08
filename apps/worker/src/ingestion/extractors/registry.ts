import type { Extractor } from './types';

const registry = new Map<string, Extractor>();

/** Adding a new format is one call to this, from one new file — see index.ts. */
export function registerExtractor(extractor: Extractor): void {
  for (const mimeType of extractor.mimeTypes) {
    registry.set(mimeType, extractor);
  }
}

export function getExtractor(mimeType: string): Extractor | undefined {
  return registry.get(mimeType);
}
