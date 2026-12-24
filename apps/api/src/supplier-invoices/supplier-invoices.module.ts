import { Module } from '@nestjs/common';
import { SupplierInvoicesController } from './supplier-invoices.controller';
import { SupplierInvoicesService } from './supplier-invoices.service';
import { AuthorityModule } from '../authority/authority.module';
import { NumberingRepository } from '../numbering/numbering.repository';
@Module({ imports: [AuthorityModule], controllers: [SupplierInvoicesController], providers: [SupplierInvoicesService, NumberingRepository] })
export class SupplierInvoicesModule {}
