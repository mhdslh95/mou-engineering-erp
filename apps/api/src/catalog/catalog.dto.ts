import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import type { CatalogItemType, OrganizationStatus } from '@mou/contracts';
const types:CatalogItemType[]=['material','equipment_type','trade'];const statuses:OrganizationStatus[]=['active','archived'];
export class CreateCatalogItemDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty({enum:types}) @IsIn(types) itemType!:CatalogItemType;
 @ApiProperty() @IsString() @Length(2,60) code!:string;
 @ApiProperty() @IsString() @Length(2,200) nameAr!:string;
 @ApiProperty() @IsString() @Length(2,200) nameEn!:string;
 @ApiProperty() @IsString() @Length(2,100) category!:string;
 @ApiPropertyOptional() @IsOptional() @IsUUID() unitId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() specification?:string|null;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateCatalogItemDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsString() nameAr?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() nameEn?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() category?:string;
 @ApiPropertyOptional() @IsOptional() @IsUUID() unitId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() specification?:string|null;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class ArchiveCatalogItemDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
}
