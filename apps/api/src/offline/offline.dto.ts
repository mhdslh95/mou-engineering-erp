import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsObject,
  IsOptional, IsString, IsUUID, Length, Min, ValidateNested,
} from 'class-validator';
import type { OfflineOperationType } from '@mou/contracts';

export const MAX_OFFLINE_OPERATIONS = 100;
const operationTypes: OfflineOperationType[] = ['project.create', 'project.update', 'site.create', 'site.update'];

export class OfflineOperationDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  operationId!: string;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @Length(1, 200)
  idempotencyKey!: string;

  @ApiProperty({ enum: operationTypes })
  @IsIn(operationTypes)
  type!: OfflineOperationType;

  @ApiProperty({ type: 'object', additionalProperties: true })
  @IsObject()
  payload!: Record<string, unknown>;

  @ApiProperty({ required: false, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  baseVersion?: number;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  clientCreatedAt!: string;
}

export class SyncOfflineOperationsDto {
  @ApiProperty({ type: [OfflineOperationDto], maxItems: MAX_OFFLINE_OPERATIONS })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_OFFLINE_OPERATIONS)
  @ValidateNested({ each: true })
  @Type(() => OfflineOperationDto)
  operations!: OfflineOperationDto[];
}

export class ResolveConflictDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  legalEntityId!: string;

  @ApiProperty({ enum: ['keep_server', 'apply_client'] })
  @IsIn(['keep_server', 'apply_client'])
  resolution!: 'keep_server' | 'apply_client';
}
