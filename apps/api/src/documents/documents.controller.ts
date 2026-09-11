import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { CreateDocumentResponse, DocumentDto, DocumentViewUrlResponse } from '@chatwithdoc/shared-types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { User } from '@chatwithdoc/db';
import { DocumentsService } from './documents.service';
import { CreateDocumentDto } from './dto/create-document.dto';

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  create(@CurrentUser() user: User, @Body() dto: CreateDocumentDto): Promise<CreateDocumentResponse> {
    return this.documentsService.create(user, dto);
  }

  @Post(':id/confirm')
  confirm(@CurrentUser() user: User, @Param('id') id: string): Promise<DocumentDto> {
    return this.documentsService.confirm(user, id);
  }

  @Post(':id/retry')
  retry(@CurrentUser() user: User, @Param('id') id: string): Promise<DocumentDto> {
    return this.documentsService.retry(user, id);
  }

  @Get()
  list(@CurrentUser() user: User): Promise<DocumentDto[]> {
    return this.documentsService.list(user);
  }

  @Get(':id')
  get(@CurrentUser() user: User, @Param('id') id: string): Promise<DocumentDto> {
    return this.documentsService.get(user, id);
  }

  @Get(':id/view-url')
  getViewUrl(@CurrentUser() user: User, @Param('id') id: string): Promise<DocumentViewUrlResponse> {
    return this.documentsService.getViewUrl(user, id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    return this.documentsService.remove(user, id);
  }
}
