import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import type { PermissionKey } from '@mou/contracts';
import { permissionKeys } from '../roles/roles.service';

const decisions: ('approved' | 'rejected')[] = ['approved', 'rejected'];
const limitStatuses: ('active' | 'archived')[] = ['active', 'archived'];

export class CreateDelegationDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @IsString() @Length(1, 120) fromActorId!: string;
  @ApiProperty() @IsString() @Length(1, 120) toActorId!: string;
  @ApiProperty({ enum: permissionKeys }) @IsIn(permissionKeys) permissionKey!: PermissionKey;
  @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() costCenterId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() startsAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() endsAt?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 240) reason?: string | null;
}

export class RevokeDelegationDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 240) reason?: string | null;
}

export class CreateFinancialLimitDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() roleId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 120) actorId?: string | null;
  @ApiProperty() @IsString() @Length(3, 3) currency!: string;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0) maxAmount!: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requiresSecondApproval?: boolean;
}

export class UpdateFinancialLimitDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) expectedVersion!: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maxAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requiresSecondApproval?: boolean;
  @ApiPropertyOptional({ enum: limitStatuses }) @IsOptional() @IsIn(limitStatuses) status?: 'active' | 'archived';
}

export class CreateSpendApprovalDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @IsString() @Length(2, 64) documentType!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() documentId?: string | null;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0.01) amount!: number;
  @ApiProperty() @IsString() @Length(3, 3) currency!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 240) note?: string | null;
}

export class DecideSpendApprovalDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty({ enum: decisions }) @IsIn(decisions) decision!: 'approved' | 'rejected';
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 120) secondApproverId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 240) note?: string | null;
}
