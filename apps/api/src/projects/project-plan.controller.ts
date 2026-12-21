import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { ProjectPlanService } from './project-plan.service';
import { CreateParticipantDto, CreatePhaseDto, UpdateParticipantDto, UpdatePhaseDto } from './project-plan.dto';
import { legalEntityId } from '../common/legal-entity-id';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';

@ApiTags('project-plan')
@Controller()
export class ProjectPlanController {
  constructor(private readonly service: ProjectPlanService) {}

  @RequirePermission('projects.read') @Get('projects/:id/dashboard') @ApiQuery({ name: 'legalEntityId', required: true })
  dashboard(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    return this.service.dashboard(id, legalEntityId(entity));
  }

  @RequirePermission('projects.read') @Get('projects/:id/participants') @ApiQuery({ name: 'legalEntityId', required: true })
  participants(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    return this.service.listParticipants(id, legalEntityId(entity));
  }
  @RequirePermission('projects.write') @Post('projects/:id/participants')
  addParticipant(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateParticipantDto, @CurrentActor() actor: Actor) {
    return this.service.createParticipant(id, dto, actor);
  }
  @RequirePermission('projects.write') @Patch('project-participants/:id')
  updateParticipant(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateParticipantDto, @CurrentActor() actor: Actor) {
    return this.service.updateParticipant(id, dto, actor);
  }

  @RequirePermission('projects.read') @Get('projects/:id/phases') @ApiQuery({ name: 'legalEntityId', required: true })
  phases(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    return this.service.listPhases(id, legalEntityId(entity));
  }
  @RequirePermission('projects.write') @Post('projects/:id/phases')
  addPhase(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreatePhaseDto, @CurrentActor() actor: Actor) {
    return this.service.createPhase(id, dto, actor);
  }
  @RequirePermission('projects.write') @Patch('project-phases/:id')
  updatePhase(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePhaseDto, @CurrentActor() actor: Actor) {
    return this.service.updatePhase(id, dto, actor);
  }
}
