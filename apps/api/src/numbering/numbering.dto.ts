import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import type { NumberingDocumentType, OrganizationStatus } from '@mou/contracts';
const statuses:OrganizationStatus[]=['active','archived'];
const types:NumberingDocumentType[]=['project','document','task','purchase_request','purchase_order','purchase_order_receipt','invoice','journal_entry','generic'];
const resets=['never','yearly','monthly'] as const;
export class CreateNumberingRuleDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?:string|null;
 @ApiProperty({enum:types}) @IsIn(types) documentType!:NumberingDocumentType;
 @ApiProperty() @IsString() @Length(1,32) prefix!:string;
 @ApiPropertyOptional() @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(12) padding?:number;
 @ApiPropertyOptional() @IsOptional() @Type(()=>Number) @IsInt() @Min(1) nextValue?:number;
 @ApiPropertyOptional({enum:resets}) @IsOptional() @IsIn(resets) resetPeriod?:'never'|'yearly'|'monthly';
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateNumberingRuleDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?:string|null;
 @ApiPropertyOptional({enum:types}) @IsOptional() @IsIn(types) documentType?:NumberingDocumentType;
 @ApiPropertyOptional() @IsOptional() @IsString() prefix?:string;
 @ApiPropertyOptional() @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(12) padding?:number;
 @ApiPropertyOptional({enum:resets}) @IsOptional() @IsIn(resets) resetPeriod?:'never'|'yearly'|'monthly';
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class ArchiveNumberingRuleDto{@ApiProperty() @IsUUID() legalEntityId!:string;@ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;}
export class GenerateNumberDto{@ApiProperty() @IsUUID() legalEntityId!:string;}
