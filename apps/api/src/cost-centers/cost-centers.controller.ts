import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CostCentersService } from './cost-centers.service';
import { ArchiveCostCenterDto, CreateCostCenterDto, UpdateCostCenterDto } from './cost-centers.dto';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('cost-centers') @Controller('cost-centers') export class CostCentersController{
 constructor(private readonly service:CostCentersService){}
 @RequirePermission('master_data.read') @Get() list(@Query('legalEntityId') e?:string,@Query('search') search=''){return this.service.list(legalEntityId(e),search);}
 @RequirePermission('master_data.write') @Post() create(@Body() dto:CreateCostCenterDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @RequirePermission('master_data.write') @Patch(':id') update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateCostCenterDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @RequirePermission('master_data.write') @Post(':id/archive') archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveCostCenterDto,@CurrentActor() actor:Actor){return this.service.archive(id,dto.legalEntityId,dto.expectedVersion,actor);}
}
