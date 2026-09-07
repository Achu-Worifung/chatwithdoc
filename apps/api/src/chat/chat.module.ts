import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { ConversationsController } from './conversations.controller';
import { MessagesController } from './messages.controller';
import { ChatService } from './chat.service';
import { OpenaiService } from './openai.service';

@Module({
  imports: [DocumentsModule],
  controllers: [ConversationsController, MessagesController],
  providers: [ChatService, OpenaiService],
})
export class ChatModule {}
