import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import type { OrganizationStatus } from '@mou/contracts';
const statuses:OrganizationStatus[]=['active','archived'];
export class CreateCostCenterDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?:string|null;
 @ApiProperty() @IsString() @Length(2,64) code!:string;
 @ApiProperty() @IsString() @Length(2,160) nameAr!:string;
 @ApiProperty() @IsString() @Length(2,160) nameEn!:string;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateCostCenterDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() code?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() nameAr?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() nameEn?:string;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class ArchiveCostCenterDto{@ApiProperty() @IsUUID() legalEntityId!:string;@ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;}
