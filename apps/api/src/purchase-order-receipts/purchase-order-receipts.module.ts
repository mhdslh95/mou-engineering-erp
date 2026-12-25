import { Module } from '@nestjs/common';
import { NumberingRepository } from '../numbering/numbering.repository';
import { PurchaseOrderReceiptsController } from './purchase-order-receipts.controller';
import { PurchaseOrderReceiptsService } from './purchase-order-receipts.service';

@Module({ controllers: [PurchaseOrderReceiptsController], providers: [PurchaseOrderReceiptsService, NumberingRepository] })
export class PurchaseOrderReceiptsModule {}
