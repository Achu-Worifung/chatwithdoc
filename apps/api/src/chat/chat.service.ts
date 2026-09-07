import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { ConversationDto, MessageDto } from '@chatwithdoc/shared-types';
import type { Conversation, Message, User } from '@chatwithdoc/db';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../documents/documents.service';
import { OpenaiService } from './openai.service';

const EMBEDDING_MODEL = 'text-embedding-3-small';
const CHAT_MODEL = 'gpt-4o-mini';
const DEFAULT_TOP_K = 6;
const MAX_HISTORY_MESSAGES = 10;

interface RetrievedChunk {
  id: string;
  content: string;
  pageNumber: number | null;
  chunkIndex: number;
}

function conversationToDto(conversation: Conversation & { documentId?: string | null }): ConversationDto {
  return {
    id: conversation.id,
    documentId: conversation.documentId ?? '',
    title: conversation.title,
    createdAt: conversation.createdAt.toISOString(),
    updatedAt: conversation.updatedAt.toISOString(),
  };
}

function messageToDto(message: Message): MessageDto {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    citedChunkIds: message.citedChunkIds,
    createdAt: message.createdAt.toISOString(),
  };
}

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documentsService: DocumentsService,
    private readonly openai: OpenaiService,
  ) {}

  async createConversation(user: User, documentId: string): Promise<ConversationDto> {
    const document = await this.documentsService.get(user, documentId);
    if (document.status !== 'ready') {
      throw new BadRequestException(`Document is not ready yet (status: ${document.status})`);
    }

    const conversation = await this.prisma.client.conversation.create({
      data: {
        userId: user.id,
        title: document.filename,
        documents: { create: { documentId } },
      },
    });
    return conversationToDto({ ...conversation, documentId });
  }

  async listConversations(user: User): Promise<ConversationDto[]> {
    const conversations = await this.prisma.client.conversation.findMany({
      where: { userId: user.id },
      include: { documents: true },
      orderBy: { updatedAt: 'desc' },
    });
    return conversations.map((c) => conversationToDto({ ...c, documentId: c.documents[0]?.documentId }));
  }

  async listMessages(user: User, conversationId: string): Promise<MessageDto[]> {
    await this.getOwnedConversation(user, conversationId);
    const messages = await this.prisma.client.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
    });
    return messages.map(messageToDto);
  }

  /** 404 (not 403) on a conversation owned by another user, to avoid leaking existence. */
  async getOwnedConversation(
    user: User,
    conversationId: string,
  ): Promise<Conversation & { documentId: string }> {
    const conversation = await this.prisma.client.conversation.findUnique({
      where: { id: conversationId },
      include: { documents: true },
    });
    const documentId = conversation?.documents[0]?.documentId;
    if (!conversation || conversation.userId !== user.id || !documentId) {
      throw new NotFoundException('Conversation not found');
    }
    return { ...conversation, documentId };
  }

  async getRecentMessages(conversationId: string): Promise<Message[]> {
    return this.prisma.client.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      take: MAX_HISTORY_MESSAGES,
    });
  }

  async saveUserMessage(conversationId: string, content: string): Promise<Message> {
    return this.prisma.client.message.create({
      data: { conversationId, role: 'user', content, citedChunkIds: [] },
    });
  }

  async saveAssistantMessage(
    conversationId: string,
    content: string,
    citedChunkIds: string[],
  ): Promise<Message> {
    return this.prisma.client.message.create({
      data: { conversationId, role: 'assistant', content, citedChunkIds },
    });
  }

  async retrieveRelevantChunks(
    userId: string,
    documentId: string,
    question: string,
    topK = DEFAULT_TOP_K,
  ): Promise<RetrievedChunk[]> {
    const client = this.openai.getClient();
    const embeddingRes = await client.embeddings.create({ model: EMBEDDING_MODEL, input: question });
    const queryEmbeddingLiteral = `[${embeddingRes.data[0]!.embedding.join(',')}]`;

    return this.prisma.client.$queryRaw<RetrievedChunk[]>`
      SELECT id, content, page_number AS "pageNumber", chunk_index AS "chunkIndex"
      FROM document_chunks
      WHERE user_id = ${userId} AND document_id = ${documentId}
      ORDER BY embedding <=> ${queryEmbeddingLiteral}::vector
      LIMIT ${topK}
    `;
  }

  buildPrompt(
    chunks: RetrievedChunk[],
    history: Message[],
    question: string,
  ): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
    const context = chunks
      .map((chunk, i) => `[${i + 1}]${chunk.pageNumber ? ` (page ${chunk.pageNumber})` : ''}\n${chunk.content}`)
      .join('\n\n');

    const systemPrompt = [
      'You are a helpful assistant that answers questions about a single uploaded document.',
      'Answer using ONLY the numbered context blocks below. Cite sources inline like [1], [2].',
      "If the answer isn't in the context, say you don't know rather than guessing.",
      '',
      'Context:',
      context || '(no relevant context found)',
    ].join('\n');

    const trimmedHistory = history.slice(-MAX_HISTORY_MESSAGES).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    return [
      { role: 'system', content: systemPrompt },
      ...trimmedHistory,
      { role: 'user', content: question },
    ];
  }

  async *streamCompletion(
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    signal: AbortSignal,
  ): AsyncGenerator<string> {
    const client = this.openai.getClient();
    const stream = await client.chat.completions.create(
      { model: CHAT_MODEL, messages, stream: true },
      { signal },
    );
    for await (const part of stream) {
      const delta = part.choices[0]?.delta?.content;
      if (delta) {
        yield delta;
      }
    }
  }
}
