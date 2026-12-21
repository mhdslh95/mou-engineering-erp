import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import type { OrganizationStatus } from '@mou/contracts';
const statuses:OrganizationStatus[]=['active','archived'];
export class CreateEmployeeDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?:string|null;
 @ApiProperty() @IsString() @Length(2,64) code!:string;
 @ApiProperty() @IsString() @Length(2,160) nameAr!:string;
 @ApiProperty() @IsString() @Length(2,160) nameEn!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() jobTitle?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsEmail() email?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() phone?:string|null;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateEmployeeDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() code?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() nameAr?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() nameEn?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() jobTitle?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsEmail() email?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() phone?:string|null;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class ArchiveEmployeeDto{@ApiProperty() @IsUUID() legalEntityId!:string;@ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;}
