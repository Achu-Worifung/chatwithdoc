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
    // csv-parse's `columns: true` uses the header row's cell values as
    // object keys — a CSV with two columns named the same thing (a common
    // real-world export artifact) would otherwise silently collapse to one
    // key, dropping the first column's data with no warning. Disambiguate
    // duplicate header names up front (Amount, Amount_2, Amount_3, ...) so
    // every column survives into the record.
    const columns = (header: string[]): string[] => {
      const seen = new Map<string, number>();
      return header.map((name) => {
        const count = (seen.get(name) ?? 0) + 1;
        seen.set(name, count);
        return count === 1 ? name : `${name}_${count}`;
      });
    };

    const records: Array<Record<string, string>> = parse(buffer, {
      columns,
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
