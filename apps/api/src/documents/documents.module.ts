import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { IngestionQueueModule } from '../queue/ingestion-queue.module';
import { BillingModule } from '../billing/billing.module';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';

@Module({
  imports: [StorageModule, IngestionQueueModule, BillingModule],
  controllers: [DocumentsController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
