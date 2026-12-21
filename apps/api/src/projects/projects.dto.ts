import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import type { ProjectStatus, SiteStatus } from '@mou/contracts';
import { Type } from 'class-transformer';
import { IsInt } from 'class-validator';

const statuses = ['planned','active','on_hold','completed','archived'];
export class CreateProjectDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsString() @Length(2,40) code!: string;
  @ApiProperty() @IsString() @Length(2,160) nameAr!: string;
  @ApiProperty() @IsString() @Length(2,160) nameEn!: string;
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string | null;
  @ApiPropertyOptional({ enum: statuses }) @IsOptional() @IsIn(statuses) status?: ProjectStatus;
  @ApiProperty() @IsString() @Length(3,3) currency!: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsDateString() plannedEndDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() managerName?: string | null;
}
export class UpdateProjectDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) expectedVersion!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string | null;
  @ApiPropertyOptional({ enum: statuses }) @IsOptional() @IsIn(statuses) status?: ProjectStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3,3) currency?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsDateString() plannedEndDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() managerName?: string | null;
}
export class CreateSiteDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsString() @Length(2,40) code!: string;
  @ApiProperty() @IsString() @Length(2,160) nameAr!: string;
  @ApiProperty() @IsString() @Length(2,160) nameEn!: string;
  @ApiPropertyOptional({ enum: statuses }) @IsOptional() @IsIn(statuses) status?: SiteStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsLatitude() latitude?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsLongitude() longitude?: number | null;
}
export class UpdateSiteDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) expectedVersion!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameEn?: string;
  @ApiPropertyOptional({ enum: statuses }) @IsOptional() @IsIn(statuses) status?: SiteStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsLatitude() latitude?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsLongitude() longitude?: number | null;
}

export class ArchiveProjectDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) expectedVersion!: number;
}
