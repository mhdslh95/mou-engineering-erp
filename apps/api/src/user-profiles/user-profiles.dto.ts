import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import type { OrganizationStatus } from '@mou/contracts';
const statuses:OrganizationStatus[]=['active','archived'];
export class CreateUserProfileDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @IsString() @Length(1,160) actorId!:string;
 @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?:string|null;
 @ApiProperty() @IsString() @Length(2,160) displayNameAr!:string;
 @ApiProperty() @IsString() @Length(2,160) displayNameEn!:string;
 @ApiPropertyOptional() @IsOptional() @IsEmail() email?:string|null;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateUserProfileDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() displayNameAr?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() displayNameEn?:string;
 @ApiPropertyOptional() @IsOptional() @IsEmail() email?:string|null;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class ArchiveUserProfileDto{@ApiProperty() @IsUUID() legalEntityId!:string;@ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;}
