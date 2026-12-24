import { Module } from '@nestjs/common';
import { PurchaseRequestsController } from './purchase-requests.controller';
import { PurchaseRequestsService } from './purchase-requests.service';
import { AuthorityModule } from '../authority/authority.module';
import { WorkflowModule } from '../workflow/workflow.module';
import { NumberingRepository } from '../numbering/numbering.repository';

@Module({
  imports: [AuthorityModule, WorkflowModule],
  controllers: [PurchaseRequestsController],
  providers: [PurchaseRequestsService, NumberingRepository],
})
export class PurchaseRequestsModule {}
