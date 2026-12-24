import { Body, Controller, Post } from '@nestjs/common';
import { IsString, IsUUID, MaxLength } from 'class-validator';
import { CurrentActor, RequirePermission, type Actor } from '../common/actor';
import { ImportsService } from './imports.service';
class ImportDto { @IsUUID() legalEntityId!: string; @IsString() @MaxLength(1100000) csv!: string; }
@Controller('imports') export class ImportsController {
  constructor(private readonly imports: ImportsService) {}
  @Post('parties/preview') @RequirePermission('master_data.write') partiesPreview(@Body() dto: ImportDto) { return this.imports.preview('parties', dto.legalEntityId, dto.csv); }
  @Post('parties/commit') @RequirePermission('master_data.write') partiesCommit(@Body() dto: ImportDto, @CurrentActor() actor: Actor) { return this.imports.commit('parties', dto.legalEntityId, dto.csv, actor); }
  @Post('catalog-items/preview') @RequirePermission('master_data.write') catalogPreview(@Body() dto: ImportDto) { return this.imports.preview('catalog-items', dto.legalEntityId, dto.csv); }
  @Post('catalog-items/commit') @RequirePermission('master_data.write') catalogCommit(@Body() dto: ImportDto, @CurrentActor() actor: Actor) { return this.imports.commit('catalog-items', dto.legalEntityId, dto.csv, actor); }
  @Post('employees/preview') @RequirePermission('employees.write') employeesPreview(@Body() dto: ImportDto) { return this.imports.preview('employees', dto.legalEntityId, dto.csv); }
  @Post('employees/commit') @RequirePermission('employees.write') employeesCommit(@Body() dto: ImportDto, @CurrentActor() actor: Actor) { return this.imports.commit('employees', dto.legalEntityId, dto.csv, actor); }
}
