import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Min } from 'class-validator';
import type { OrganizationStatus } from '@mou/contracts';
const statuses:OrganizationStatus[]=['active','archived'];
export class CreateDocumentDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() partyId?:string|null;
 @ApiProperty() @IsString() @Length(2,80) documentType!:string;
 @ApiProperty() @IsString() @Length(2,240) titleAr!:string;
 @ApiProperty() @IsString() @Length(2,240) titleEn!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() referenceCode?:string|null;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateDocumentDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() partyId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() documentType?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() titleAr?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() titleEn?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() referenceCode?:string|null;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class ArchiveDocumentDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
}
export class CreateDocumentVersionDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @IsString() @Length(1,255) fileName!:string;
 @ApiProperty() @IsString() @Length(3,160) mimeType!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(0) sizeBytes!:number;
 @ApiProperty() @Matches(/^[0-9a-fA-F]{64}$/) sha256!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() storageKey?:string|null;
}
