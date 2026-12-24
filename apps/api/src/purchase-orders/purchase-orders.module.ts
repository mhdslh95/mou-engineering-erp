import { Module } from '@nestjs/common';
import { PurchaseOrdersController } from './purchase-orders.controller';
import { PurchaseOrdersService } from './purchase-orders.service';
import { AuthorityModule } from '../authority/authority.module';
import { NumberingRepository } from '../numbering/numbering.repository';
@Module({ imports: [AuthorityModule], controllers: [PurchaseOrdersController], providers: [PurchaseOrdersService, NumberingRepository] })
export class PurchaseOrdersModule {}
