import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ConversationDto,
  ConversationLinkDto,
  HighlightRect,
  MessageDto,
  SourceSnippetDto,
} from '@chatwithdoc/shared-types';
import type { Conversation, Message, User } from '@chatwithdoc/db';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../documents/documents.service';
import { OpenaiService } from './openai.service';

const EMBEDDING_MODEL = 'text-embedding-3-small';
const CHAT_MODEL = 'gpt-4o-mini';
const DEFAULT_TOP_K = 8;
const MAX_HISTORY_MESSAGES = 10;
const SOURCE_SNIPPET_LENGTH = 300;

// Hybrid retrieval: pull this many candidates from each of the vector and
// full-text arms, then fuse the two rankings with Reciprocal Rank Fusion.
const CANDIDATE_POOL = 30;
// RRF constant. Standard value from the original RRF paper; damps the weight
// of the very top ranks so a strong hit in one arm doesn't wholly dominate a
// consistent-across-both-arms result.
const RRF_K = 60;

// pgvector's <=> is cosine distance (0 = identical, 2 = opposite) for
// normalized OpenAI embeddings. There is deliberately NO hard cutoff: a
// previous 0.5 threshold silently dropped every chunk for naturally-worded
// questions ("what is this document about" measured 0.82 against genuinely
// relevant chunks), producing "the context is blank". Retrieval now returns
// the top-K by distance unconditionally; buildPrompt flags the answer as
// low-confidence when even the best chunk is past this line so the model
// hedges instead of inventing an answer.
const LOW_CONFIDENCE_DISTANCE = 0.9;

// Phase 3 — explicit conversation linking.
const MAX_CONVERSATION_LINKS = 3;
// Refresh a conversation's rolling summary once it has at least this many
// messages, and again every this-many messages after the last refresh.
const SUMMARY_MESSAGE_INTERVAL = 6;
const SUMMARY_SOURCE_MESSAGES = 20;

interface RetrievedChunk {
  id: string;
  documentId: string;
  documentFilename: string;
  content: string;
  pageNumber: number | null;
  highlightRects: HighlightRect[] | null;
  chunkIndex: number;
  distance: number;
  /** Title of the linked conversation this chunk's document came through, if
   * the document isn't directly attached to the current conversation. */
  viaConversationTitle?: string | null;
}

interface LinkedConversationContext {
  id: string;
  title: string | null;
  summary: string | null;
  documentIds: string[];
}

interface DocumentContext {
  filename: string;
  docTitle: string | null;
  summary: string | null;
  keywords: string[];
  pageCount: number | null;
}

/**
 * Fuse ranked candidate lists (vector, full-text) into one, by Reciprocal
 * Rank Fusion: score(chunk) = Σ 1/(RRF_K + rank) over each list it appears
 * in, rank 0-based. De-duplicated by id; result sorted by fused score desc.
 * RRF works on ranks, not scores, so the vector distances and ts_rank values
 * never need to be made comparable.
 */
function reciprocalRankFusion(...lists: RetrievedChunk[][]): RetrievedChunk[] {
  const scoreById = new Map<string, number>();
  const chunkById = new Map<string, RetrievedChunk>();
  for (const list of lists) {
    list.forEach((chunk, rank) => {
      scoreById.set(chunk.id, (scoreById.get(chunk.id) ?? 0) + 1 / (RRF_K + rank));
      if (!chunkById.has(chunk.id)) {
        chunkById.set(chunk.id, chunk);
      }
    });
  }
  return [...chunkById.values()].sort(
    (a, b) => (scoreById.get(b.id) ?? 0) - (scoreById.get(a.id) ?? 0),
  );
}

