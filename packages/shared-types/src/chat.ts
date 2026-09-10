export type MessageRole = 'user' | 'assistant' | 'system';

export interface ConversationLinkDto {
  id: string;
  title: string | null;
}

export interface ConversationDto {
  id: string;
  documentIds: string[];
  documentTitles: string[];
  title: string | null;
  createdAt: string;
  updatedAt: string;
  /** Populated by GET /conversations/:id and the PATCH endpoints; omitted from the list. */
  summary?: string | null;
  links?: ConversationLinkDto[];
}

/** A bounding box on a PDF page, in PDF user-space points — see apps/worker's highlight-rects.ts. */
export interface HighlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SourceSnippetDto {
  chunkId: string;
  documentId: string;
  documentFilename: string;
  pageNumber: number | null;
  snippet: string;
  /** Set when the source document reached this chat through a linked conversation
   * rather than being directly attached — the title of that conversation. */
  viaConversationTitle?: string | null;
  /** PDF-only, best-effort: where this snippet sits on its page, for the
   * citation viewer's highlight overlay. Null when unavailable (non-PDF
   * document, vision-captioned page, or match failure at ingestion) — the
   * viewer falls back to a page-only jump. */
  highlightRects: HighlightRect[] | null;
}

export interface MessageDto {
  id: string;
  role: MessageRole;
  content: string;
  citedChunkIds: string[];
  /** Populated for assistant messages; empty for user/system messages. */
  sources: SourceSnippetDto[];
  createdAt: string;
}

export interface CreateConversationRequest {
  documentIds: string[];
}

export interface CreateMessageRequest {
  content: string;
}

export interface UpdateConversationDocumentsRequest {
  add?: string[];
  remove?: string[];
}

export interface UpdateConversationLinksRequest {
  add?: string[];
  remove?: string[];
}

export type ChatStreamEvent =
  | { type: 'delta'; content: string }
  | { type: 'done'; messageId: string; sources: SourceSnippetDto[] }
  // messageId is set when partial content streamed before the failure was
  // persisted server-side — lets the client reconcile its local placeholder
  // with the real saved message instead of leaving it orphaned.
  | { type: 'error'; message: string; messageId?: string };
