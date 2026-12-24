import { Module } from '@nestjs/common';
import { PartiesController } from './parties.controller';
import { PartiesRepository } from './parties.repository';
import { PartiesService } from './parties.service';
import { SupplierStatementService } from './supplier-statement.service';
@Module({controllers:[PartiesController],providers:[PartiesRepository,PartiesService,SupplierStatementService],exports:[PartiesService]}) export class PartiesModule{}
