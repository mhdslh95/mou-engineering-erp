import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import type { OrganizationStatus, PermissionKey } from '@mou/contracts';
const statuses:OrganizationStatus[]=['active','archived'];
const permissions:PermissionKey[]=['projects.read','projects.write','documents.read','documents.write','tasks.read','tasks.write','master_data.read','master_data.write','employees.read','employees.write','audit.read','roles.manage','finance.request','finance.approve'];
export class CreateRoleDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @IsString() @Length(2,64) code!:string;
 @ApiProperty() @IsString() @Length(2,160) nameAr!:string;
 @ApiProperty() @IsString() @Length(2,160) nameEn!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() description?:string|null;
 @ApiPropertyOptional({enum:permissions,isArray:true}) @IsOptional() @IsArray() @ArrayUnique() @IsIn(permissions,{each:true}) permissions?:PermissionKey[];
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class UpdateRoleDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsString() code?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() nameAr?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() nameEn?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() description?:string|null;
 @ApiPropertyOptional({enum:permissions,isArray:true}) @IsOptional() @IsArray() @ArrayUnique() @IsIn(permissions,{each:true}) permissions?:PermissionKey[];
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:OrganizationStatus;
}
export class ArchiveRoleDto{@ApiProperty() @IsUUID() legalEntityId!:string;@ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;}
export class CreateRoleAssignmentDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @IsUUID() roleId!:string;
 @ApiProperty() @IsString() @Length(1,160) actorId!:string;
 @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?:string|null;
}
export class ArchiveRoleAssignmentDto{@ApiProperty() @IsUUID() legalEntityId!:string;}
