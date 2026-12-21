import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { NumberingService } from './numbering.service';
import { ArchiveNumberingRuleDto, CreateNumberingRuleDto, GenerateNumberDto, UpdateNumberingRuleDto } from './numbering.dto';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('numbering-rules') @Controller('numbering-rules') export class NumberingController{
 constructor(private readonly service:NumberingService){}
 @RequirePermission('master_data.read') @Get() list(@Query('legalEntityId') e?:string){return this.service.list(legalEntityId(e));}
 @RequirePermission('master_data.write') @Post() create(@Body() dto:CreateNumberingRuleDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @RequirePermission('master_data.write') @Patch(':id') update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateNumberingRuleDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @RequirePermission('master_data.write') @Post(':id/archive') archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveNumberingRuleDto,@CurrentActor() actor:Actor){return this.service.archive(id,dto.legalEntityId,dto.expectedVersion,actor);}
 @RequirePermission('master_data.write') @Post(':id/generate') generate(@Param('id',ParseUUIDPipe) id:string,@Body() dto:GenerateNumberDto,@CurrentActor() actor:Actor){return this.service.generate(id,dto.legalEntityId,actor);}
}
