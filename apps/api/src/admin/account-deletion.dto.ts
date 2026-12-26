import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const deletionStatuses = [
  'REQUESTED',
  'UNDER_REVIEW',
  'APPROVED_PENDING_PROCESSING',
  'REJECTED',
  'CANCELLED',
  'COMPLETED',
] as const;
export type DeletionStatus = (typeof deletionStatuses)[number];
export const deletionDecisions = ['approve', 'reject', 'cancel'] as const;
const queueFilters = ['open', ...deletionStatuses] as const;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class AccountDeletionQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 10000 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page = 1;
  @ApiPropertyOptional({
    enum: queueFilters,
    default: 'open',
    description:
      'open = requested, under review, or approved and waiting for processing.',
  })
  @IsOptional()
  @IsIn(queueFilters)
  status: (typeof queueFilters)[number] = 'open';
}

export class AccountDeletionVersionDto {
  @ApiProperty({ format: 'date-time' })
  @IsISO8601({ strict: true })
  version!: string;
}

export class AccountDeletionDecisionDto extends AccountDeletionVersionDto {
  @ApiProperty({ enum: deletionDecisions })
  @IsIn(deletionDecisions)
  decision!: (typeof deletionDecisions)[number];
  @ApiProperty({ maxLength: 2000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
  @ApiProperty() @Equals(true) confirmed!: boolean;
}

export class AccountDeletionItemDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: deletionStatuses }) status!: DeletionStatus;
  @ApiProperty({ format: 'date-time' }) requestedAt!: string;
  @ApiProperty() accountName!: string;
  @ApiProperty({ format: 'email' }) accountEmail!: string;
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  assignedAdminId!: string | null;
  @ApiProperty({ type: String, nullable: true })
  assignedAdminName!: string | null;
}

export class AccountDeletionPageDto {
  @ApiProperty({ type: [AccountDeletionItemDto] })
  items!: AccountDeletionItemDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
}

class AccountDeletionEventDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({
    enum: ['REQUESTED', 'ASSIGNED', 'APPROVED', 'REJECTED', 'CANCELLED'],
  })
  action!: string;
  @ApiProperty({ enum: deletionStatuses, nullable: true })
  previousStatus!: DeletionStatus | null;
  @ApiProperty({ enum: deletionStatuses }) resultingStatus!: DeletionStatus;
  @ApiProperty({ format: 'uuid' }) actorId!: string;
  @ApiProperty() actorName!: string;
  @ApiProperty({
    description: 'True when the account holder acted (the request itself).',
  })
  byAccountHolder!: boolean;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

class ImpactLineDto {
  @ApiProperty() key!: string;
  @ApiProperty() label!: string;
  @ApiProperty() count!: number;
  @ApiProperty({
    enum: ['blocks', 'retain', 'erase-later'],
    description:
      'blocks: must be resolved before approval; retain: kept for audit or business records; erase-later: personal data for final processing under the retention policy.',
  })
  handling!: 'blocks' | 'retain' | 'erase-later';
}

export class AccountDeletionDetailDto extends AccountDeletionItemDto {
  @ApiProperty({ format: 'date-time' }) version!: string;
  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED', 'DELETION_PENDING'] })
  accountStatus!: string;
  @ApiProperty({ format: 'date-time' }) accountCreatedAt!: string;
  @ApiProperty({ type: [ImpactLineDto] }) impact!: ImpactLineDto[];
  @ApiProperty({ type: [String] }) blockers!: string[];
  @ApiProperty({
    type: [String],
    enum: deletionDecisions,
    description: 'Decisions this administrator may record now.',
  })
  allowedDecisions!: (typeof deletionDecisions)[number][];
  @ApiProperty() canAssign!: boolean;
  @ApiProperty({
    description:
      'Final processing (erasure) stays unavailable until the owner approves a retention policy.',
  })
  processingAvailable!: boolean;
  @ApiProperty({ type: [AccountDeletionEventDto] })
  history!: AccountDeletionEventDto[];
}
