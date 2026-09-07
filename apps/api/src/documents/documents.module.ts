import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { IngestionQueueModule } from '../queue/ingestion-queue.module';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';

@Module({
  imports: [StorageModule, IngestionQueueModule],
  controllers: [DocumentsController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
