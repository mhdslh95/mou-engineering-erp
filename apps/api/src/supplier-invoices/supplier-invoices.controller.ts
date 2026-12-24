import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { IsNumber, IsOptional, IsString, IsUUID, Length, Min, MinLength } from 'class-validator';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';
import { SupplierInvoicesService } from './supplier-invoices.service';
class CreateDto {
  @IsUUID() legalEntityId!: string;
  @IsUUID() purchaseOrderId!: string;
  @IsString() @MinLength(1) supplierInvoiceNumber!: string;
  @IsString() @Length(10, 10) invoiceDate!: string;
  @IsOptional() @IsString() @Length(10, 10) dueDate?: string | null;
  @IsNumber() @Min(0.01) amount!: number;
  @IsString() @Length(3, 3) currency!: string;
  @IsOptional() @IsString() notes?: string | null;
}
class EntityDto { @IsUUID() legalEntityId!: string; }
class VoidDto { @IsUUID() legalEntityId!: string; @IsString() @MinLength(3) reason!: string; }
@Controller('supplier-invoices') export class SupplierInvoicesController {
  constructor(private readonly invoices: SupplierInvoicesService) {}
  @RequirePermission('finance.request') @Post()
  create(@Body() dto: CreateDto, @CurrentActor() actor: Actor) { return this.invoices.create(dto, actor); }
  @RequirePermission('finance.request') @Get()
  list(@Query('legalEntityId') legalEntityId: string, @Query('purchaseOrderId') purchaseOrderId?: string, @Query('status') status?: string) {
    return this.invoices.list(legalEntityId, purchaseOrderId, status);
  }
  @RequirePermission('finance.request') @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @Query('legalEntityId') legalEntityId: string) {
    const invoice = await this.invoices.get(id, legalEntityId);
    if (!invoice) throw new NotFoundException('Supplier invoice not found for legal entity');
    return invoice;
  }
  @RequirePermission('finance.approve') @Post(':id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EntityDto, @CurrentActor() actor: Actor) {
    return this.invoices.approve(id, dto.legalEntityId, actor);
  }
  @RequirePermission('finance.approve') @Post(':id/void')
  void(@Param('id', ParseUUIDPipe) id: string, @Body() dto: VoidDto, @CurrentActor() actor: Actor) {
    return this.invoices.void(id, dto.legalEntityId, dto.reason, actor);
  }
}
