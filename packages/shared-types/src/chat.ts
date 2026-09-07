export type MessageRole = 'user' | 'assistant' | 'system';

export interface ConversationDto {
  id: string;
  documentId: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MessageDto {
  id: string;
  role: MessageRole;
  content: string;
  citedChunkIds: string[];
  createdAt: string;
}

export interface CreateConversationRequest {
  documentId: string;
}

export interface CreateMessageRequest {
  content: string;
}

export type ChatStreamEvent =
  | { type: 'delta'; content: string }
  | { type: 'done'; messageId: string }
  | { type: 'error'; message: string };
