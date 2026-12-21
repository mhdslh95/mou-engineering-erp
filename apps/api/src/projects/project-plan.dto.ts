import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';

export const participantRoles = ['client', 'consultant', 'contractor', 'subcontractor', 'supplier', 'funder', 'partner'] as const;
export const phaseStatuses = ['planned', 'active', 'blocked', 'completed', 'cancelled'] as const;

export class CreateParticipantDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @IsUUID() partyId!: string;
  @ApiProperty({ enum: participantRoles }) @IsIn(participantRoles) role!: (typeof participantRoles)[number];
  @ApiPropertyOptional() @IsOptional() @IsISO8601() startsOn?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() endsOn?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 240) notes?: string | null;
}

export class UpdateParticipantDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) expectedVersion!: number;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() startsOn?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() endsOn?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsIn(['active', 'ended'] as const) status?: 'active' | 'ended';
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 240) notes?: string | null;
}

export class CreatePhaseDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @IsString() @Length(2, 32) code!: string;
  @ApiProperty() @IsString() @Length(2, 160) nameAr!: string;
  @ApiProperty() @IsString() @Length(2, 160) nameEn!: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) sequence?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 32) parallelGroup?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() plannedStart?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() plannedEnd?: string | null;
}

export class UpdatePhaseDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) expectedVersion!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 160) nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 160) nameEn?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) sequence?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 32) parallelGroup?: string | null;
  @ApiPropertyOptional({ enum: phaseStatuses }) @IsOptional() @IsIn(phaseStatuses) status?: (typeof phaseStatuses)[number];
  @ApiPropertyOptional() @IsOptional() @IsISO8601() plannedStart?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() plannedEnd?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() actualStart?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() actualEnd?: string | null;
}
