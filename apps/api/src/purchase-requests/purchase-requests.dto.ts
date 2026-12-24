import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsISO8601, IsNumber, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';

export class CreatePurchaseRequestDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() costCenterId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() supplierPartyId?: string | null;
  @ApiProperty() @IsString() @Length(3, 1000) description!: string;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0.01) amount!: number;
  @ApiProperty() @IsString() @Length(3, 3) currency!: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() requiredDate?: string | null;
}

export class PurchaseRequestActionDto {
  @ApiProperty() @IsUUID() legalEntityId!: string;
}
