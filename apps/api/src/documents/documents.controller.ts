import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { maxUploadBytes } from '../storage/storage.adapter';
interface UploadedFileLike { originalname: string; mimetype: string; buffer: Buffer; size: number; }
interface ResponseLike { setHeader(name: string, value: string): void; }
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
 // legalEntityId travels as a query parameter so the permission guard can
 // scope the request before the multipart body is parsed.
 @RequirePermission('documents.write') @Post(':id/versions/upload')
 @UseInterceptors(FileInterceptor('file',{limits:{fileSize:maxUploadBytes()}}))
 uploadVersion(@Param('id',ParseUUIDPipe) id:string,@Query('legalEntityId') e:string,@UploadedFile() file:UploadedFileLike,@CurrentActor() actor:Actor){return this.service.uploadVersion(id,legalEntityId(e),file,actor);}
 @RequirePermission('documents.read') @Get(':id/versions/:versionId/download')
 async downloadVersion(@Param('id',ParseUUIDPipe) id:string,@Param('versionId',ParseUUIDPipe) versionId:string,@Query('legalEntityId') e:string,@Res({passthrough:true}) res:ResponseLike){
  const {version,stream}=await this.service.downloadVersion(id,versionId,legalEntityId(e));
  res.setHeader('Content-Type',version.mimeType);
  res.setHeader('Content-Length',String(version.sizeBytes));
  res.setHeader('Content-Disposition',`attachment; filename*=UTF-8''${encodeURIComponent(version.fileName)}`);
  return new StreamableFile(stream);
 }
 @RequirePermission('documents.write') @Delete(':id/versions/:versionId')
 deleteVersion(@Param('id',ParseUUIDPipe) id:string,@Param('versionId',ParseUUIDPipe) versionId:string,@Query('legalEntityId') e:string,@CurrentActor() actor:Actor){return this.service.deleteVersion(id,versionId,legalEntityId(e),actor);}
}
