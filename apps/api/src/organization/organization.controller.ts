import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OrganizationService } from './organization.service';
import { ArchiveOrganizationDto, CreateBranchDto, CreateDepartmentDto, CreateLegalEntityDto, UpdateBranchDto, UpdateDepartmentDto, UpdateLegalEntityDto } from './organization.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';
function entity(value?:string){if(!value)throw new BadRequestException('legalEntityId query parameter is required');return value;}
@ApiTags('organization') @Controller()
export class OrganizationController {
  constructor(private readonly service:OrganizationService){}
  @Get('legal-entities') legalEntities(){return this.service.listLegalEntities();}
  @Post('legal-entities') @UseGuards(WriteAccessGuard) createLegalEntity(@Body() dto:CreateLegalEntityDto,@CurrentActor() actor:Actor){return this.service.createLegalEntity(dto,actor);}
  @Patch('legal-entities/:id') @UseGuards(WriteAccessGuard) updateLegalEntity(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateLegalEntityDto,@CurrentActor() actor:Actor){return this.service.updateLegalEntity(id,dto,actor);}
  @Post('legal-entities/:id/archive') @UseGuards(WriteAccessGuard) archiveLegalEntity(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveOrganizationDto,@CurrentActor() actor:Actor){return this.service.archiveLegalEntity(id,dto.expectedVersion,actor);}
  @Get('branches') branches(@Query('legalEntityId') e?:string){return this.service.listBranches(entity(e));}
  @Post('branches') @UseGuards(WriteAccessGuard) createBranch(@Body() dto:CreateBranchDto,@CurrentActor() actor:Actor){return this.service.createBranch(dto,actor);}
  @Patch('branches/:id') @UseGuards(WriteAccessGuard) updateBranch(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateBranchDto,@CurrentActor() actor:Actor){return this.service.updateBranch(id,dto,actor);}
  @Post('branches/:id/archive') @UseGuards(WriteAccessGuard) archiveBranch(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveOrganizationDto,@CurrentActor() actor:Actor){return this.service.archiveBranch(id,entity(dto.legalEntityId),dto.expectedVersion,actor);}
  @Get('departments') departments(@Query('legalEntityId') e?:string){return this.service.listDepartments(entity(e));}
  @Post('departments') @UseGuards(WriteAccessGuard) createDepartment(@Body() dto:CreateDepartmentDto,@CurrentActor() actor:Actor){return this.service.createDepartment(dto,actor);}
  @Patch('departments/:id') @UseGuards(WriteAccessGuard) updateDepartment(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateDepartmentDto,@CurrentActor() actor:Actor){return this.service.updateDepartment(id,dto,actor);}
  @Post('departments/:id/archive') @UseGuards(WriteAccessGuard) archiveDepartment(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveOrganizationDto,@CurrentActor() actor:Actor){return this.service.archiveDepartment(id,entity(dto.legalEntityId),dto.expectedVersion,actor);}
}
