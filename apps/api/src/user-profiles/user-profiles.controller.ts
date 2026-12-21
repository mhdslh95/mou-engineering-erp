import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserProfilesService } from './user-profiles.service';
import { ArchiveUserProfileDto, CreateUserProfileDto, UpdateUserProfileDto } from './user-profiles.dto';
import {CurrentActor, type Actor, RequirePermission } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('user-profiles') @Controller('user-profiles') export class UserProfilesController{
 constructor(private readonly service:UserProfilesService){}
 @RequirePermission('roles.manage') @Get() list(@Query('legalEntityId') e?:string,@Query('search') search=''){return this.service.list(legalEntityId(e),search);}
 @RequirePermission('roles.manage') @Post() create(@Body() dto:CreateUserProfileDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @RequirePermission('roles.manage') @Patch(':id') update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateUserProfileDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @RequirePermission('roles.manage') @Post(':id/archive') archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveUserProfileDto,@CurrentActor() actor:Actor){return this.service.archive(id,dto.legalEntityId,dto.expectedVersion,actor);}
}
