import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthorityService } from './authority.service';
import {
  CreateDelegationDto, CreateFinancialLimitDto, CreateSpendApprovalDto, DecideSpendApprovalDto, RevokeDelegationDto, UpdateFinancialLimitDto,
} from './authority.dto';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';

@ApiTags('authority')
@Controller('authority')
export class AuthorityController {
  constructor(private readonly service: AuthorityService) {}
  @RequirePermission('master_data.read') @Get('delegations')
  listDelegations(@Query('legalEntityId') entity?: string, @Query('toActorId') toActorId?: string) {
    return this.service.listDelegations(legalEntityId(entity), toActorId);
  }
  @RequirePermission('roles.manage') @Post('delegations')
  createDelegation(@Body() dto: CreateDelegationDto, @CurrentActor() actor: Actor) {
    return this.service.createDelegation(dto, actor);
  }
  @RequirePermission('roles.manage') @Post('delegations/:id/revoke')
  revokeDelegation(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RevokeDelegationDto, @CurrentActor() actor: Actor) {
    return this.service.revokeDelegation(id, dto.legalEntityId, actor, dto.reason);
  }
  @RequirePermission('master_data.read') @Get('financial-limits')
  listLimits(@Query('legalEntityId') entity?: string) {
    return this.service.listLimits(legalEntityId(entity));
  }
  @RequirePermission('roles.manage') @Post('financial-limits')
  createLimit(@Body() dto: CreateFinancialLimitDto, @CurrentActor() actor: Actor) {
    return this.service.createLimit(dto, actor);
  }
  @RequirePermission('roles.manage') @Patch('financial-limits/:id')
  updateLimit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFinancialLimitDto, @CurrentActor() actor: Actor) {
    return this.service.updateLimit(id, dto, actor);
  }
  @RequirePermission('master_data.read') @Get('spend-approvals')
  listSpendApprovals(@Query('legalEntityId') entity?: string, @Query('status') status?: string) {
    return this.service.listSpendApprovals(legalEntityId(entity), status);
  }
  @RequirePermission('master_data.write') @Post('spend-approvals')
  createSpendApproval(@Body() dto: CreateSpendApprovalDto, @CurrentActor() actor: Actor) {
    return this.service.createSpendRequest(dto, actor);
  }
  @RequirePermission('master_data.write') @Post('spend-approvals/:id/decision')
  decideSpendApproval(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideSpendApprovalDto, @CurrentActor() actor: Actor) {
    return this.service.decideSpendRequest(id, dto, actor);
  }
}

@Module({ controllers: [AuthorityController], providers: [AuthorityService], exports: [AuthorityService] })
export class AuthorityModule {}
