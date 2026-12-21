import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';
import { ArchiveCatalogItemDto, CreateCatalogItemDto, UpdateCatalogItemDto } from './catalog.dto';
import {CurrentActor, type Actor, RequirePermission } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
type Response={setHeader(name:string,value:string):void;send(body:string):void};
@ApiTags('catalog') @Controller('catalog-items') export class CatalogController{
 constructor(private readonly service:CatalogService){}
 @RequirePermission('master_data.read') @Get() list(@Query('legalEntityId') e?:string,@Query('itemType') itemType?:string,@Query('search') search=''){return this.service.list(legalEntityId(e),itemType,search);}
 @RequirePermission('master_data.read') @Header('Content-Type','text/csv; charset=utf-8') @Header('Content-Disposition','attachment; filename="catalog-items.csv"') @Get('export.csv') async exportCsv(@Query('legalEntityId') e?:string,@Query('itemType') itemType?:string,@Query('search') search='',@CurrentActor() actor?:Actor,@Res() res?:Response){const result=await this.service.exportCsv(legalEntityId(e),itemType,search,actor as Actor);res?.setHeader('X-Total-Count',String(result.total));res?.setHeader('X-Truncated',String(result.truncated));res?.send(result.csv);}
 @RequirePermission('master_data.write') @Post() create(@Body() dto:CreateCatalogItemDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @RequirePermission('master_data.write') @Patch(':id') update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateCatalogItemDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @RequirePermission('master_data.write') @Post(':id/archive') archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveCatalogItemDto,@CurrentActor() actor:Actor){return this.service.archive(id,dto.legalEntityId,dto.expectedVersion,actor);}
}
