import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { CreateProjectDto, CreateSiteDto, UpdateProjectDto, UpdateSiteDto } from './projects.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';

@ApiTags('projects')
@ApiHeader({ name: 'x-actor-id', required: false })
@ApiHeader({ name: 'x-actor-role', required: false, description: 'admin | project_manager | viewer (temporary local actor until identity module)' })
@Controller()
export class ProjectsController {
  constructor(private readonly service: ProjectsService) {}
  @Get('legal-entities') legalEntities() { return this.service.listLegalEntities(); }
  @Get('branches') branches() { return this.service.listBranches(); }
  @Get('projects') projects(@Query('search') search?: string, @Query('status') status?: string) { return this.service.listProjects(search, status); }
  @Get('projects/:id') project(@Param('id') id: string) { return this.service.getProject(id); }
  @Post('projects') @UseGuards(WriteAccessGuard) createProject(@Body() dto: CreateProjectDto, @CurrentActor() actor: Actor) { return this.service.createProject(dto as never, actor); }
  @Patch('projects/:id') @UseGuards(WriteAccessGuard) updateProject(@Param('id') id: string, @Body() dto: UpdateProjectDto, @CurrentActor() actor: Actor) { return this.service.updateProject(id, dto as never, actor); }
  @Post('projects/:id/archive') @UseGuards(WriteAccessGuard) archiveProject(@Param('id') id: string, @Body() dto: { expectedVersion: number }, @CurrentActor() actor: Actor) { return this.service.archiveProject(id, dto.expectedVersion, actor); }
  @Get('projects/:id/sites') sites(@Param('id') id: string) { return this.service.listSites(id); }
  @Post('projects/:id/sites') @UseGuards(WriteAccessGuard) createSite(@Param('id') id: string, @Body() dto: CreateSiteDto, @CurrentActor() actor: Actor) { return this.service.createSite({ ...(dto as object), projectId: id } as never, actor); }
  @Patch('sites/:id') @UseGuards(WriteAccessGuard) updateSite(@Param('id') id: string, @Body() dto: UpdateSiteDto, @CurrentActor() actor: Actor) { return this.service.updateSite(id, dto as never, actor); }
}
