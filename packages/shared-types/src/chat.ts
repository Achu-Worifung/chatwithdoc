export type MessageRole = 'user' | 'assistant' | 'system';

export interface ConversationDto {
  id: string;
  documentIds: string[];
  documentTitles: string[];
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SourceSnippetDto {
  chunkId: string;
  documentId: string;
  documentFilename: string;
  pageNumber: number | null;
  snippet: string;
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

export type ChatStreamEvent =
  | { type: 'delta'; content: string }
  | { type: 'done'; messageId: string; sources: SourceSnippetDto[] }
  | { type: 'error'; message: string };
