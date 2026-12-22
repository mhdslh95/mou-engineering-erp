import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Min, ValidateNested } from 'class-validator';

const assigneeTypes = ['role', 'actor'] as const;
const decisions = ['approve', 'reject', 'return'] as const;

export class WorkflowStepDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) sequence!: number;
  @ApiProperty() @IsString() @Length(2, 160) nameAr!: string;
  @ApiProperty() @IsString() @Length(2, 160) nameEn!: string;
  @ApiProperty({ enum: assigneeTypes }) @IsIn(assigneeTypes) assigneeType!: (typeof assigneeTypes)[number];
  @ApiProperty() @IsString() @Length(1, 120) assigneeId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 120) substituteActorId?: string | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minAmount?: number | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maxAmount?: number | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) escalationAfterHours?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 120) escalationActorId?: string | null;
}

export class CreateWorkflowDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @IsString() @Length(2, 40) code!: string;
  @ApiProperty() @IsString() @Length(2, 160) nameAr!: string;
  @ApiProperty() @IsString() @Length(2, 160) nameEn!: string;
  @ApiProperty() @IsString() @Length(2, 64) documentType!: string;
  @ApiProperty({ type: [WorkflowStepDto] }) @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => WorkflowStepDto)
  steps!: WorkflowStepDto[];
}

export class StartWorkflowDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty() @IsUUID() workflowId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() documentId?: string | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) amount?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 3) currency?: string | null;
}

export class WorkflowDecisionDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiProperty({ enum: decisions }) @IsIn(decisions) action!: (typeof decisions)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 500) reason?: string | null;
}
