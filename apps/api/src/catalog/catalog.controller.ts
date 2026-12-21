import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';
import { ArchiveCatalogItemDto, CreateCatalogItemDto, UpdateCatalogItemDto } from './catalog.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('catalog') @Controller('catalog-items') export class CatalogController{
 constructor(private readonly service:CatalogService){}
 @Get() list(@Query('legalEntityId') e?:string,@Query('itemType') itemType?:string,@Query('search') search=''){return this.service.list(legalEntityId(e),itemType,search);}
 @Post() @UseGuards(WriteAccessGuard) create(@Body() dto:CreateCatalogItemDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @Patch(':id') @UseGuards(WriteAccessGuard) update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateCatalogItemDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @Post(':id/archive') @UseGuards(WriteAccessGuard) archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveCatalogItemDto,@CurrentActor() actor:Actor){return this.service.archive(id,dto.legalEntityId,dto.expectedVersion,actor);}
}
