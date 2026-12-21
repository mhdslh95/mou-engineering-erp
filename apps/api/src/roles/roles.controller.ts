import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RolesService } from './roles.service';
import { ArchiveRoleAssignmentDto, ArchiveRoleDto, CreateRoleAssignmentDto, CreateRoleDto, UpdateRoleDto } from './roles.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';
import { legalEntityId, optionalUuid } from '../common/legal-entity-id';
@ApiTags('roles') @Controller() export class RolesController{
 constructor(private readonly service:RolesService){}
 @Get('roles') list(@Query('legalEntityId') e?:string){return this.service.list(legalEntityId(e));}
 @Post('roles') @UseGuards(WriteAccessGuard) create(@Body() dto:CreateRoleDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @Patch('roles/:id') @UseGuards(WriteAccessGuard) update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateRoleDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @Post('roles/:id/archive') @UseGuards(WriteAccessGuard) archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveRoleDto,@CurrentActor() actor:Actor){return this.service.archive(id,dto.legalEntityId,dto.expectedVersion,actor);}
 @Get('role-assignments') assignments(@Query('legalEntityId') e?:string,@Query('actorId') actorId?:string){return this.service.listAssignments(legalEntityId(e),actorId);}
 @Post('role-assignments') @UseGuards(WriteAccessGuard) createAssignment(@Body() dto:CreateRoleAssignmentDto,@CurrentActor() actor:Actor){return this.service.createAssignment(dto,actor);}
 @Post('role-assignments/:id/archive') @UseGuards(WriteAccessGuard) archiveAssignment(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveRoleAssignmentDto,@CurrentActor() actor:Actor){return this.service.archiveAssignment(id,dto.legalEntityId,actor);}
 @Get('permissions/check') check(@Query('legalEntityId') e:string|undefined,@Query('permission') permission:string,@Query('projectId') projectId:string|undefined,@Query('siteId') siteId:string|undefined,@CurrentActor() actor:Actor){return this.service.check(legalEntityId(e),actor,permission,optionalUuid(projectId,'projectId'),optionalUuid(siteId,'siteId'));}
}
