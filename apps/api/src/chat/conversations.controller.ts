import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { ConversationDto, MessageDto } from '@chatwithdoc/shared-types';
import type { User } from '@chatwithdoc/db';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ChatService } from './chat.service';
import { CreateConversationDto } from './dto/create-conversation.dto';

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

  @Get(':id/messages')
  listMessages(@CurrentUser() user: User, @Param('id') id: string): Promise<MessageDto[]> {
    return this.chatService.listMessages(user, id);
  }
}
