import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';

const granteeTypes = ['actor', 'party'] as const;
const permissions = ['view', 'download', 'edit'] as const;

export class CreateDocumentShareDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty({ enum: granteeTypes }) @IsIn(granteeTypes) granteeType!: (typeof granteeTypes)[number];
  @ApiProperty() @IsString() @Length(1, 120) granteeId!: string;
  @ApiProperty({ enum: permissions }) @IsIn(permissions) permission!: (typeof permissions)[number];
  @ApiPropertyOptional() @IsOptional() @IsISO8601() expiresAt?: string | null;
}

export class RevokeDocumentShareDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
}

export class CreateDocumentLinkDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @IsISO8601() expiresAt!: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) maxUses?: number | null;
}

export class RedeemDocumentLinkDto {
  @ApiProperty() @IsString() @Length(16, 128) token!: string;
}

export class UpsertDocumentPolicyDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) maxSizeBytes!: number;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @IsString({ each: true }) allowedMimeTypes!: string[];
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) retentionDays?: number | null;
}
