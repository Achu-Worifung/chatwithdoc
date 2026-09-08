import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { ConversationDto, MessageDto, SourceSnippetDto } from '@chatwithdoc/shared-types';
import type { Conversation, Message, User } from '@chatwithdoc/db';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../documents/documents.service';
import { OpenaiService } from './openai.service';

const EMBEDDING_MODEL = 'text-embedding-3-small';
const CHAT_MODEL = 'gpt-4o-mini';
const DEFAULT_TOP_K = 8;
const MAX_HISTORY_MESSAGES = 10;
const SOURCE_SNIPPET_LENGTH = 300;

// pgvector's <=> is cosine distance (0 = identical, 2 = opposite) for
// normalized OpenAI embeddings. 0.5 is a deliberately generous-but-real
// cutoff — chunks weaker than this are dropped rather than diluting the
// prompt with marginally-related context (see buildPrompt's grounding goal).
const MAX_RELEVANT_DISTANCE = 0.5;

interface RetrievedChunk {
  id: string;
  documentId: string;
  documentFilename: string;
  content: string;
  pageNumber: number | null;
  chunkIndex: number;
  distance: number;
}

function conversationToDto(
  conversation: Conversation & { documentIds: string[]; documentTitles: string[] },
): ConversationDto {
  return {
    id: conversation.id,
    documentIds: conversation.documentIds,
    documentTitles: conversation.documentTitles,
    title: conversation.title,
    createdAt: conversation.createdAt.toISOString(),
    updatedAt: conversation.updatedAt.toISOString(),
  };
}

