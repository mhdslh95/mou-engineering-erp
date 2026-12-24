import { Controller, Get, Query } from '@nestjs/common';
import { RequirePermission } from '../common/actor';
import { legalEntityId } from '../common/legal-entity-id';
import { ReportsService } from './reports.service';

@Controller('reports') export class ReportsController {
  constructor(private readonly reports: ReportsService) {}
  @RequirePermission('purchase.request') @Get('purchases')
  purchases(@Query('legalEntityId') legalEntityId: string, @Query('from') from?: string, @Query('to') to?: string) {
    return this.reports.purchases(legalEntityId(legalEntityId), from, to);
  }
}
