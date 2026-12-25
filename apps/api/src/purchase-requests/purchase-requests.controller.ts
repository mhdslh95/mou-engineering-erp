import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { PurchaseRequestsService } from './purchase-requests.service';
import { CreatePurchaseRequestDto, PurchaseRequestActionDto } from './purchase-requests.dto';
import { IsString, IsUUID, Length } from 'class-validator';
class WithdrawDto { @IsUUID() legalEntityId!: string; @IsString() @Length(3, 500) reason!: string; }
import { legalEntityId } from '../common/legal-entity-id';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';

@ApiTags('purchase-requests')
@Controller('purchase-requests')
export class PurchaseRequestsController {
  constructor(private readonly service: PurchaseRequestsService) {}

  @RequirePermission('purchase.request') @Post()
  create(@Body() dto: CreatePurchaseRequestDto, @CurrentActor() actor: Actor) {
    return this.service.create(dto, actor);
  }
  @RequirePermission('purchase.request') @Get() @ApiQuery({ name: 'legalEntityId', required: true })
  list(@Query('legalEntityId') entity?: string, @Query('status') status?: string) {
    return this.service.list(legalEntityId(entity), status);
  }
  @RequirePermission('purchase.request') @Get(':id') @ApiQuery({ name: 'legalEntityId', required: true })
  async get(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') entity?: string) {
    const request = await this.service.get(id, legalEntityId(entity));
    if (!request) throw new NotFoundException('Purchase request not found for legal entity');
    return request;
  }
  @RequirePermission('purchase.request') @Post(':id/submit')
  submit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PurchaseRequestActionDto, @CurrentActor() actor: Actor) {
    return this.service.submit(id, dto.legalEntityId, actor);
  }
  @RequirePermission('purchase.request') @Post(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PurchaseRequestActionDto, @CurrentActor() actor: Actor) {
    return this.service.cancel(id, dto.legalEntityId, actor);
  }
  @RequirePermission('purchase.request') @Post(':id/withdraw')
  withdraw(@Param('id', ParseUUIDPipe) id: string, @Body() dto: WithdrawDto, @CurrentActor() actor: Actor) {
    return this.service.withdraw(id, dto.legalEntityId, dto.reason, actor);
  }
}
