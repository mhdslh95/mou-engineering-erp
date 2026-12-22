import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller';
import { DocumentsRepository } from './documents.repository';
import { DocumentsService } from './documents.service';
import { DocumentAccessController } from './document-access.controller';
import { DocumentAccessService } from './document-access.service';

@Module({
  controllers: [DocumentsController, DocumentAccessController],
  providers: [DocumentsRepository, DocumentsService, DocumentAccessService],
  exports: [DocumentsService, DocumentAccessService],
})
export class DocumentsModule {}
