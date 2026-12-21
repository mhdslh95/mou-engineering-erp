import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import type { TaskPriority, TaskStatus } from '@mou/contracts';
const statuses:TaskStatus[]=['todo','in_progress','blocked','done','cancelled'];const priorities:TaskPriority[]=['low','normal','high','critical'];
export class CreateWorkflowTaskDto{
 @ApiPropertyOptional() @IsOptional() @IsUUID() id?:string;
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() partyId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() documentId?:string|null;
 @ApiProperty() @IsString() @Length(2,240) titleAr!:string;
 @ApiProperty() @IsString() @Length(2,240) titleEn!:string;
 @ApiPropertyOptional() @IsOptional() @IsString() description?:string|null;
 @ApiProperty() @IsString() @Length(1,160) assigneeId!:string;
 @ApiPropertyOptional({enum:priorities}) @IsOptional() @IsIn(priorities) priority?:TaskPriority;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:TaskStatus;
 @ApiPropertyOptional() @IsOptional() @IsDateString() dueAt?:string|null;
}
export class UpdateWorkflowTaskDto{
 @ApiProperty() @IsUUID() legalEntityId!:string;
 @ApiProperty() @Type(()=>Number) @IsInt() @Min(1) expectedVersion!:number;
 @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() siteId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() partyId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsUUID() documentId?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() titleAr?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() titleEn?:string;
 @ApiPropertyOptional() @IsOptional() @IsString() description?:string|null;
 @ApiPropertyOptional() @IsOptional() @IsString() assigneeId?:string;
 @ApiPropertyOptional({enum:priorities}) @IsOptional() @IsIn(priorities) priority?:TaskPriority;
 @ApiPropertyOptional({enum:statuses}) @IsOptional() @IsIn(statuses) status?:TaskStatus;
 @ApiPropertyOptional() @IsOptional() @IsDateString() dueAt?:string|null;
}
export class CreateTaskCommentDto{@ApiProperty() @IsUUID() legalEntityId!:string;@ApiProperty() @IsString() @Length(1,4000) body!:string;}
export class MarkNotificationReadDto{@ApiProperty() @IsUUID() legalEntityId!:string;@ApiProperty() @IsString() recipientId!:string;}
