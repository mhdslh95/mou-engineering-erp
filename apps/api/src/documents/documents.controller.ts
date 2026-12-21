import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DocumentsService } from './documents.service';
import { ArchiveDocumentDto, CreateDocumentDto, CreateDocumentVersionDto, UpdateDocumentDto } from './documents.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('documents') @Controller('documents') export class DocumentsController{
 constructor(private readonly service:DocumentsService){}
 @Get() list(@Query('legalEntityId') e?:string,@Query('search') search=''){return this.service.list(legalEntityId(e),search);}
 @Post() @UseGuards(WriteAccessGuard) create(@Body() dto:CreateDocumentDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @Patch(':id') @UseGuards(WriteAccessGuard) update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateDocumentDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @Post(':id/archive') @UseGuards(WriteAccessGuard) archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveDocumentDto,@CurrentActor() actor:Actor){return this.service.archive(id,dto.legalEntityId,dto.expectedVersion,actor);}
 @Get(':id/versions') versions(@Param('id',ParseUUIDPipe) id:string,@Query('legalEntityId') e?:string){return this.service.listVersions(id,legalEntityId(e));}
 @Post(':id/versions') @UseGuards(WriteAccessGuard) createVersion(@Param('id',ParseUUIDPipe) id:string,@Body() dto:CreateDocumentVersionDto,@CurrentActor() actor:Actor){return this.service.createVersion(id,dto,actor);}
}
