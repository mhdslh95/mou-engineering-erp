import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import type { OrganizationStatus } from '@mou/contracts';
const statuses: OrganizationStatus[]=['active','archived'];
export class CreateLegalEntityDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
  @ApiProperty() @IsString() @Length(2,40) code!:string;
  @ApiProperty() @IsString() @Length(2,160) nameAr!:string;
  @ApiProperty() @IsString() @Length(2,160) nameEn!:string;
  @ApiProperty() @IsString() @Length(2,2) countryCode!:string;
  @ApiProperty() @IsString() @Length(3,3) baseCurrency!:string;
  @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateLegalEntityDto {
  @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
  @ApiPropertyOptional() @IsOptional() @IsString() nameAr?:string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameEn?:string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2,2) countryCode?:string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3,3) baseCurrency?:string;
  @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class CreateBranchDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
  @ApiProperty() @IsUUID() legalEntityId!:string;
  @ApiProperty() @IsString() @Length(2,40) code!:string;
  @ApiProperty() @IsString() @Length(2,160) nameAr!:string;
  @ApiProperty() @IsString() @Length(2,160) nameEn!:string;
  @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateBranchDto {
  @ApiProperty() @IsUUID() legalEntityId!:string;
  @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
  @ApiPropertyOptional() @IsOptional() @IsString() nameAr?:string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameEn?:string;
  @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class CreateDepartmentDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
  @ApiProperty() @IsUUID() legalEntityId!:string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?:string|null;
  @ApiProperty() @IsString() @Length(2,40) code!:string;
  @ApiProperty() @IsString() @Length(2,160) nameAr!:string;
  @ApiProperty() @IsString() @Length(2,160) nameEn!:string;
  @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateDepartmentDto {
  @ApiProperty() @IsUUID() legalEntityId!:string;
  @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?:string|null;
  @ApiPropertyOptional() @IsOptional() @IsString() nameAr?:string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameEn?:string;
  @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class ArchiveOrganizationDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() legalEntityId?:string;
  @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
}
