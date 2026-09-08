import { parse } from 'csv-parse/sync';
import type { Extractor } from './types';

// Blank-line-separated row-groups (rather than one paragraph per row, or
// one giant blob) so chunk-text.ts's existing `\n{2,}` paragraph splitter
// naturally respects row-group boundaries — no new chunking strategy
// needed, and a group never gets split mid-row across two chunks.
const ROWS_PER_GROUP = 15;

export const csvExtractor: Extractor = {
  mimeTypes: ['text/csv'],
  async extract(buffer) {
    const records: Array<Record<string, string>> = parse(buffer, {
      columns: true,
      skip_empty_lines: true,
    });

    const groups: string[] = [];
    for (let i = 0; i < records.length; i += ROWS_PER_GROUP) {
      // Rows within a group are single-newline-separated, and groups are
      // double-newline-separated — if rows used double newlines too, the
      // chunker's paragraph splitter couldn't tell a row boundary from a
      // group boundary and the grouping would do nothing.
      const groupText = records
        .slice(i, i + ROWS_PER_GROUP)
        .map((row) => Object.entries(row).map(([key, value]) => `${key}: ${value}`).join(', '))
        .join('\n');
      groups.push(groupText);
    }

    // No meaningful "page" concept for a CSV — don't invent one.
    return { pages: null, fullText: groups.join('\n\n') };
  },
};
