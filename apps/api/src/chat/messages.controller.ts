import { Body, Controller, HttpException, Param, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { ChatStreamEvent } from '@chatwithdoc/shared-types';
import type { Conversation, User } from '@chatwithdoc/db';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { EntitlementsService } from '../billing/entitlements.service';
import { ChatService } from './chat.service';
import { CreateMessageDto } from './dto/create-message.dto';

function writeEvent(res: Response, event: ChatStreamEvent): void {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

@Controller('conversations')
export class MessagesController {
  constructor(
    private readonly chatService: ChatService,
    private readonly entitlements: EntitlementsService,
  ) {}

  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @Post(':id/messages')
  async sendMessage(
    @CurrentUser() user: User,
    @Param('id') conversationId: string,
    @Body() dto: CreateMessageDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    // Bypasses Nest's response pipeline (@Res()) to stream SSE over this POST
    // — Nest's @Sse() decorator only supports GET. Exception filters don't
    // apply here either, so every branch (including this setup phase, before
    // any SSE headers go out) must send its own properly-shaped response.
    let conversation: Conversation & { documentIds: string[] };
    let history;
    try {
      conversation = await this.chatService.getOwnedConversation(user, conversationId);
      // Checked before saving the user's message / starting the stream —
      // rejecting mid-stream would be worse UX and questionable to bill.
      await this.entitlements.assertCanSendMessage(user);
      history = await this.chatService.getRecentMessages(conversationId);
    } catch (err) {
      if (err instanceof HttpException) {
        res.status(err.getStatus()).json(err.getResponse());
      } else {
        res.status(500).json({ statusCode: 500, message: 'Internal server error' });
      }
      return;
    }

    await this.chatService.saveUserMessage(conversationId, dto.content, history.length === 0);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const controller = new AbortController();
    req.on('close', () => controller.abort());

    let full = '';
    try {
      // A follow-up like "how many does it use?" retrieves nothing on its own —
      // rewrite it to a standalone query using history first (no-op for
      // self-contained questions). The prompt still gets the user's real words.
      const searchQuery = await this.chatService.condenseQuery(history, dto.content);

      // One level of explicit conversation links: a linked conversation's
      // documents join the retrieval scope and its rolling summary is prepended
      // to the prompt. resolveLinkScope filters to conversations this user owns
      // and never labels a directly-attached doc as "via" a link. listMessages
      // reuses it so a reloaded transcript shows the same labels.
      const { linked, viaTitleByDocId, searchIds } = await this.chatService.resolveLinkScope(
        user,
        conversationId,
        conversation.documentIds,
      );

      const [chunks, documents] = await Promise.all([
        this.chatService.retrieveRelevantChunks(user.id, searchIds, searchQuery, undefined, viaTitleByDocId),
        this.chatService.getDocumentContext(user.id, conversation.documentIds),
      ]);
      const prompt = this.chatService.buildPrompt(chunks, history, dto.content, documents, linked);
      for await (const delta of this.chatService.streamCompletion(prompt, controller.signal)) {
        full += delta;
        writeEvent(res, { type: 'delta', content: delta });
      }
      // Surface sources when the answer cited them inline, or — since the
      // model doesn't reliably add bracket citations to whole-document
      // synthesis answers — when the retrieved chunks were relevant at all.
      // Retrieval returns 8 chunks for any message (a greeting included);
      // chunksAreRelevant is what keeps a greeting from showing a misleading
      // "Sources (8)".
      const cited = /\[\d+\]/.test(full) || this.chatService.chunksAreRelevant(chunks) ? chunks : [];
      const saved = await this.chatService.saveAssistantMessage(
        conversationId,
        full,
        cited.map((c) => c.id),
      );
      writeEvent(res, { type: 'done', messageId: saved.id, sources: this.chatService.chunksToSources(cited) });
      // Fire-and-forget: keep this conversation's rolling summary fresh for any
      // other conversation that links to it. Never blocks or fails the response.
      void this.chatService.maybeRefreshConversationSummary(conversationId);
    } catch (err) {
      console.error(`[chat] stream failed for conversation ${conversationId}:`, err);
      let savedMessageId: string | undefined;
      if (full.length > 0) {
        const saved = await this.chatService.saveAssistantMessage(conversationId, full, []);
        savedMessageId = saved.id;
      }
      // Don't forward the raw upstream error (e.g. an OpenAI SDK message) to
      // the client — log it server-side and send a generic message instead.
      writeEvent(res, {
        type: 'error',
        message: 'The response was interrupted before it finished. Please try again.',
        messageId: savedMessageId,
      });
    } finally {
      res.end();
    }
  }
}