function conversationToDto(
  conversation: Conversation & {
    documentIds: string[];
    documentTitles: string[];
    // Detail-only — present from getConversationDetail / the PATCH endpoints.
    summary?: string | null;
    links?: ConversationLinkDto[];
  },
): ConversationDto {
  return {
    id: conversation.id,
    documentIds: conversation.documentIds,
    documentTitles: conversation.documentTitles,
    title: conversation.title,
    createdAt: conversation.createdAt.toISOString(),
    updatedAt: conversation.updatedAt.toISOString(),
    ...(conversation.summary !== undefined ? { summary: conversation.summary } : {}),
    ...(conversation.links !== undefined ? { links: conversation.links } : {}),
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
      // A conversation is created as soon as documents are picked, before any
      // question is asked (chat/new redirects to /chat/:id immediately) — so
      // an abandoned pick would otherwise show up as an empty thread here.
      where: { userId: user.id, messages: { some: {} } },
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
    const conversation = await this.getOwnedConversation(user, conversationId);
    const messages = await this.prisma.client.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
    });

    // Same link scope the live stream used, so a cited chunk from a linked
    // document keeps its "referenced via <title>" label on reload. Computed
    // from the current link set (an old message reflects today's links).
    const { viaTitleByDocId } = await this.resolveLinkScope(user, conversationId, conversation.documentIds);
    const allCitedIds = messages.flatMap((m) => m.citedChunkIds);
    const sourcesByChunkId = await this.resolveSources(user.id, allCitedIds, viaTitleByDocId);

    return messages.map((m) =>
      messageToDto(
        m,
        m.citedChunkIds.map((id) => sourcesByChunkId.get(id)).filter((s): s is SourceSnippetDto => Boolean(s)),
      ),
    );
  }

  /**
   * Attach / detach documents on a live conversation. Retrieval reads
   * `conversation.documentIds` fresh per message, so a newly-attached doc is
   * searchable on the next question with no pipeline change.
   *
   * Authorization chain, enforced explicitly here (not left to the retrieval
   * SQL's user_id filter): user -> owned conversation (getOwnedConversation)
   * -> every added document must be user-owned. A still-`processing` doc is
   * allowed (it simply contributes no chunks until its rows land); only a
   * `failed` one is rejected. Removing the last document is blocked because
   * getOwnedConversation 404s on an empty conversation, which would brick
   * both history and sending.
   */
  async updateConversationDocuments(
    user: User,
    conversationId: string,
    add: string[],
    remove: string[],
  ): Promise<ConversationDto> {
    await this.getOwnedConversation(user, conversationId);

    if (add.length > 0) {
      const owned = await this.prisma.client.document.findMany({
        where: { id: { in: add }, userId: user.id },
      });
      if (owned.length !== new Set(add).size) {
        throw new NotFoundException('One or more documents not found');
      }
      const failed = owned.find((d) => d.status === 'failed');
      if (failed) {
        throw new BadRequestException(`Document "${failed.filename}" failed to process and can't be added`);
      }
    }

    await this.prisma.client.$transaction(async (tx) => {
      if (remove.length > 0) {
        await tx.conversationDocument.deleteMany({
          where: { conversationId, documentId: { in: remove } },
        });
      }
      if (add.length > 0) {
        await tx.conversationDocument.createMany({
          data: add.map((documentId) => ({ conversationId, documentId })),
          skipDuplicates: true,
        });
      }
      const remaining = await tx.conversationDocument.count({ where: { conversationId } });
      if (remaining === 0) {
        // Rolls back the removes above.
        throw new BadRequestException('A conversation must keep at least one document');
      }
      await tx.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      });
    });

    const updated = await this.prisma.client.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: { documents: { include: { document: true } } },
    });
    return conversationToDto({
      ...updated,
      documentIds: updated.documents.map((d) => d.documentId),
      documentTitles: updated.documents.map((d) => d.document.filename),
    });
  }

  /**
   * Full conversation detail — the list DTO plus `summary` and `links`.
   * `summary` and the linked conversations' rows come from raw SQL (the
   * `summary` column and `conversation_links` table post-date the committed
   * Prisma client). Links resolve one level only and to titles the user owns.
   */
  async getConversationDetail(user: User, conversationId: string): Promise<ConversationDto> {
    const base = await this.getOwnedConversation(user, conversationId);

    const [summaryRow] = await this.prisma.client.$queryRaw<Array<{ summary: string | null }>>`
      SELECT summary FROM conversations WHERE id = ${conversationId}
    `;
    const linkRows = await this.prisma.client.$queryRaw<Array<{ id: string; title: string | null }>>`
      SELECT c.id, c.title
      FROM conversation_links cl
      JOIN conversations c ON c.id = cl.linked_conversation_id
      WHERE cl.conversation_id = ${conversationId} AND c.user_id = ${user.id}
      ORDER BY c.updated_at DESC
    `;

    const withDocs = await this.prisma.client.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: { documents: { include: { document: true } } },
    });
    return conversationToDto({
      ...base,
      documentIds: withDocs.documents.map((d) => d.documentId),
      documentTitles: withDocs.documents.map((d) => d.document.filename),
      summary: summaryRow?.summary ?? null,
      links: linkRows,
    });
  }

  /**
   * Attach / detach explicit references to other conversations. Both ends must
   * be owned by the user, no self-links, and at most MAX_CONVERSATION_LINKS.
   * Linking is one level only — resolution never traverses `conversation_links`
   * transitively (see getLinkedContext). Raw SQL: the join table isn't in the
   * committed Prisma client.
   */
  async updateConversationLinks(
    user: User,
    conversationId: string,
    add: string[],
    remove: string[],
  ): Promise<ConversationDto> {
    await this.getOwnedConversation(user, conversationId);

    const addIds = [...new Set(add)].filter((id) => !remove.includes(id));
    if (addIds.includes(conversationId)) {
      throw new BadRequestException('A conversation cannot link to itself');
    }
    if (addIds.length > 0) {
      const owned = await this.prisma.client.conversation.findMany({
        where: { id: { in: addIds }, userId: user.id },
        select: { id: true },
      });
      if (owned.length !== addIds.length) {
        throw new NotFoundException('One or more conversations not found');
      }
    }

    await this.prisma.client.$transaction(async (tx) => {
      if (remove.length > 0) {
        await tx.$executeRaw`
          DELETE FROM conversation_links
          WHERE conversation_id = ${conversationId} AND linked_conversation_id = ANY(${remove})
        `;
      }
      for (const linkedId of addIds) {
        await tx.$executeRaw`
          INSERT INTO conversation_links (conversation_id, linked_conversation_id)
          VALUES (${conversationId}, ${linkedId})
          ON CONFLICT DO NOTHING
        `;
      }
      const countRows = await tx.$queryRaw<Array<{ count: bigint }>>`
        SELECT count(*) AS count FROM conversation_links WHERE conversation_id = ${conversationId}
      `;
      if (Number(countRows[0]?.count ?? 0) > MAX_CONVERSATION_LINKS) {
        // Rolls back the inserts above.
        throw new BadRequestException(`A conversation can link to at most ${MAX_CONVERSATION_LINKS} others`);
      }
    });

    return this.getConversationDetail(user, conversationId);
  }

  /**
   * Documents + rolling summaries reachable from `conversationId` through its
   * explicit links. ONE LEVEL ONLY: A→B exposes B's documents; A→B→C does not
   * expose C's. Every linked conversation must be owned by `user` (a link to
   * someone else's conversation contributes nothing).
   */
  async getLinkedContext(user: User, conversationId: string): Promise<LinkedConversationContext[]> {
    const rows = await this.prisma.client.$queryRaw<
      Array<{ id: string; title: string | null; summary: string | null }>
    >`
      SELECT c.id, c.title, c.summary
      FROM conversation_links cl
      JOIN conversations c ON c.id = cl.linked_conversation_id
      WHERE cl.conversation_id = ${conversationId} AND c.user_id = ${user.id}
      LIMIT ${MAX_CONVERSATION_LINKS}
    `;
    if (rows.length === 0) return [];

    const linkRows = await this.prisma.client.conversationDocument.findMany({
      where: { conversationId: { in: rows.map((r) => r.id) } },
      select: { conversationId: true, documentId: true },
    });
    const docsByConversation = new Map<string, string[]>();
    for (const { conversationId: cid, documentId } of linkRows) {
      docsByConversation.set(cid, [...(docsByConversation.get(cid) ?? []), documentId]);
    }
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      summary: r.summary,
      documentIds: docsByConversation.get(r.id) ?? [],
    }));
  }

  /**
   * The retrieval scope for a conversation with links: its own documents plus
   * every document reachable through one hop of links, and a docId -> linked
   * conversation title map for the "referenced via" label. Directly-attached
   * docs are never labelled (they're not "via" anything). Used by both
   * sendMessage (live) and listMessages (history) so a reloaded transcript
   * shows the same "via" label the live stream did.
   */
  async resolveLinkScope(
    user: User,
    conversationId: string,
    directIds: string[],
  ): Promise<{
    linked: LinkedConversationContext[];
    viaTitleByDocId: Map<string, string>;
    searchIds: string[];
  }> {
    const linked = await this.getLinkedContext(user, conversationId);
    const direct = new Set(directIds);
    const viaTitleByDocId = new Map<string, string>();
    for (const l of linked) {
      for (const docId of l.documentIds) {
        if (!direct.has(docId) && !viaTitleByDocId.has(docId)) {
          viaTitleByDocId.set(docId, l.title ?? 'linked conversation');
        }
      }
    }
    return {
      linked,
      viaTitleByDocId,
      searchIds: [...new Set([...directIds, ...viaTitleByDocId.keys()])],
    };
  }

  /**
   * Fire-and-forget rolling summary. Refreshes `Conversation.summary` once the
   * conversation reaches SUMMARY_MESSAGE_INTERVAL messages and again every
   * SUMMARY_MESSAGE_INTERVAL messages after. An optimistic claim on
   * `summary_updated_at` prevents two concurrent sends both summarizing.
   * Swallows every error — a missing summary just means a linked chat gets
   * less context, never a failed send.
   */
  async maybeRefreshConversationSummary(conversationId: string): Promise<void> {
    try {
      const total = await this.prisma.client.message.count({ where: { conversationId } });
      if (total < SUMMARY_MESSAGE_INTERVAL) return;

      const [row] = await this.prisma.client.$queryRaw<
        Array<{ summary: string | null; summaryUpdatedAt: Date | null }>
      >`SELECT summary, summary_updated_at AS "summaryUpdatedAt" FROM conversations WHERE id = ${conversationId}`;
      if (!row) return;

      // Gate on the claim timestamp alone, not on `summary` being non-null: a
      // prior attempt that claimed the slot but had its OpenAI call fail leaves
      // summary_updated_at set with summary still NULL. Requiring both here
      // would re-fire the summary call on every subsequent message until one
      // succeeds.
      if (row.summaryUpdatedAt) {
        const since = await this.prisma.client.message.count({
          where: { conversationId, createdAt: { gt: row.summaryUpdatedAt } },
        });
        if (since < SUMMARY_MESSAGE_INTERVAL) return;
      }

      // Optimistic lock: only the writer that flips summary_updated_at from its
      // observed value proceeds. `IS NOT DISTINCT FROM` handles the NULL case.
      const claimed = await this.prisma.client.$executeRaw`
        UPDATE conversations SET summary_updated_at = now()
        WHERE id = ${conversationId}
          AND summary_updated_at IS NOT DISTINCT FROM ${row.summaryUpdatedAt}
      `;
      if (claimed === 0) return;

      const recent = await this.prisma.client.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'desc' },
        take: SUMMARY_SOURCE_MESSAGES,
        select: { role: true, content: true },
      });
      const transcript = recent
        .reverse()
        .map((m) => `${m.role}: ${m.content}`)
        .join('\n');

      const res = await this.openai.getClient().chat.completions.create({
        model: CHAT_MODEL,
        temperature: 0,
        max_tokens: 220,
        messages: [
          {
            role: 'system',
            content:
              'Summarize this conversation in at most 150 words as a recap for a future related chat: the questions asked, the key facts established, and any open threads. Plain prose, no preamble.',
          },
          { role: 'user', content: transcript },
        ],
      });
      const summary = res.choices[0]?.message?.content?.trim();
      if (!summary) return;
      await this.prisma.client.$executeRaw`
        UPDATE conversations SET summary = ${summary} WHERE id = ${conversationId}
      `;
    } catch (err) {
      console.warn(`[chat] summary refresh failed for conversation ${conversationId}:`, err);
    }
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

  async saveUserMessage(conversationId: string, content: string, isFirst = false): Promise<Message> {
    const message = await this.prisma.client.message.create({
      data: { conversationId, role: 'user', content, citedChunkIds: [] },
    });
    // Touch the conversation so the chat list's "Updated <date>" reflects
    // activity, not just creation. Cosmetic — never fail a send over it (and
    // this runs before SSE headers go out, outside the controller's try/catch).
    // On the first message, also promote it to the title: the filename seed is
    // meaningless once a document has several conversations on it.
    await this.prisma.client.conversation
      .update({
        where: { id: conversationId },
        data: {
          updatedAt: new Date(),
          ...(isFirst ? { title: content.trim().replace(/\s+/g, ' ').slice(0, 80) } : {}),
        },
      })
      .catch(() => {});
    return message;
  }

  /** Cascades at the DB level to messages, conversation_documents, and
   * conversation_links (both directions). */
  async deleteConversation(user: User, conversationId: string): Promise<void> {
    await this.getOwnedConversation(user, conversationId);
    await this.prisma.client.conversation.delete({ where: { id: conversationId } });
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

  /**
   * Turn a possibly-context-dependent user message into a standalone search
   * query. Skipped (returns the message unchanged) when there's no history or
   * the message already reads as self-contained — so the common case costs no
   * extra LLM call. Only a follow-up ("what about the decoder", "how many does
   * it use?") pays for one cheap gpt-4o-mini rewrite.
   */
  async condenseQuery(history: Message[], question: string): Promise<string> {
    const q = question.trim();
    if (history.length === 0) return q;

    const referential =
      /^(it|its|it's|that|this|they|those|these|there|and|also|same|what about|how about|what of|and what|and how)\b/i;
    const wordCount = q.split(/\s+/).length;
    if (!referential.test(q) && wordCount > 5) return q;

    const recent = history
      .slice(-4)
      .map((m) => `${m.role}: ${m.content}`)
      .join('\n');
    try {
      const res = await this.openai.getClient().chat.completions.create({
        model: CHAT_MODEL,
        temperature: 0,
        max_tokens: 60,
        messages: [
          {
            role: 'system',
            content:
              "Rewrite the user's follow-up as one standalone search query that makes sense with no conversation context. Resolve pronouns and implicit references from the conversation. Output only the query.",
          },
          { role: 'user', content: `Conversation:\n${recent}\n\nFollow-up: ${q}\n\nStandalone query:` },
        ],
      });
      return res.choices[0]?.message?.content?.trim() || q;
    } catch {
      // A rewrite failure must not break the message — fall back to the raw text.
      return q;
    }
  }

  /**
   * Document-level orientation for the attached documents (title / summary /
   * page count), generated at ingestion by the worker. Injected into every
   * prompt so a question that retrieves no chunks can still be answered at a
   * high level. Raw SQL — the columns post-date the committed Prisma client;
   * the user_id filter is the tenant guard (ids already come from an owned
   * conversation).
   */
  async getDocumentContext(userId: string, documentIds: string[]): Promise<DocumentContext[]> {
    if (documentIds.length === 0) return [];
    return this.prisma.client.$queryRaw<DocumentContext[]>`
      SELECT filename, doc_title AS "docTitle", summary, keywords, page_count AS "pageCount"
      FROM documents
      WHERE user_id = ${userId} AND id = ANY(${documentIds})
      ORDER BY filename
    `;
  }

  async retrieveRelevantChunks(
    userId: string,
    documentIds: string[],
    question: string,
    topK = DEFAULT_TOP_K,
    // For docs that reached this chat via a linked conversation: docId -> that
    // conversation's title. Stamped onto the returned chunks for source
    // transparency (buildPrompt / chunksToSources). All docIds here are still
    // owned by `userId` — verified in getLinkedContext — so the RLS/user_id
    // scope below is unchanged.
    viaTitleByDocId?: Map<string, string>,
  ): Promise<RetrievedChunk[]> {
    const client = this.openai.getClient();
    const embeddingRes = await client.embeddings.create({ model: EMBEDDING_MODEL, input: question });
    const queryEmbeddingLiteral = `[${embeddingRes.data[0]!.embedding.join(',')}]`;

    // document_chunks has RLS FORCEd on for every role — app.user_id must be
    // set (transaction-local) before any SELECT below, or RLS's default-deny
    // returns zero rows regardless of the WHERE clauses. The explicit
    // dc.user_id filter stays too, as defense in depth.
    //
    // Two candidate lists over the same tenant/document scope: nearest by
    // cosine distance, and best full-text matches on the generated
    // content_tsv column. websearch_to_tsquery tolerates arbitrary user text
    // (no tsquery syntax errors). Fused below with RRF. Both carry the real
    // cosine distance so buildPrompt's low-confidence check still works on a
    // lexical-only hit.
    const [, vectorRows, lexicalRows] = await this.prisma.client.$transaction([
      this.prisma.client.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`,
      this.prisma.client.$queryRaw<RetrievedChunk[]>`
        SELECT dc.id, dc.document_id AS "documentId", d.filename AS "documentFilename",
               dc.content, dc.page_number AS "pageNumber", dc.highlight_rects AS "highlightRects",
               dc.chunk_index AS "chunkIndex",
               (dc.embedding <=> ${queryEmbeddingLiteral}::vector)::float8 AS distance
        FROM document_chunks dc
        JOIN documents d ON d.id = dc.document_id
        WHERE dc.user_id = ${userId} AND dc.document_id = ANY(${documentIds})
        ORDER BY distance
        LIMIT ${CANDIDATE_POOL}
      `,
      this.prisma.client.$queryRaw<RetrievedChunk[]>`
        SELECT dc.id, dc.document_id AS "documentId", d.filename AS "documentFilename",
               dc.content, dc.page_number AS "pageNumber", dc.highlight_rects AS "highlightRects",
               dc.chunk_index AS "chunkIndex",
               (dc.embedding <=> ${queryEmbeddingLiteral}::vector)::float8 AS distance
        FROM document_chunks dc
        JOIN documents d ON d.id = dc.document_id
        WHERE dc.user_id = ${userId} AND dc.document_id = ANY(${documentIds})
          AND dc.content_tsv @@ websearch_to_tsquery('english', ${question})
        ORDER BY ts_rank(dc.content_tsv, websearch_to_tsquery('english', ${question})) DESC
        LIMIT ${CANDIDATE_POOL}
      `,
    ]);

    // No hard distance filter — fuse and return the top-K. The caller
    // (buildPrompt) decides how much to trust them.
    const fused = reciprocalRankFusion(vectorRows, lexicalRows).slice(0, topK);
    if (!viaTitleByDocId?.size) return fused;
    return fused.map((c) => ({
      ...c,
      viaConversationTitle: viaTitleByDocId.get(c.documentId) ?? null,
    }));
  }

  buildPrompt(
    chunks: RetrievedChunk[],
    history: Message[],
    question: string,
    documents: DocumentContext[] = [],
    linkedSummaries: Array<{ title: string | null; summary: string | null }> = [],
  ): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
    const context = chunks
      .map((chunk, i) => {
        const location = chunk.pageNumber ? `, page ${chunk.pageNumber}` : '';
        const via = chunk.viaConversationTitle ? ` — via "${chunk.viaConversationTitle}"` : '';
        return `[${i + 1}] (${chunk.documentFilename}${location}${via})\n${chunk.content}`;
      })
      .join('\n\n');

    const linkedBlock = linkedSummaries
      .filter((l) => l.summary)
      .map((l) => `Earlier related discussion ("${l.title ?? 'untitled'}"): ${l.summary}`)
      .join('\n\n');

    const documentHeader = documents
      .map((d) => {
        const name = d.docTitle && d.docTitle !== d.filename ? `"${d.docTitle}" (${d.filename})` : d.filename;
        const pages = d.pageCount ? `, ${d.pageCount} pp.` : '';
        const summary = d.summary ? `\n  ${d.summary}` : '';
        const topics = d.keywords?.length ? `\n  Topics: ${d.keywords.join(', ')}` : '';
        return `- ${name}${pages}${summary}${topics}`;
      })
      .join('\n');

    // After RRF, chunks[0] is the top *fused* result, not necessarily the
    // nearest by cosine — check the closest chunk in the set instead.
    const bestDistance = chunks.length > 0 ? Math.min(...chunks.map((c) => c.distance)) : Infinity;
    const lowConfidence = chunks.length > 0 && bestDistance > LOW_CONFIDENCE_DISTANCE;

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
      ...(documentHeader
        ? [
            '- The "Documents in this conversation" list below is background orientation',
            '  only. Use it to describe what a document is about at a high level, but every',
            '  specific factual claim still requires a numbered context block and citation —',
            '  never state a specific detail that appears only in a document summary.',
          ]
        : []),
      ...(linkedBlock
        ? [
            '- An "Earlier related discussion" section may appear below: recaps of other',
            '  conversations this one references. Treat it as orientation only — the same',
            '  citation rule applies, specific claims need a numbered context block. A context',
            '  block tagged `via "<title>"` came from a document surfaced through that link.',
          ]
        : []),
      ...(lowConfidence
        ? [
            '- The context below is only weakly related to this question. If it does not',
            "  actually answer what was asked, say the documents don't appear to cover it",
            '  rather than stretching the context to fit.',
          ]
        : []),
      '',
      ...(linkedBlock ? ['Earlier related discussion:', linkedBlock, ''] : []),
      ...(documentHeader ? ['Documents in this conversation:', documentHeader, ''] : []),
      'Context:',
      context || '(no relevant context found)',
    ].join('\n');

    const trimmedHistory = history.slice(-MAX_HISTORY_MESSAGES).map((m) => ({
      role: m.role,
      // Strip inline citation markers from prior assistant turns — context
      // blocks are renumbered every message, so an old [2] in history would
      // point at a different chunk now.
      content:
        m.role === 'assistant' ? m.content.replace(/\[\d+\](?:\[\d+\])*/g, '') : m.content,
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

  /**
   * Whether retrieved chunks are worth surfacing as sources, independent of
   * whether the model actually dropped bracket citations into its answer —
   * it reliably does for claim-by-claim answers but not for whole-document
   * synthesis ("what is this about?"), which would otherwise hide sources
   * on a perfectly good, context-grounded answer. Same distance threshold
   * buildPrompt uses to decide whether to trust the context at all.
   */
  chunksAreRelevant(chunks: RetrievedChunk[]): boolean {
    return chunks.length > 0 && Math.min(...chunks.map((c) => c.distance)) <= LOW_CONFIDENCE_DISTANCE;
  }

  chunksToSources(chunks: RetrievedChunk[]): SourceSnippetDto[] {
    return chunks.map((c) => ({
      chunkId: c.id,
      documentId: c.documentId,
      documentFilename: c.documentFilename,
      pageNumber: c.pageNumber,
      snippet: c.content.slice(0, SOURCE_SNIPPET_LENGTH),
      viaConversationTitle: c.viaConversationTitle ?? null,
      highlightRects: c.highlightRects ?? null,
    }));
  }

  /**
   * Batch-resolves chunk IDs (e.g. from Message.citedChunkIds) to source
   * snippets for history display. Takes userId explicitly and filters on
   * it — this used to trust citedChunkIds blindly with zero app-layer
   * tenant check; now RLS (dc.user_id = current_setting) and this WHERE
   * clause both enforce it.
   */
  async resolveSources(
    userId: string,
    chunkIds: string[],
    viaTitleByDocId?: Map<string, string>,
  ): Promise<Map<string, SourceSnippetDto>> {
    const uniqueIds = [...new Set(chunkIds)];
    if (uniqueIds.length === 0) {
      return new Map();
    }

    const [, rows] = await this.prisma.client.$transaction([
      this.prisma.client.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`,
      this.prisma.client.$queryRaw<
        Array<{
          id: string;
          documentId: string;
          documentFilename: string;
          pageNumber: number | null;
          highlightRects: HighlightRect[] | null;
          content: string;
        }>
      >`
        SELECT dc.id, dc.document_id AS "documentId", d.filename AS "documentFilename",
               dc.page_number AS "pageNumber", dc.highlight_rects AS "highlightRects", dc.content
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
          viaConversationTitle: viaTitleByDocId?.get(r.documentId) ?? null,
          highlightRects: r.highlightRects ?? null,
        },
      ]),
    );
  }
}
