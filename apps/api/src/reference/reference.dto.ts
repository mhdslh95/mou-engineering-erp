import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import type { OrganizationStatus } from '@mou/contracts';
const statuses:OrganizationStatus[]=['active','archived'];
export class CreateCountryDto{
 @ApiProperty() @IsString() @Length(2,2) code!:string;
 @ApiProperty() @IsString() @Length(2,120) nameAr!:string;
 @ApiProperty() @IsString() @Length(2,120) nameEn!:string;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class CreateCurrencyDto{
 @ApiProperty() @IsString() @Length(3,3) code!:string;
 @ApiProperty() @IsString() @Length(2,120) nameAr!:string;
 @ApiProperty() @IsString() @Length(2,120) nameEn!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() symbol?:string|null;
 @ApiPropertyOptional() @IsOptional() @Type(()=>Number) @IsInt() @Min(0) @Max(6) decimalPlaces?:number;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class CreateUnitDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsString() @Length(1,40) code!:string;
 @ApiProperty() @IsString() @Length(1,120) nameAr!:string;
 @ApiProperty() @IsString() @Length(1,120) nameEn!:string;
 @ApiProperty() @IsString() @Length(1,20) symbol!:string;
 @ApiProperty() @IsString() @Length(2,60) category!:string;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class CreateExchangeRateDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @IsString() @Length(3,3) fromCurrency!:string;
 @ApiProperty() @IsString() @Length(3,3) toCurrency!:string;
 @ApiProperty() @Type(()=>Number) @IsNumber() @IsPositive() rate!:number;
 @ApiProperty() @IsDateString() effectiveDate!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() source?:string;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
 @ApiPropertyOptional() @IsOptional() @IsBoolean() confirmOutlier?:boolean;
}

export class UpdateCountryDto{
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsString() nameAr?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() nameEn?:string;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateCurrencyDto{
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsString() nameAr?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() nameEn?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() symbol?:string|null;
 @ApiPropertyOptional() @IsOptional() @Type(()=>Number) @IsInt() @Min(0) @Max(6) decimalPlaces?:number;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateUnitDto{
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsString() nameAr?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() nameEn?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() symbol?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() category?:string;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateExchangeRateDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @Type(()=>Number) @IsNumber() @IsPositive() rate?:number;
 @ApiPropertyOptional() @IsOptional() @IsString() source?:string;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
 @ApiPropertyOptional() @IsOptional() @IsBoolean() confirmOutlier?:boolean;
}
export class ArchiveReferenceDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() legalEntityId?:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
}
