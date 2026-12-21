import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import type { OrganizationStatus, PartyRole, PartyType } from '@mou/contracts';
const statuses:OrganizationStatus[]=['active','archived']; const types:PartyType[]=['company','person'];
const roles:PartyRole[]=['client','consultant','contractor','subcontractor','supplier','partner','government','other'];
export class CreatePartyDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @IsString() @Length(2,40) code!:string;
 @ApiProperty({enum:types}) @IsIn(types) partyType!:PartyType;
 @ApiProperty() @IsString() @Length(2,200) nameAr!:string;
 @ApiProperty() @IsString() @Length(2,200) nameEn!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() taxId?:string|null;
 @ApiProperty({enum:roles,isArray:true}) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(8) @IsIn(roles,{each:true}) roles!:PartyRole[];
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdatePartyDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional({enum:types}) @IsOptional() @IsIn(types) partyType?:PartyType;
 @ApiPropertyOptional() @IsOptional() @IsString() nameAr?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() nameEn?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() taxId?:string|null;
 @ApiPropertyOptional({enum:roles,isArray:true}) @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(8) @IsIn(roles,{each:true}) roles?:PartyRole[];
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class CreatePartyContactDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @IsString() @Length(2,160) name!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() jobTitle?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsEmail() email?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() phone?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsBoolean() isPrimary?:boolean;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdatePartyContactDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsString() name?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() jobTitle?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsEmail() email?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() phone?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsBoolean() isPrimary?:boolean;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class ArchivePartyDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
}
