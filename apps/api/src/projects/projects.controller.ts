import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { ArchiveProjectDto, CreateProjectDto, CreateSiteDto, UpdateProjectDto, UpdateSiteDto } from './projects.dto';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function legalEntityId(value?: string): string {
  if (!value || !uuidPattern.test(value)) throw new BadRequestException('legalEntityId query parameter must be a UUID');
  return value;
}

@ApiTags('projects')
@ApiHeader({ name: 'x-actor-id', required: false })
@ApiHeader({ name: 'x-actor-role', required: false, description: 'admin | project_manager | viewer (temporary local actor until identity module)' })
@Controller()
export class ProjectsController {
  constructor(private readonly service: ProjectsService) {}
  @Get('legal-entities') legalEntities() { return this.service.listLegalEntities(); }
  @Get('branches') @ApiQuery({ name: 'legalEntityId', required: true })
  branches(@Query('legalEntityId') entity?: string) { return this.service.listBranches(legalEntityId(entity)); }
  @Get('projects') @ApiQuery({ name: 'legalEntityId', required: true })
  projects(@Query('legalEntityId') entity?: string, @Query('search') search?: string, @Query('status') status?: string) {
    return this.service.listProjects(legalEntityId(entity), search, status);
  }
  @Get('projects/:id') @ApiQuery({ name: 'legalEntityId', required: true })
  project(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    return this.service.getProject(id, legalEntityId(entity));
  }
  @Post('projects') @UseGuards(WriteAccessGuard)
  createProject(@Body() dto: CreateProjectDto, @CurrentActor() actor: Actor) { return this.service.createProject(dto, actor); }
  @Patch('projects/:id') @UseGuards(WriteAccessGuard)
  updateProject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProjectDto, @CurrentActor() actor: Actor) {
    return this.service.updateProject(id, dto, actor);
  }
  @Post('projects/:id/archive') @UseGuards(WriteAccessGuard)
  archiveProject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveProjectDto, @CurrentActor() actor: Actor) {
    return this.service.archiveProject(id, dto.legalEntityId, dto.expectedVersion, actor);
  }
  @Get('projects/:id/sites') @ApiQuery({ name: 'legalEntityId', required: true })
  sites(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    return this.service.listSites(id, legalEntityId(entity));
  }
  @Post('projects/:id/sites') @UseGuards(WriteAccessGuard)
  createSite(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateSiteDto, @CurrentActor() actor: Actor) {
    return this.service.createSite({ ...dto, projectId: id }, actor);
  }
  @Patch('sites/:id') @UseGuards(WriteAccessGuard)
  updateSite(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSiteDto, @CurrentActor() actor: Actor) {
    return this.service.updateSite(id, dto, actor);
  }
}
