import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RolesService } from './roles.service';
import { ArchiveRoleAssignmentDto, ArchiveRoleDto, CreateRoleAssignmentDto, CreateRoleDto, UpdateRoleDto } from './roles.dto';
import {CurrentActor, type Actor, RequirePermission } from '../common/actor';
import { legalEntityId, optionalUuid } from '../common/legal-entity-id';
@ApiTags('roles') @Controller() export class RolesController{
 constructor(private readonly service:RolesService){}
 @RequirePermission('roles.manage') @Get('roles') list(@Query('legalEntityId') e?:string){return this.service.list(legalEntityId(e));}
 @RequirePermission('roles.manage') @Post('roles') create(@Body() dto:CreateRoleDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @RequirePermission('roles.manage') @Patch('roles/:id') update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateRoleDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @RequirePermission('roles.manage') @Post('roles/:id/archive') archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveRoleDto,@CurrentActor() actor:Actor){return this.service.archive(id,dto.legalEntityId,dto.expectedVersion,actor);}
 @RequirePermission('roles.manage') @Get('role-assignments') assignments(@Query('legalEntityId') e?:string,@Query('actorId') actorId?:string){return this.service.listAssignments(legalEntityId(e),actorId);}
 @RequirePermission('roles.manage') @Post('role-assignments') createAssignment(@Body() dto:CreateRoleAssignmentDto,@CurrentActor() actor:Actor){return this.service.createAssignment(dto,actor);}
 @RequirePermission('roles.manage') @Post('role-assignments/:id/archive') archiveAssignment(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveRoleAssignmentDto,@CurrentActor() actor:Actor){return this.service.archiveAssignment(id,dto.legalEntityId,actor);}
 @RequirePermission('__identity__') @Get('permissions/check') check(@Query('legalEntityId') e:string|undefined,@Query('permission') permission:string,@Query('projectId') projectId:string|undefined,@Query('siteId') siteId:string|undefined,@Query('branchId') branchId:string|undefined,@Query('departmentId') departmentId:string|undefined,@CurrentActor() actor:Actor){return this.service.check(legalEntityId(e),actor,permission,optionalUuid(projectId,'projectId'),optionalUuid(siteId,'siteId'),optionalUuid(branchId,'branchId'),optionalUuid(departmentId,'departmentId'));}
}
