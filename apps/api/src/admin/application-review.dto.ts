import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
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

export const applicationStates = [
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'APPROVED',
  'REJECTED',
] as const;
const decisions = ['APPROVED', 'CHANGES_REQUESTED', 'REJECTED'] as const;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ApplicationQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 10000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page = 1;
  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize = 20;
  @ApiPropertyOptional({ enum: applicationStates })
  @IsOptional()
  @IsIn(applicationStates)
  status?: (typeof applicationStates)[number];
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class ApplicationDecisionDto {
  @ApiProperty({ enum: decisions })
  @IsIn(decisions)
  decision!: (typeof decisions)[number];
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  version!: number;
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

class ApplicationHistoryDto {
  @ApiProperty() id!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ enum: applicationStates }) status!: string;
  @ApiProperty({ type: String, nullable: true }) submittedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) reviewedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({ type: String, nullable: true }) reviewerId!: string | null;
}

export class ManufacturerApplicationDto extends ApplicationHistoryDto {
  @ApiProperty() organizationId!: string;
  @ApiProperty() publicName!: string;
  @ApiProperty() ownerId!: string;
  @ApiProperty() city!: string;
  @ApiProperty() region!: string;
  @ApiProperty() countryCode!: string;
  @ApiProperty({ type: [String] }) categories!: string[];
  @ApiProperty({ enum: ['MISSING', 'PENDING', 'REJECTED', 'ACCEPTED'] })
  evidenceStatus!: string;
}

export class ApplicationQueueDto {
  @ApiProperty({ type: [ManufacturerApplicationDto] })
  items!: ManufacturerApplicationDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

class ApplicationEvidenceDto {
  @ApiProperty() id!: string;
  @ApiProperty() kind!: string;
  @ApiProperty() originalFileName!: string;
  @ApiProperty() mimeType!: string;
  @ApiProperty() byteSize!: number;
  @ApiProperty() scanStatus!: string;
  @ApiProperty() createdAt!: string;
}

class ApplicationChannelDto {
  @ApiProperty() kind!: string;
  @ApiProperty() status!: string;
  @ApiProperty() isActive!: boolean;
}

export class ApplicationDetailDto extends ManufacturerApplicationDto {
  @ApiProperty() legalName!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ type: [String] }) capabilities!: string[];
  @ApiProperty({ type: [String] }) teaTypes!: string[];
  @ApiProperty({ type: [String] }) processingMethods!: string[];
  @ApiProperty() publicationStatus!: string;
  @ApiProperty() reviewAvailable!: boolean;
  @ApiProperty({ type: [ApplicationEvidenceDto] })
  evidence!: ApplicationEvidenceDto[];
  @ApiProperty({ type: [ApplicationChannelDto] })
  channels!: ApplicationChannelDto[];
  @ApiProperty({ type: [ApplicationHistoryDto] })
  history!: ApplicationHistoryDto[];
}
