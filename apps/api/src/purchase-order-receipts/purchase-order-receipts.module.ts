import { Module } from '@nestjs/common';
import { NumberingModule } from '../numbering/numbering.module';
import { PurchaseOrderReceiptsController } from './purchase-order-receipts.controller';
import { PurchaseOrderReceiptsService } from './purchase-order-receipts.service';

@Module({ imports: [NumberingModule], controllers: [PurchaseOrderReceiptsController], providers: [PurchaseOrderReceiptsService] })
export class PurchaseOrderReceiptsModule {}
