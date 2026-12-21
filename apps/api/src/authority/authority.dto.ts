import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayUnique, IsArray, IsIn, IsInt, IsISO8601, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Length, Matches, Min } from 'class-validator';
import { PERMISSION_KEYS, type AuthorityDecision, type AuthorityOperation, type AuthorityPeriod, type OrganizationStatus, type PermissionKey } from '@mou/contracts';
const permissionKeys: PermissionKey[] = [...PERMISSION_KEYS];

export const authorityOperations: AuthorityOperation[] = ['document.approve', 'purchase.request', 'payment.release', 'contract.award', 'expense.approve'];
export const authorityPeriods: AuthorityPeriod[] = ['per_transaction', 'per_day', 'per_month'];
const statuses: OrganizationStatus[] = ['active', 'archived'];

export class CreateAuthorityLimitDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() roleId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 160) actorId?: string | null;
  @ApiProperty({ enum: authorityOperations }) @IsIn(authorityOperations) operation!: AuthorityOperation;
  @ApiProperty() @IsString() @Matches(/^[A-Z]{3}$/) currency!: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive() maxAmount!: number;
  @ApiPropertyOptional({ enum: authorityPeriods }) @IsOptional() @IsIn(authorityPeriods) period?: AuthorityPeriod;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?: string | null;
}

export class UpdateAuthorityLimitDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) expectedVersion!: number;
  @ApiPropertyOptional() @Type(() => Number) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive() maxAmount?: number;
  @ApiPropertyOptional({ enum: authorityPeriods }) @IsOptional() @IsIn(authorityPeriods) period?: AuthorityPeriod;
  @ApiPropertyOptional({ enum: statuses }) @IsOptional() @IsIn(statuses) status?: OrganizationStatus;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?: string | null;
}

export class ArchiveAuthorityLimitDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) expectedVersion!: number;
}

export class CreateAuthorityDelegationDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @IsString() @Length(1, 160) delegatorActorId!: string;
  @ApiProperty() @IsString() @Length(1, 160) delegateActorId!: string;
  @ApiProperty({ enum: permissionKeys, isArray: true }) @IsArray() @ArrayUnique() @IsIn(permissionKeys, { each: true }) permissions!: PermissionKey[];
  @ApiProperty() @IsString() @Length(10, 500) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() startsAt?: string;
  @ApiProperty() @IsISO8601() endsAt!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?: string | null;
}

export class RequestAuthorityApprovalDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty({ enum: authorityOperations }) @IsIn(authorityOperations) operation!: AuthorityOperation;
  @ApiProperty() @IsString() @Length(2, 64) entityType!: string;
  @ApiProperty() @IsString() @Length(1, 64) entityId!: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive() amount!: number;
  @ApiProperty() @IsString() @Matches(/^[A-Z]{3}$/) currency!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?: string | null;
}

const decisions: AuthorityDecision[] = ['approve', 'reject', 'return'];
export class DecideAuthorityApprovalDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty({ enum: decisions }) @IsIn(decisions) decision!: AuthorityDecision;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 500) reason?: string | null;
  // Echo the approval's scope so the route guard can match a scoped approver. The service always
  // re-checks authority against the stored approval scope, so declaring a wider scope gains nothing.
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?: string | null;
}
