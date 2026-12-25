import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { IsArray, IsNumber, IsOptional, IsString, IsUUID, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
import { PurchaseOrderReceiptsService } from './purchase-order-receipts.service';

class ReceiptLineDto { @IsUUID() purchaseOrderLineId!: string; @IsNumber() @Min(0.0001) quantity!: number; }
class CreateDto {
  @IsUUID() legalEntityId!: string;
  @IsUUID() purchaseOrderId!: string;
  @IsString() receivedOn!: string;
  @IsOptional() @IsString() notes?: string | null;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => ReceiptLineDto) lines?: ReceiptLineDto[];
}
class CancelDto { @IsUUID() legalEntityId!: string; @IsString() reason!: string; }

@Controller('purchase-order-receipts') export class PurchaseOrderReceiptsController {
  constructor(private readonly receipts: PurchaseOrderReceiptsService) {}
  @RequirePermission('purchase.request') @Post()
  create(@Body() dto: CreateDto, @CurrentActor() actor: Actor) { return this.receipts.create(dto, actor); }
  @RequirePermission('purchase.request') @Get()
  list(@Query('legalEntityId') e?: string, @Query('purchaseOrderId') purchaseOrderId?: string) {
    return this.receipts.list(legalEntityId(e), purchaseOrderId);
  }
  @RequirePermission('purchase.request') @Get(':id')
  get(@Param('id') id: string, @Query('legalEntityId') e?: string) { return this.receipts.get(id, legalEntityId(e)); }
  @RequirePermission('purchase.request') @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: CancelDto, @CurrentActor() actor: Actor) {
    return this.receipts.cancel(id, dto.legalEntityId, dto.reason, actor);
  }
}
