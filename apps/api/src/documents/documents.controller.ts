import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DocumentsService } from './documents.service';
import { ArchiveDocumentDto, CreateDocumentDto, CreateDocumentVersionDto, UpdateDocumentDto } from './documents.dto';
import {CurrentActor, type Actor, RequirePermission } from '../common/actor';
import { legalEntityId, optionalUuid } from '../common/legal-entity-id';
@ApiTags('documents') @Controller('documents') export class DocumentsController{
 constructor(private readonly service:DocumentsService){}
 @RequirePermission('documents.read') @Get() list(@Query('legalEntityId') e?:string,@Query('search') search='',@Query('projectId') projectId?:string,@Query('siteId') siteId?:string,@Query('partyId') partyId?:string){return this.service.list(legalEntityId(e),search,{projectId:optionalUuid(projectId,'projectId'),siteId:optionalUuid(siteId,'siteId'),partyId:optionalUuid(partyId,'partyId')});}
 @RequirePermission('documents.write') @Post() create(@Body() dto:CreateDocumentDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @RequirePermission('documents.write') @Patch(':id') update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateDocumentDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @RequirePermission('documents.write') @Post(':id/archive') archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveDocumentDto,@CurrentActor() actor:Actor){return this.service.archive(id,dto.legalEntityId,dto.expectedVersion,actor);}
 @RequirePermission('documents.read') @Get(':id/versions') versions(@Param('id',ParseUUIDPipe) id:string,@Query('legalEntityId') e?:string){return this.service.listVersions(id,legalEntityId(e));}
 @RequirePermission('documents.write') @Post(':id/versions') createVersion(@Param('id',ParseUUIDPipe) id:string,@Body() dto:CreateDocumentVersionDto,@CurrentActor() actor:Actor){return this.service.createVersion(id,dto,actor);}
}
