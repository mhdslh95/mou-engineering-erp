import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { AuthorityModule } from '../authority/authority.module';
import { NumberingRepository } from '../numbering/numbering.repository';
@Module({ imports: [AuthorityModule], controllers: [PaymentsController], providers: [PaymentsService, NumberingRepository] })
export class PaymentsModule {}
