import { Module } from '@nestjs/common';
import { WorkflowController } from './workflow.controller';
import { WorkflowRepository } from './workflow.repository';
import { WorkflowService } from './workflow.service';
import { ApprovalWorkflowController } from './approval.controller';
import { ApprovalWorkflowService } from './approval.service';

@Module({
  controllers: [WorkflowController, ApprovalWorkflowController],
  providers: [WorkflowRepository, WorkflowService, ApprovalWorkflowService],
  exports: [WorkflowService, ApprovalWorkflowService],
})
export class WorkflowModule {}
