import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OfflineService } from './offline.service';
import { CurrentActor, WriteAccessGuard, type Actor } from '../common/actor';
import type { OfflineOperationInput } from '@mou/contracts';

@ApiTags('offline')
@Controller('offline')
export class OfflineController {
  constructor(private readonly service: OfflineService) {}
  @Post('operations') @UseGuards(WriteAccessGuard)
  sync(@Body() body: { operations: OfflineOperationInput[] }, @CurrentActor() actor: Actor) {
    return this.service.sync(body.operations ?? [], actor);
  }
  @Get('conflicts') conflicts(@Query('status') status?: string) { return this.service.listConflicts(status); }
  @Post('conflicts/:id/resolve') @UseGuards(WriteAccessGuard)
  resolve(@Param('id') id: string, @Body() body: { resolution: 'keep_server' | 'apply_client' }, @CurrentActor() actor: Actor) {
    return this.service.resolveConflict(id, body.resolution, actor);
  }
}
