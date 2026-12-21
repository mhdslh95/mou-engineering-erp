import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OfflineService } from './offline.service';
import { ResolveConflictDto, SyncOfflineOperationsDto } from './offline.dto';
import { legalEntityId } from '../common/legal-entity-id';
import {CurrentActor, type Actor, RequirePermission } from '../common/actor';

@ApiTags('offline')
@Controller('offline')
export class OfflineController {
  constructor(private readonly service: OfflineService) {}

  @RequirePermission('projects.write') @Post('operations')
 
  sync(@Body() body: SyncOfflineOperationsDto, @CurrentActor() actor: Actor) {
    return this.service.sync(body.operations, actor);
  }

  @RequirePermission('projects.read') @Get('conflicts')
  conflicts(@Query('legalEntityId') entity?: string, @Query('status') status?: string) {
    return this.service.listConflicts(legalEntityId(entity), status);
  }

  @RequirePermission('projects.write') @Post('conflicts/:id/resolve')
 
  resolve(@Param('id', ParseUUIDPipe) id: string, @Body() body: ResolveConflictDto, @CurrentActor() actor: Actor) {
    return this.service.resolveConflict(id, body.legalEntityId, body.resolution, actor);
  }
}
