import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { EmployeesService } from './employees.service';
import { ArchiveEmployeeDto, CreateEmployeeDto, UpdateEmployeeDto } from './employees.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
@ApiTags('employees') @Controller('employees') export class EmployeesController{
 constructor(private readonly service:EmployeesService){}
 @Get() list(@Query('legalEntityId') e?:string,@Query('search') search=''){return this.service.list(legalEntityId(e),search);}
 @Post() @UseGuards(WriteAccessGuard) create(@Body() dto:CreateEmployeeDto,@CurrentActor() actor:Actor){return this.service.create(dto,actor);}
 @Patch(':id') @UseGuards(WriteAccessGuard) update(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateEmployeeDto,@CurrentActor() actor:Actor){return this.service.update(id,dto,actor);}
 @Post(':id/archive') @UseGuards(WriteAccessGuard) archive(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveEmployeeDto,@CurrentActor() actor:Actor){return this.service.archive(id,dto.legalEntityId,dto.expectedVersion,actor);}
}
