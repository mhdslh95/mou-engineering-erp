import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OfflineService } from './offline.service';
import { ResolveConflictDto, SyncOfflineOperationsDto } from './offline.dto';
import { legalEntityId } from '../common/legal-entity-id';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';

@ApiTags('offline')
@Controller('offline')
export class OfflineController {
  constructor(private readonly service: OfflineService) {}

  @Post('operations')
  @UseGuards(WriteAccessGuard)
  sync(@Body() body: SyncOfflineOperationsDto, @CurrentActor() actor: Actor) {
    return this.service.sync(body.operations, actor);
  }

  @Get('conflicts')
  conflicts(@Query('legalEntityId') entity?: string, @Query('status') status?: string) {
    return this.service.listConflicts(legalEntityId(entity), status);
  }

  @Post('conflicts/:id/resolve')
  @UseGuards(WriteAccessGuard)
  resolve(@Param('id', ParseUUIDPipe) id: string, @Body() body: ResolveConflictDto, @CurrentActor() actor: Actor) {
    return this.service.resolveConflict(id, body.legalEntityId, body.resolution, actor);
  }
}
