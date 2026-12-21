import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PartiesService } from './parties.service';
import { ArchivePartyDto, CreatePartyContactDto, CreatePartyDto, UpdatePartyContactDto, UpdatePartyDto } from './parties.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('parties') @Controller('parties') export class PartiesController{
 constructor(private readonly service:PartiesService){}
 @Get() list(@Query('legalEntityId') e?:string,@Query('search') search=''){return this.service.listParties(legalEntityId(e),search);}
 @Post() @UseGuards(WriteAccessGuard) create(@Body() dto:CreatePartyDto,@CurrentActor() actor:Actor){return this.service.createParty(dto,actor);}
 @Patch(':id') @UseGuards(WriteAccessGuard) update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdatePartyDto,@CurrentActor() actor:Actor){return this.service.updateParty(id,dto,actor);}
 @Post(':id/archive') @UseGuards(WriteAccessGuard) archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchivePartyDto,@CurrentActor() actor:Actor){return this.service.archiveParty(id,dto.legalEntityId,dto.expectedVersion,actor);}
 @Get(':id/contacts') contacts(@Param('id',ParseUUIDPipe) id:string,@Query('legalEntityId') e?:string){return this.service.listContacts(id,legalEntityId(e));}
 @Post(':id/contacts') @UseGuards(WriteAccessGuard) createContact(@Param('id',ParseUUIDPipe) id:string,@Body() dto:CreatePartyContactDto,@CurrentActor() actor:Actor){return this.service.createContact({...dto,partyId:id},actor);}
 @Patch(':id/contacts/:contactId') @UseGuards(WriteAccessGuard) updateContact(@Param('id',ParseUUIDPipe) id:string,@Param('contactId',ParseUUIDPipe) contactId:string,@Body() dto:UpdatePartyContactDto,@CurrentActor() actor:Actor){return this.service.updateContact(contactId,{...dto,partyId:id},actor);}
 @Post(':id/contacts/:contactId/archive') @UseGuards(WriteAccessGuard) archiveContact(@Param('id',ParseUUIDPipe) id:string,@Param('contactId',ParseUUIDPipe) contactId:string,@Body() dto:ArchivePartyDto,@CurrentActor() actor:Actor){return this.service.archiveContact(contactId,id,dto.legalEntityId,dto.expectedVersion,actor);}
}
