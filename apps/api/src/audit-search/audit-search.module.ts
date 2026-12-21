import { Module } from '@nestjs/common';
import { AuditSearchController } from './audit-search.controller';
import { AuditSearchRepository } from './audit-search.repository';
import { AuditSearchService } from './audit-search.service';
@Module({controllers:[AuditSearchController],providers:[AuditSearchRepository,AuditSearchService],exports:[AuditSearchService]}) export class AuditSearchModule{}
