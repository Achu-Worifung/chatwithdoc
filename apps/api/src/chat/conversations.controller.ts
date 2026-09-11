import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import type { ConversationDto, MessageDto } from '@chatwithdoc/shared-types';
import type { User } from '@chatwithdoc/db';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ChatService } from './chat.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { UpdateConversationDocumentsDto } from './dto/update-conversation-documents.dto';
import { UpdateConversationLinksDto } from './dto/update-conversation-links.dto';

@Controller('conversations')
export class ConversationsController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  create(@CurrentUser() user: User, @Body() dto: CreateConversationDto): Promise<ConversationDto> {
    return this.chatService.createConversation(user, dto.documentIds);
  }

  @Get()
  list(@CurrentUser() user: User): Promise<ConversationDto[]> {
    return this.chatService.listConversations(user);
  }

  @Get(':id')
  get(@CurrentUser() user: User, @Param('id') id: string): Promise<ConversationDto> {
    return this.chatService.getConversationDetail(user, id);
  }

  @Get(':id/messages')
  listMessages(@CurrentUser() user: User, @Param('id') id: string): Promise<MessageDto[]> {
    return this.chatService.listMessages(user, id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    return this.chatService.deleteConversation(user, id);
  }

  @Patch(':id/documents')
  updateDocuments(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateConversationDocumentsDto,
  ): Promise<ConversationDto> {
    return this.chatService.updateConversationDocuments(user, id, dto.add ?? [], dto.remove ?? []);
  }

  @Patch(':id/links')
  updateLinks(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateConversationLinksDto,
  ): Promise<ConversationDto> {
    return this.chatService.updateConversationLinks(user, id, dto.add ?? [], dto.remove ?? []);
  }
}
