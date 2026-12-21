import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PartiesService } from './parties.service';
import { ArchivePartyDto, CreatePartyContactDto, CreatePartyDto, UpdatePartyContactDto, UpdatePartyDto } from './parties.dto';
import {CurrentActor, type Actor, RequirePermission } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('parties') @Controller('parties') export class PartiesController{
 constructor(private readonly service:PartiesService){}
 @RequirePermission('master_data.read') @Get() list(@Query('legalEntityId') e?:string,@Query('search') search=''){return this.service.listParties(legalEntityId(e),search);}
 @RequirePermission('master_data.write') @Post() create(@Body() dto:CreatePartyDto,@CurrentActor() actor:Actor){return this.service.createParty(dto,actor);}
 @RequirePermission('master_data.write') @Patch(':id') update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdatePartyDto,@CurrentActor() actor:Actor){return this.service.updateParty(id,dto,actor);}
 @RequirePermission('master_data.write') @Post(':id/archive') archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchivePartyDto,@CurrentActor() actor:Actor){return this.service.archiveParty(id,dto.legalEntityId,dto.expectedVersion,actor);}
 @RequirePermission('master_data.read') @Get(':id/contacts') contacts(@Param('id',ParseUUIDPipe) id:string,@Query('legalEntityId') e?:string){return this.service.listContacts(id,legalEntityId(e));}
 @RequirePermission('master_data.write') @Post(':id/contacts') createContact(@Param('id',ParseUUIDPipe) id:string,@Body() dto:CreatePartyContactDto,@CurrentActor() actor:Actor){return this.service.createContact({...dto,partyId:id},actor);}
 @RequirePermission('master_data.write') @Patch(':id/contacts/:contactId') updateContact(@Param('id',ParseUUIDPipe) id:string,@Param('contactId',ParseUUIDPipe) contactId:string,@Body() dto:UpdatePartyContactDto,@CurrentActor() actor:Actor){return this.service.updateContact(contactId,{...dto,partyId:id},actor);}
 @RequirePermission('master_data.write') @Post(':id/contacts/:contactId/archive') archiveContact(@Param('id',ParseUUIDPipe) id:string,@Param('contactId',ParseUUIDPipe) contactId:string,@Body() dto:ArchivePartyDto,@CurrentActor() actor:Actor){return this.service.archiveContact(contactId,id,dto.legalEntityId,dto.expectedVersion,actor);}
}
