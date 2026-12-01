import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  Equals,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { StudioEvidenceDto } from '../studio/studio.dto';

const decisionValues = [
  'APPROVED',
  'CHANGES_REQUESTED',
  'REJECTED',
  'REVOKED',
] as const;
const reviewStates = [
  'IN_REVIEW',
  'VERIFIED',
  'CHANGES_REQUESTED',
  'REJECTED',
  'REVOKED',
  'EXPIRED',
] as const;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class VerificationSubmitDto {
  @ApiProperty({ type: [String], minItems: 2, maxItems: 2 })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  evidenceIds!: string[];
}

export class VerificationDecisionDto {
  @ApiProperty({ enum: decisionValues })
  @IsIn(decisionValues)
  decision!: (typeof decisionValues)[number];
  @ApiProperty()
  @IsInt()
  @Min(1)
  version!: number;
  @ApiProperty()
  @Equals(true)
  confirmed!: boolean;
  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  reason?: string;
  @ApiPropertyOptional({ type: [String], maxItems: 2 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  reviewedEvidenceIds?: string[];
}

export class VerificationQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 10000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page = 1;
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  company?: string;
  @ApiPropertyOptional({ enum: reviewStates })
  @IsOptional()
  @IsIn(reviewStates)
  status?: (typeof reviewStates)[number];
}

export class VerificationOutcomeDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ enum: [...reviewStates, 'UNVERIFIED'] }) status!: string;
  @ApiProperty({ format: 'date-time' }) submittedAt!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  reviewedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  expiresAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  revokedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) revocationReason!:
    string | null;
}

export class StudioVerificationDto {
  @ApiProperty() eligible!: boolean;
  @ApiProperty({ type: VerificationOutcomeDto, nullable: true })
  latest!: VerificationOutcomeDto | null;
  @ApiProperty({ type: [StudioEvidenceDto] }) evidence!: StudioEvidenceDto[];
}

class VerificationQueueItemDto extends VerificationOutcomeDto {
  @ApiProperty() company!: string;
  @ApiProperty() publicationStatus!: string;
}

class VerificationAuditDto extends VerificationOutcomeDto {
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) reviewerId!:
    string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) revokedById!:
    string | null;
}

export class VerificationQueueDto {
  @ApiProperty({ type: [VerificationQueueItemDto] })
  items!: VerificationQueueItemDto[];
  @ApiProperty() page!: number;
  @ApiProperty() total!: number;
}

export class VerificationDetailDto extends VerificationQueueItemDto {
  @ApiProperty() ownerName!: string;
  @ApiProperty() ownerEmail!: string;
  @ApiProperty({ type: [StudioEvidenceDto] }) evidence!: StudioEvidenceDto[];
  @ApiProperty({ type: [VerificationAuditDto] })
  history!: VerificationAuditDto[];
  @ApiProperty() approvalAvailable!: boolean;
  @ApiProperty() canRevoke!: boolean;
}
