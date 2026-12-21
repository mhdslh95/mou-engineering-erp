import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserProfilesService } from './user-profiles.service';
import { ArchiveUserProfileDto, CreateUserProfileDto, UpdateUserProfileDto } from './user-profiles.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('user-profiles') @Controller('user-profiles') export class UserProfilesController{
 constructor(private readonly service:UserProfilesService){}
 @Get() list(@Query('legalEntityId') e?:string,@Query('search') search=''){return this.service.list(legalEntityId(e),search);}
 @Post() @UseGuards(WriteAccessGuard) create(@Body() dto:CreateUserProfileDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @Patch(':id') @UseGuards(WriteAccessGuard) update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateUserProfileDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @Post(':id/archive') @UseGuards(WriteAccessGuard) archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveUserProfileDto,@CurrentActor() actor:Actor){return this.service.archive(id,dto.legalEntityId,dto.expectedVersion,actor);}
}
