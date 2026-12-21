import { Module } from '@nestjs/common';
import { NumberingController } from './numbering.controller';
import { NumberingRepository } from './numbering.repository';
import { NumberingService } from './numbering.service';
@Module({controllers:[NumberingController],providers:[NumberingRepository,NumberingService],exports:[NumberingService]}) export class NumberingModule{}
