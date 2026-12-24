import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { ProjectFinancialsService } from './project-financials.service';
import { ArchiveProjectDto, CreateProjectDto, CreateSiteDto, UpdateProjectDto, UpdateSiteDto } from './projects.dto';
import { legalEntityId } from '../common/legal-entity-id';
import {CurrentActor, type Actor, RequirePermission } from '../common/actor';
import { RequireConfirmation } from '../common/confirmation';

@ApiTags('projects')
@ApiHeader({ name: 'x-actor-id', required: false })
@Controller()
export class ProjectsController {
  constructor(private readonly service: ProjectsService, private readonly financials: ProjectFinancialsService) {}
  @RequirePermission('projects.read') @Get('projects') @ApiQuery({ name: 'legalEntityId', required: true })
  projects(@Query('legalEntityId') entity?: string, @Query('search') search?: string, @Query('status') status?: string) {
    return this.service.listProjects(legalEntityId(entity), search, status);
  }
  @RequirePermission('projects.read') @Get('projects/:id') @ApiQuery({ name: 'legalEntityId', required: true })
  project(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    return this.service.getProject(id, legalEntityId(entity));
  }
  @RequirePermission('projects.read') @Get('projects/:id/financials') @ApiQuery({ name: 'legalEntityId', required: true })
  projectFinancials(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity: string | undefined,
    @Query('currency') currency: string | undefined, @CurrentActor() actor: Actor) {
    return this.financials.financials(id, legalEntityId(entity), actor, currency);
  }
  @RequirePermission('projects.write') @Post('projects')
  createProject(@Body() dto: CreateProjectDto, @CurrentActor() actor: Actor) { return this.service.createProject(dto, actor); }
  @RequirePermission('projects.write') @Patch('projects/:id')
  updateProject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProjectDto, @CurrentActor() actor: Actor) {
    return this.service.updateProject(id, dto, actor);
  }
  @RequirePermission('projects.write') @RequireConfirmation('archive') @Post('projects/:id/archive')
  archiveProject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveProjectDto, @CurrentActor() actor: Actor) {
    return this.service.archiveProject(id, dto.legalEntityId, dto.expectedVersion, actor);
  }
  @RequirePermission('projects.read') @Get('projects/:id/sites') @ApiQuery({ name: 'legalEntityId', required: true })
  sites(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    return this.service.listSites(id, legalEntityId(entity));
  }
  @RequirePermission('projects.write') @Post('projects/:id/sites')
  createSite(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateSiteDto, @CurrentActor() actor: Actor) {
    return this.service.createSite({ ...dto, projectId: id }, actor);
  }
  @RequirePermission('projects.write') @Patch('sites/:id')
  updateSite(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSiteDto, @CurrentActor() actor: Actor) {
    return this.service.updateSite(id, dto, actor);
  }
}
