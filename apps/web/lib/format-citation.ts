import type { SourceSnippetDto } from '@chatwithdoc/shared-types';

export interface CitableMessage {
  content: string;
  sources?: SourceSnippetDto[];
}

/**
 * Renders an assistant answer plus its cited sources as a portable Markdown
 * document — the answer text a user pastes into their own deliverable stays
 * traceable to the passages it came from, without the app open. Sources are
 * de-duplicated by chunk (an answer can cite the same chunk more than once)
 * and listed in citation order.
 */
export function formatCitationMarkdown(message: CitableMessage): string {
  const sources = message.sources ?? [];
  const seen = new Set<string>();
  const uniqueSources = sources.filter((s) => {
    if (seen.has(s.chunkId)) return false;
    seen.add(s.chunkId);
    return true;
  });

  const lines = [message.content.trim()];

  if (uniqueSources.length > 0) {
    lines.push('', '**Sources**');
    for (const s of uniqueSources) {
      const location = s.pageNumber != null ? `, p. ${s.pageNumber}` : '';
      const via = s.viaConversationTitle ? ` (via "${s.viaConversationTitle}")` : '';
      lines.push(`- [${s.documentFilename}${location}]${via} "${s.snippet.trim()}"`);
    }
  }

  return lines.join('\n');
}

/** Filename for the downloadable .md export of one answer. */
export function citationExportFilename(conversationId: string, messageId: string): string {
  return `answer-${conversationId}-${messageId}.md`;
}
