import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { IsArray, IsNumber, IsOptional, IsString, IsUUID, Length, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer' from 'class-validator';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';
import { PurchaseOrdersService } from './purchase-orders.service';
class LineDto {
  @IsString() @Length(1, 500) description!: string;
  @IsNumber() @Min(0.0001) quantity!: number;
  @IsNumber() @Min(0) unitPrice!: number;
  @IsOptional() @IsUUID() unitId?: string | null;
  @IsOptional() @IsUUID() catalogItemId?: string | null;
}
class CreateDto {
  @IsUUID() legalEntityId!: string;
  @IsUUID() purchaseRequestId!: string;
  @IsUUID() supplierPartyId!: string;
  @IsString() @Length(3, 3) currency!: string;
  @IsNumber() @Min(0.01) total!: number;
  @IsOptional() @IsString() notes?: string | null;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => LineDto) lines?: LineDto[];
}
class LinesDto { @IsUUID() legalEntityId!: string; @IsArray() @ValidateNested({ each: true }) @Type(() => LineDto) lines!: LineDto[]; }
class EntityDto { @IsUUID() legalEntityId!: string; }
@Controller('purchase-orders')
export class PurchaseOrdersController {
  constructor(private readonly orders: PurchaseOrdersService) {}
  @RequirePermission('purchase.request') @Post() create(@Body() dto: CreateDto, @CurrentActor() actor: Actor) { return this.orders.create(dto, actor); }
  @RequirePermission('purchase.request') @Get() list(@Query('legalEntityId') legalEntityId: string, @Query('status') status?: string) { return this.orders.list(legalEntityId, status); }
  @RequirePermission('purchase.request') @Get(':id') get(@Param('id') id: string, @Query('legalEntityId') legalEntityId: string) { return this.orders.get(id, legalEntityId); }
  @RequirePermission('purchase.request') @Patch(':id/lines') replaceLines(@Param('id') id: string, @Body() dto: LinesDto, @CurrentActor() actor: Actor) { return this.orders.replaceLines(id, dto.legalEntityId, dto.lines, actor); }
  @RequirePermission('purchase.request') @Post(':id/issue') issue(@Param('id') id: string, @Body() dto: EntityDto, @CurrentActor() actor: Actor) { return this.orders.issue(id, dto.legalEntityId, actor); }
  @RequirePermission('purchase.request') @Post(':id/cancel') cancel(@Param('id') id: string, @Body() dto: EntityDto, @CurrentActor() actor: Actor) { return this.orders.cancel(id, dto.legalEntityId, actor); }
}
