import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApprovalWorkflowService } from './approval.service';
import { CreateWorkflowDto, StartWorkflowDto, WorkflowDecisionDto } from './approval.dto';
import { legalEntityId } from '../common/legal-entity-id';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';
import { RequireConfirmation } from '../common/confirmation';

@ApiTags('workflow-approvals')
@Controller()
export class ApprovalWorkflowController {
  constructor(private readonly service: ApprovalWorkflowService) {}

  @RequirePermission('tasks.read') @Get('workflows') @ApiQuery({ name: 'legalEntityId', required: true })
  list(@Query('legalEntityId') entity?: string) {
    return this.service.listDefinitions(legalEntityId(entity));
  }
  @RequirePermission('tasks.read') @Get('workflows/:id') @ApiQuery({ name: 'legalEntityId', required: true })
  get(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    return this.service.getDefinition(id, legalEntityId(entity));
  }
  @RequirePermission('roles.manage') @Post('workflows')
  create(@Body() dto: CreateWorkflowDto, @CurrentActor() actor: Actor) {
    return this.service.createDefinition(dto, actor);
  }

  @RequirePermission('tasks.read') @Get('workflow-instances') @ApiQuery({ name: 'legalEntityId', required: true })
  instances(@Query('legalEntityId') entity?: string, @Query('status') status?: string) {
    return this.service.listInstances(legalEntityId(entity), status);
  }
  @RequirePermission('tasks.read') @Get('workflow-instances/:id') @ApiQuery({ name: 'legalEntityId', required: true })
  instance(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    return this.service.getInstance(id, legalEntityId(entity));
  }
  @RequirePermission('finance.request') @Post('workflow-instances')
  start(@Body() dto: StartWorkflowDto, @CurrentActor() actor: Actor) {
    return this.service.start(dto, actor);
  }
  @RequirePermission('finance.approve') @Get('approvals/inbox') @ApiQuery({ name: 'legalEntityId', required: true })
  inbox(@Query('legalEntityId') entity: string | undefined, @CurrentActor() actor: Actor) {
    return this.service.inbox(legalEntityId(entity), actor);
  }
  @RequirePermission('finance.approve') @RequireConfirmation('approve') @Post('workflow-instances/:id/decisions')
  decide(@Param('id', ParseUUIDPipe) id: string, @Body() dto: WorkflowDecisionDto, @CurrentActor() actor: Actor) {
    return this.service.decide(id, dto, actor);
  }
}
