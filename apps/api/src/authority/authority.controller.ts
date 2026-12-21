import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthorityService } from './authority.service';
import { ArchiveAuthorityLimitDto, CreateAuthorityDelegationDto, CreateAuthorityLimitDto, DecideAuthorityApprovalDto, RequestAuthorityApprovalDto, UpdateAuthorityLimitDto, authorityOperations } from './authority.dto';
import type { AuthorityOperation } from '@mou/contracts';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';
import { legalEntityId, optionalUuid } from '../common/legal-entity-id';

@ApiTags('authority')
@Controller()
export class AuthorityController {
  constructor(private readonly service: AuthorityService) {}

  @RequirePermission('roles.manage') @Get('authority/limits')
  limits(@Query('legalEntityId') entity?: string) { return this.service.listLimits(legalEntityId(entity)); }

  @RequirePermission('roles.manage') @Post('authority/limits')
  createLimit(@Body() dto: CreateAuthorityLimitDto, @CurrentActor() actor: Actor) { return this.service.createLimit(dto, actor); }

  @RequirePermission('roles.manage') @Patch('authority/limits/:id')
  updateLimit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAuthorityLimitDto, @CurrentActor() actor: Actor) {
    return this.service.updateLimit(id, dto, actor);
  }

  @RequirePermission('roles.manage') @Post('authority/limits/:id/archive')
  archiveLimit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveAuthorityLimitDto, @CurrentActor() actor: Actor) {
    return this.service.archiveLimit(id, dto.legalEntityId, dto.expectedVersion, actor);
  }

  @RequirePermission('roles.manage') @Get('authority/delegations')
  delegations(@Query('legalEntityId') entity?: string, @Query('delegateActorId') delegate?: string) {
    return this.service.listDelegations(legalEntityId(entity), delegate);
  }

  @RequirePermission('roles.manage') @Post('authority/delegations')
  createDelegation(@Body() dto: CreateAuthorityDelegationDto, @CurrentActor() actor: Actor) { return this.service.createDelegation(dto, actor); }

  @RequirePermission('roles.manage') @Post('authority/delegations/:id/revoke')
  revokeDelegation(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveAuthorityLimitDto, @CurrentActor() actor: Actor) {
    return this.service.revokeDelegation(id, dto.legalEntityId, actor);
  }

  @RequirePermission('roles.manage') @Get('authority/approvals')
  @ApiQuery({ name: 'status', required: false })
  approvals(@Query('legalEntityId') entity?: string, @Query('status') status?: string) {
    return this.service.listApprovals(legalEntityId(entity), status);
  }

  @RequirePermission('finance.request') @Get('authority/check')
  @ApiQuery({ name: 'operation', required: true, enum: authorityOperations })
  check(
    @Query('legalEntityId') entity: string | undefined, @Query('operation') operation?: string,
    @Query('amount') amount?: string, @Query('currency') currency?: string,
    @Query('branchId') branchId?: string, @Query('departmentId') departmentId?: string,
    @Query('projectId') projectId?: string, @Query('siteId') siteId?: string, @CurrentActor() actor?: Actor,
  ) {
    const value = Number(amount);
    if (!authorityOperations.includes(operation as AuthorityOperation)) throw new BadRequestException('operation is invalid');
    if (!Number.isFinite(value)) throw new BadRequestException('amount must be a number');
    return this.service.check(actor as Actor, {
      legalEntityId: legalEntityId(entity), operation: operation as AuthorityOperation, amount: value, currency: currency ?? '',
      branchId: optionalUuid(branchId, 'branchId') ?? null, departmentId: optionalUuid(departmentId, 'departmentId') ?? null,
      projectId: optionalUuid(projectId, 'projectId') ?? null, siteId: optionalUuid(siteId, 'siteId') ?? null,
    });
  }

  @RequirePermission('finance.request') @Post('authority/approvals')
  requestApproval(@Body() dto: RequestAuthorityApprovalDto, @CurrentActor() actor: Actor) { return this.service.requestApproval(actor, dto); }

  @RequirePermission('finance.approve') @Post('authority/approvals/:id/decision')
  decide(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideAuthorityApprovalDto, @CurrentActor() actor: Actor) {
    return this.service.decide(actor, id, dto);
  }
}
