import { Module } from '@nestjs/common';
import { CostCentersController } from './cost-centers.controller';
import { CostCentersRepository } from './cost-centers.repository';
import { CostCentersService } from './cost-centers.service';
@Module({controllers:[CostCentersController],providers:[CostCentersRepository,CostCentersService],exports:[CostCentersService]}) export class CostCentersModule{}
