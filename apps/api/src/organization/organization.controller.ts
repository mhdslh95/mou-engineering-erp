import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OrganizationService } from './organization.service';
import { IsBoolean } from 'class-validator';
class SelfApprovalDto { @IsBoolean() allowSelfApproval!: boolean; }
import { ArchiveOrganizationDto, CreateBranchDto, CreateDepartmentDto, CreateLegalEntityDto, UpdateBranchDto, UpdateDepartmentDto, UpdateLegalEntityDto } from './organization.dto';
import {CurrentActor, type Actor, RequirePermission } from '../common/actor';
import { legalEntityId as entity } from '../common/legal-entity-id';
@ApiTags('organization') @Controller()
export class OrganizationController {
  constructor(private readonly service:OrganizationService){}
  @RequirePermission('master_data.read') @Get('legal-entities') legalEntities(){return this.service.listLegalEntities();}
  @RequirePermission('master_data.write') @Post('legal-entities') createLegalEntity(@Body() dto:CreateLegalEntityDto,@CurrentActor() actor:Actor){return this.service.createLegalEntity(dto,actor);}
  @RequirePermission('master_data.write') @Patch('legal-entities/:id') updateLegalEntity(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateLegalEntityDto,@CurrentActor() actor:Actor){return this.service.updateLegalEntity(id,dto,actor);}
  @RequirePermission('roles.manage') @Get('legal-entities/:id/settings') selfApproval(@Param('id',ParseUUIDPipe) id:string){return this.service.getSelfApproval(id);}
  @RequirePermission('roles.manage') @Patch('legal-entities/:id/settings') setSelfApproval(@Param('id',ParseUUIDPipe) id:string,@Body() dto:SelfApprovalDto,@CurrentActor() actor:Actor){return this.service.setSelfApproval(id,dto.allowSelfApproval,actor);}
  @RequirePermission('master_data.write') @Post('legal-entities/:id/archive') archiveLegalEntity(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveOrganizationDto,@CurrentActor() actor:Actor){return this.service.archiveLegalEntity(id,dto.expectedVersion,actor);}
  @RequirePermission('master_data.read') @Get('branches') branches(@Query('legalEntityId') e?:string){return this.service.listBranches(entity(e));}
  @RequirePermission('master_data.write') @Post('branches') createBranch(@Body() dto:CreateBranchDto,@CurrentActor() actor:Actor){return this.service.createBranch(dto,actor);}
  @RequirePermission('master_data.write') @Patch('branches/:id') updateBranch(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateBranchDto,@CurrentActor() actor:Actor){return this.service.updateBranch(id,dto,actor);}
  @RequirePermission('master_data.write') @Post('branches/:id/archive') archiveBranch(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveOrganizationDto,@CurrentActor() actor:Actor){return this.service.archiveBranch(id,entity(dto.legalEntityId),dto.expectedVersion,actor);}
  @RequirePermission('master_data.read') @Get('departments') departments(@Query('legalEntityId') e?:string){return this.service.listDepartments(entity(e));}
  @RequirePermission('master_data.write') @Post('departments') createDepartment(@Body() dto:CreateDepartmentDto,@CurrentActor() actor:Actor){return this.service.createDepartment(dto,actor);}
  @RequirePermission('master_data.write') @Patch('departments/:id') updateDepartment(@Param('id',ParseUUIDPipe) id:string,@Body() dto:UpdateDepartmentDto,@CurrentActor() actor:Actor){return this.service.updateDepartment(id,dto,actor);}
  @RequirePermission('master_data.write') @Post('departments/:id/archive') archiveDepartment(@Param('id',ParseUUIDPipe) id:string,@Body() dto:ArchiveOrganizationDto,@CurrentActor() actor:Actor){return this.service.archiveDepartment(id,entity(dto.legalEntityId),dto.expectedVersion,actor);}
}
