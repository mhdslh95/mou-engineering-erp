import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PartiesService } from './parties.service';
import { SupplierStatementService } from './supplier-statement.service';
import { ArchivePartyDto, CreatePartyContactDto, CreatePartyDto, UpdatePartyContactDto, UpdatePartyDto } from './parties.dto';
import {CurrentActor, type Actor, RequirePermission } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
type Response={setHeader(name:string,value:string):void;send(body:string):void};
@ApiTags('parties') @Controller('parties') export class PartiesController{
 constructor(private readonly service:PartiesService,private readonly statement:SupplierStatementService){}
 @RequirePermission('master_data.read') @Get() list(@Query('legalEntityId') e?:string,@Query('search') search=''){return this.service.listParties(legalEntityId(e),search);}
 @RequirePermission('master_data.read') @Header('Content-Type','text/csv; charset=utf-8') @Header('Content-Disposition','attachment; filename="parties.csv"') @Get('export.csv') async exportCsv(@Query('legalEntityId') e?:string,@Query('search') search='',@CurrentActor() actor?:Actor,@Res() res?:Response){const result=await this.service.exportPartiesCsv(legalEntityId(e),search,actor as Actor);res?.setHeader('X-Total-Count',String(result.total));res?.setHeader('X-Truncated',String(result.truncated));res?.send(result.csv);}
 @RequirePermission('master_data.write') @Post() create(@Body() dto:CreatePartyDto,@CurrentActor() actor:Actor){return this.service.createParty(dto,actor);}
 @RequirePermission('master_data.write') @Patch(':id') update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdatePartyDto,@CurrentActor() actor:Actor){return this.service.updateParty(id,dto,actor);}
 @RequirePermission('master_data.write') @Post(':id/archive') archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchivePartyDto,@CurrentActor() actor:Actor){return this.service.archiveParty(id,dto.legalEntityId,dto.expectedVersion,actor);}
 @RequirePermission('master_data.read') @Get(':id/statement') supplierStatement(@Param('id',ParseUUIDPipe) id:string,@Query('legalEntityId') e:string|undefined,@Query('from') from:string|undefined,@Query('to') to:string|undefined,@CurrentActor() actor:Actor){return this.statement.statement(id,legalEntityId(e),actor,from,to);}
 @RequirePermission('master_data.read') @Get(':id/contacts') contacts(@Param('id',ParseUUIDPipe) id:string,@Query('legalEntityId') e?:string){return this.service.listContacts(id,legalEntityId(e));}
 @RequirePermission('master_data.write') @Post(':id/contacts') createContact(@Param('id',ParseUUIDPipe) id:string,@Body() dto:CreatePartyContactDto,@CurrentActor() actor:Actor){return this.service.createContact({...dto,partyId:id},actor);}
 @RequirePermission('master_data.write') @Patch(':id/contacts/:contactId') updateContact(@Param('id',ParseUUIDPipe) id:string,@Param('contactId',ParseUUIDPipe) contactId:string,@Body() dto:UpdatePartyContactDto,@CurrentActor() actor:Actor){return this.service.updateContact(contactId,{...dto,partyId:id},actor);}
 @RequirePermission('master_data.write') @Post(':id/contacts/:contactId/archive') archiveContact(@Param('id',ParseUUIDPipe) id:string,@Param('contactId',ParseUUIDPipe) contactId:string,@Body() dto:ArchivePartyDto,@CurrentActor() actor:Actor){return this.service.archiveContact(contactId,id,dto.legalEntityId,dto.expectedVersion,actor);}
}
