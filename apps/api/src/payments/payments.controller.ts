import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { IsNumber, IsOptional, IsString, IsUUID, Length, Min, MinLength } from 'class-validator';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';
import { PaymentsService } from './payments.service';
class CreateDto {
  @IsUUID() legalEntityId!: string;
  @IsUUID() purchaseOrderId!: string;
  @IsNumber() @Min(0.01) amount!: number;
  @IsString() @Length(3, 3) currency!: string;
  @IsString() @Length(10, 10) paidOn!: string;
  @IsString() @MinLength(2) method!: string;
  @IsOptional() @IsString() reference?: string | null;
}
class VoidDto { @IsUUID() legalEntityId!: string; @IsString() @MinLength(3) reason!: string; }
@Controller('payments') export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}
  @RequirePermission('finance.request') @Post()
  create(@Body() dto: CreateDto, @CurrentActor() actor: Actor) { return this.payments.create(dto, actor); }
  @RequirePermission('finance.request') @Get()
  list(@Query('legalEntityId') legalEntityId: string, @Query('purchaseOrderId') purchaseOrderId?: string) {
    return this.payments.list(legalEntityId, purchaseOrderId);
  }
  @RequirePermission('finance.request') @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') legalEntityId: string) {
    const payment = await this.payments.get(id, legalEntityId);
    if (!payment) throw new NotFoundException('Payment not found for legal entity');
    return payment;
  }
  @RequirePermission('finance.approve') @Post(':id/void')
  void(@Param('id', ParseUUIDPipe) id: string, @Body() dto: VoidDto, @CurrentActor() actor: Actor) {
    return this.payments.void(id, dto.legalEntityId, dto.reason, actor);
  }
}