function messageToDto(message: Message, sources: SourceSnippetDto[] = []): MessageDto {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    citedChunkIds: message.citedChunkIds,
    sources: message.role === 'assistant' ? sources : [],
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

  async createConversation(user: User, documentIds: string[]): Promise<ConversationDto> {
    const documents = await this.prisma.client.document.findMany({
      where: { id: { in: documentIds }, userId: user.id },
    });
    if (documents.length !== documentIds.length) {
      throw new NotFoundException('One or more documents not found');
    }
    const notReady = documents.find((d) => d.status !== 'ready');
    if (notReady) {
      throw new BadRequestException(`Document "${notReady.filename}" is not ready yet (status: ${notReady.status})`);
    }

    const title =
      documents.length === 1 ? documents[0]!.filename : `${documents[0]!.filename} + ${documents.length - 1} more`;

    const conversation = await this.prisma.client.conversation.create({
      data: {
        userId: user.id,
        title,
        documents: { create: documentIds.map((documentId) => ({ documentId })) },
      },
    });
    return conversationToDto({
      ...conversation,
      documentIds,
      documentTitles: documents.map((d) => d.filename),
    });
  }

  async listConversations(user: User): Promise<ConversationDto[]> {
    const conversations = await this.prisma.client.conversation.findMany({
      where: { userId: user.id },
      include: { documents: { include: { document: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    return conversations.map((c) =>
      conversationToDto({
        ...c,
        documentIds: c.documents.map((d) => d.documentId),
        documentTitles: c.documents.map((d) => d.document.filename),
      }),
    );
  }

  async listMessages(user: User, conversationId: string): Promise<MessageDto[]> {
    await this.getOwnedConversation(user, conversationId);
    const messages = await this.prisma.client.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
    });

    const allCitedIds = messages.flatMap((m) => m.citedChunkIds);
    const sourcesByChunkId = await this.resolveSources(user.id, allCitedIds);

    return messages.map((m) =>
      messageToDto(
        m,
        m.citedChunkIds.map((id) => sourcesByChunkId.get(id)).filter((s): s is SourceSnippetDto => Boolean(s)),
      ),
    );
  }

  /** 404 (not 403) on a conversation owned by another user, to avoid leaking existence. */
  async getOwnedConversation(
    user: User,
    conversationId: string,
  ): Promise<Conversation & { documentIds: string[] }> {
    const conversation = await this.prisma.client.conversation.findUnique({
      where: { id: conversationId },
      include: { documents: true },
    });
    const documentIds = conversation?.documents.map((d) => d.documentId) ?? [];
    if (!conversation || conversation.userId !== user.id || documentIds.length === 0) {
      throw new NotFoundException('Conversation not found');
    }
    return { ...conversation, documentIds };
  }

  async getRecentMessages(conversationId: string): Promise<Message[]> {
    // desc+take then reverse — NOT asc+take, which would return the oldest
    // messages in the conversation instead of the most recent ones.
    const messages = await this.prisma.client.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: MAX_HISTORY_MESSAGES,
    });
    return messages.reverse();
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
    documentIds: string[],
    question: string,
    topK = DEFAULT_TOP_K,
  ): Promise<RetrievedChunk[]> {
    const client = this.openai.getClient();
    const embeddingRes = await client.embeddings.create({ model: EMBEDDING_MODEL, input: question });
    const queryEmbeddingLiteral = `[${embeddingRes.data[0]!.embedding.join(',')}]`;

    // document_chunks has RLS FORCEd on for every role — app.user_id must be
    // set (transaction-local) before the SELECT, or RLS's default-deny
    // means it returns zero rows regardless of the WHERE clause below. The
    // explicit dc.user_id filter stays too, as defense in depth.
    const [, rows] = await this.prisma.client.$transaction([
      this.prisma.client.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`,
      this.prisma.client.$queryRaw<RetrievedChunk[]>`
        SELECT dc.id, dc.document_id AS "documentId", d.filename AS "documentFilename",
               dc.content, dc.page_number AS "pageNumber", dc.chunk_index AS "chunkIndex",
               dc.embedding <=> ${queryEmbeddingLiteral}::vector AS distance
        FROM document_chunks dc
        JOIN documents d ON d.id = dc.document_id
        WHERE dc.user_id = ${userId} AND dc.document_id = ANY(${documentIds})
        ORDER BY distance
        LIMIT ${topK}
      `,
    ]);

    return rows.filter((r) => r.distance <= MAX_RELEVANT_DISTANCE);
  }

  buildPrompt(
    chunks: RetrievedChunk[],
    history: Message[],
    question: string,
  ): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
    const context = chunks
      .map((chunk, i) => {
        const location = chunk.pageNumber ? `, page ${chunk.pageNumber}` : '';
        return `[${i + 1}] (${chunk.documentFilename}${location})\n${chunk.content}`;
      })
      .join('\n\n');

    const systemPrompt = [
      'You are a helpful assistant that answers questions using ONLY the numbered context',
      "blocks below, which may come from one or more documents the user has selected.",
      'Each block is labeled with its source document and page number when available.',
      '',
      'Rules:',
      '- Cite every factual claim inline using the matching bracket number, e.g. [1], [2].',
      '- If multiple blocks support a claim, cite all of them, e.g. [1][3].',
      "- If the answer isn't fully supported by the context, say so explicitly rather than",
      '  filling gaps with prior knowledge.',
      '- If context blocks come from different documents and conflict, note the conflict',
      '  and cite each source separately.',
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

  chunksToSources(chunks: RetrievedChunk[]): SourceSnippetDto[] {
    return chunks.map((c) => ({
      chunkId: c.id,
      documentId: c.documentId,
      documentFilename: c.documentFilename,
      pageNumber: c.pageNumber,
      snippet: c.content.slice(0, SOURCE_SNIPPET_LENGTH),
    }));
  }

  /**
   * Batch-resolves chunk IDs (e.g. from Message.citedChunkIds) to source
   * snippets for history display. Takes userId explicitly and filters on
   * it — this used to trust citedChunkIds blindly with zero app-layer
   * tenant check; now RLS (dc.user_id = current_setting) and this WHERE
   * clause both enforce it.
   */
  async resolveSources(userId: string, chunkIds: string[]): Promise<Map<string, SourceSnippetDto>> {
    const uniqueIds = [...new Set(chunkIds)];
    if (uniqueIds.length === 0) {
      return new Map();
    }

    const [, rows] = await this.prisma.client.$transaction([
      this.prisma.client.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`,
      this.prisma.client.$queryRaw<
        Array<{ id: string; documentId: string; documentFilename: string; pageNumber: number | null; content: string }>
      >`
        SELECT dc.id, dc.document_id AS "documentId", d.filename AS "documentFilename",
               dc.page_number AS "pageNumber", dc.content
        FROM document_chunks dc
        JOIN documents d ON d.id = dc.document_id
        WHERE dc.user_id = ${userId} AND dc.id = ANY(${uniqueIds})
      `,
    ]);

    return new Map(
      rows.map((r) => [
        r.id,
        {
          chunkId: r.id,
          documentId: r.documentId,
          documentFilename: r.documentFilename,
          pageNumber: r.pageNumber,
          snippet: r.content.slice(0, SOURCE_SNIPPET_LENGTH),
        },
      ]),
    );
  }
}
