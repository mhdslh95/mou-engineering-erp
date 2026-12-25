import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ActorHeadersGuard, PermissionGuard } from './common/actor';
import { ConfirmationGuard, ConfirmationInterceptor } from './common/confirmation';
import { ApiErrorFilter } from './common/api-contract';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { OfflineModule } from './offline/offline.module';
import { NumberingModule } from './numbering/numbering.module';
import { CostCentersModule } from './cost-centers/cost-centers.module';
import { UserProfilesModule } from './user-profiles/user-profiles.module';
import { RolesModule } from './roles/roles.module';
import { EmployeesModule } from './employees/employees.module';
import { AuditSearchModule } from './audit-search/audit-search.module';
import { WorkflowModule } from './workflow/workflow.module';
import { DocumentsModule } from './documents/documents.module';
import { CatalogModule } from './catalog/catalog.module';
import { ReferenceModule } from './reference/reference.module';
import { PartiesModule } from './parties/parties.module';
import { OrganizationModule } from './organization/organization.module';
import { ProjectsModule } from './projects/projects.module';
import { AuthModule } from './auth/auth.module';
import { AuthorityModule } from './authority/authority.module';
import { PurchaseRequestsModule } from './purchase-requests/purchase-requests.module';
import { ImportsModule } from './imports/imports.module';
import { PurchaseOrdersModule } from './purchase-orders/purchase-orders.module';
import { ReportsModule } from './reports/reports.module';
import { PurchaseOrderReceiptsModule } from './purchase-order-receipts/purchase-order-receipts.module';
import { PaymentsModule } from './payments/payments.module';
import { SupplierInvoicesModule } from './supplier-invoices/supplier-invoices.module';

@Module({
  imports: [DatabaseModule, HealthModule, OrganizationModule, PartiesModule, ReferenceModule, CatalogModule, DocumentsModule, WorkflowModule, AuditSearchModule, EmployeesModule, RolesModule, UserProfilesModule, CostCentersModule, NumberingModule, ProjectsModule, OfflineModule, AuthModule, AuthorityModule, PurchaseRequestsModule, ImportsModule, PurchaseOrdersModule, PaymentsModule, SupplierInvoicesModule, ReportsModule, PurchaseOrderReceiptsModule],
  providers: [{ provide: APP_GUARD, useClass: ActorHeadersGuard }, { provide: APP_GUARD, useClass: PermissionGuard }, { provide: APP_GUARD, useClass: ConfirmationGuard }, { provide: APP_INTERCEPTOR, useClass: ConfirmationInterceptor }, { provide: APP_FILTER, useClass: ApiErrorFilter }],
})
export class AppModule {}
