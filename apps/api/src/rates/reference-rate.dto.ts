import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PageDto, TermDto } from '../discovery/response.dto';

/*
 * External wholesale reference prices. These describe dated, attributed
 * observations of a named third-party source. They are never a listed
 * supplier's quotation, an auction average or stock held by Assam Tea Mandi.
 */

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const amount = /^\d{1,3}(?:,?\d{3})*(?:\.\d{1,2})?$|^\d+(?:\.\d{1,2})?$/;
const quantity = /^\d{1,3}(?:,?\d{3})*(?:\.\d{1,3})?$|^\d+(?:\.\d{1,3})?$/;
export const referenceStatuses = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export const referenceStates = [
  'DRAFT',
  'SCHEDULED',
  'CURRENT',
  'EXPIRED',
  'ARCHIVED',
] as const;
export type ReferenceState = (typeof referenceStates)[number];

const publicSorts = ['recent', 'price-asc', 'price-desc', 'grade'] as const;
const adminSorts = [
  'updated',
  'price-asc',
  'price-desc',
  'valid-until',
] as const;

export class ReferenceRateQueryDto {
  @ApiPropertyOptional({ type: String, maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({
    type: String,
    maxLength: 30,
    description: 'Grade code',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  grade?: string;

  @ApiPropertyOptional({
    type: String,
    maxLength: 80,
    description: 'Tea type slug',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  type?: string;

  @ApiPropertyOptional({
    type: String,
    maxLength: 160,
    description: 'Source name',
  })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  source?: string;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 500000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500000)
  min?: number;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 500000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500000)
  max?: number;

  @ApiPropertyOptional({ enum: ['current', 'past'], default: 'current' })
  @IsOptional()
  @IsIn(['current', 'past'])
  period: 'current' | 'past' = 'current';

  @ApiPropertyOptional({ enum: publicSorts, default: 'recent' })
  @IsOptional()
  @IsIn(publicSorts)
  sort: (typeof publicSorts)[number] = 'recent';

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 1000, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page = 1;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 100, default: 25 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25;
}

export class PublicReferenceRateDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() sourceName!: string;
  @ApiProperty() sourceUrl!: string;
  @ApiProperty({ type: String, nullable: true }) lotCode!: string | null;
  @ApiProperty({ type: TermDto, nullable: true }) teaType!: TermDto | null;
  @ApiProperty() gradeCode!: string;
  @ApiProperty({ type: String, nullable: true }) gradeName!: string | null;
  @ApiProperty({ description: 'Decimal string, INR per kilogram' })
  priceInrPerKg!: string;
  @ApiProperty({ enum: ['INR'] }) currency!: 'INR';
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Quantity reported by the source, not stock held here',
  })
  quantityKg!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: "The source's own description, not a certification",
  })
  qualityNote!: string | null;
  @ApiProperty({ type: String, nullable: true }) editorialNote!: string | null;
  @ApiProperty({ format: 'date' }) observedOn!: string;
  @ApiProperty({ format: 'date' }) validFrom!: string;
  @ApiProperty({ format: 'date' }) validUntil!: string;
  @ApiProperty({ description: 'True only inside the validity period' })
  current!: boolean;
}

export class ReferenceSourceDto {
  @ApiProperty() name!: string;
  @ApiProperty() url!: string;
  @ApiProperty() count!: number;
}

export class ReferenceGradeDto {
  @ApiProperty() code!: string;
  @ApiProperty({ type: String, nullable: true }) name!: string | null;
  @ApiProperty() count!: number;
}

export class ReferenceSummaryDto {
  @ApiProperty() total!: number;
  @ApiProperty({ type: String, nullable: true }) minPrice!: string | null;
  @ApiProperty({ type: String, nullable: true }) maxPrice!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date' })
  latestObservedOn!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date' })
  validFrom!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date' })
  validUntil!: string | null;
  @ApiProperty({ type: [ReferenceSourceDto] }) sources!: ReferenceSourceDto[];
  @ApiProperty({ type: [ReferenceGradeDto] }) grades!: ReferenceGradeDto[];
  @ApiProperty({ type: [TermDto] }) teaTypes!: TermDto[];
}

export class PublicReferenceRatePageDto extends PageDto {
  @ApiProperty({ enum: ['current', 'past'] }) period!: 'current' | 'past';
  @ApiProperty({
    format: 'date',
    description: 'Calendar day used (Asia/Kolkata)',
  })
  today!: string;
  @ApiProperty({ type: [PublicReferenceRateDto] })
  items!: PublicReferenceRateDto[];
  @ApiProperty({ type: ReferenceSummaryDto }) summary!: ReferenceSummaryDto;
}

/* Administration */

export class AdminReferenceQueryDto {
  @ApiPropertyOptional({ type: String, maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({ enum: referenceStates })
  @IsOptional()
  @IsIn(referenceStates)
  state?: ReferenceState;

  @ApiPropertyOptional({ type: String, maxLength: 30 })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  grade?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @Matches(/^[0-9a-f-]{36}$/i)
  importId?: string;

  @ApiPropertyOptional({ enum: adminSorts, default: 'updated' })
  @IsOptional()
  @IsIn(adminSorts)
  sort: (typeof adminSorts)[number] = 'updated';

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 1000, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page = 1;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 100, default: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}

export class ReferenceRateInputDto {
  @ApiProperty({ minLength: 2, maxLength: 160 })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  sourceName!: string;

  @ApiProperty({ maxLength: 1000, description: 'HTTP or HTTPS address' })
  @IsString()
  @MaxLength(1000)
  sourceUrl!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 60 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(60)
  lotCode?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 80,
    description: 'Tea type slug',
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(80)
  teaType?: string | null;

  @ApiProperty({ minLength: 1, maxLength: 30 })
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  gradeCode!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(80)
  gradeName?: string | null;

  @ApiProperty({ example: '245.00', pattern: amount.source })
  @IsString()
  @Matches(amount)
  priceInrPerKg!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    pattern: quantity.source,
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @Matches(quantity)
  quantityKg?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(80)
  qualityNote?: string | null;

  @ApiProperty({ format: 'date' }) @Matches(isoDate) observedOn!: string;
  @ApiProperty({ format: 'date' }) @Matches(isoDate) validFrom!: string;
  @ApiProperty({ format: 'date' }) @Matches(isoDate) validUntil!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 1000 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(1000)
  editorialNote?: string | null;
}

export class ReferenceRateEditDto extends ReferenceRateInputDto {
  @ApiProperty() @IsInt() @Min(0) lockVersion!: number;
}

export class ReferenceRateTransitionDto {
  @ApiProperty() @IsInt() @Min(0) lockVersion!: number;
}

/** Reference CSV import limit, in characters (UTF-16 code units). */
export const referenceCsvMaxChars = 300_000;
/**
 * JSON body limit for the import route. JSON escaping and multi-byte UTF-8
 * can enlarge a 300,000-character CSV; this bound still lets the DTO, not the
 * body parser, decide, so the client sees a validation error, never a 413.
 */
export const referenceImportBodyLimit = '2mb';

export class ReferenceImportDto {
  @ApiProperty({
    maxLength: referenceCsvMaxChars,
    description: 'UTF-8 CSV with a header row; at most 300,000 characters',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(referenceCsvMaxChars)
  csv!: string;

  @ApiProperty({ description: 'Validate and preview without saving' })
  @IsBoolean()
  dryRun!: boolean;
}

export class ReferenceImportPublishDto {
  @ApiProperty({ enum: [true] })
  @IsIn([true])
  confirm!: true;
}

class ReferenceActorDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() fullName!: string;
}

export class ReferenceRateDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() sourceName!: string;
  @ApiProperty() sourceUrl!: string;
  @ApiProperty({ type: String, nullable: true }) lotCode!: string | null;
  @ApiProperty({ type: TermDto, nullable: true }) teaType!: TermDto | null;
  @ApiProperty() gradeCode!: string;
  @ApiProperty({ type: String, nullable: true }) gradeName!: string | null;
  @ApiProperty() priceInrPerKg!: string;
  @ApiProperty({ type: String, nullable: true }) quantityKg!: string | null;
  @ApiProperty({ type: String, nullable: true }) qualityNote!: string | null;
  @ApiProperty({ type: String, nullable: true }) editorialNote!: string | null;
  @ApiProperty({ format: 'date' }) observedOn!: string;
  @ApiProperty({ format: 'date' }) validFrom!: string;
  @ApiProperty({ format: 'date' }) validUntil!: string;
  @ApiProperty({ enum: referenceStatuses })
  status!: (typeof referenceStatuses)[number];
  @ApiProperty({ enum: referenceStates }) state!: ReferenceState;
  @ApiProperty() lockVersion!: number;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  publishedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  importId!: string | null;
  @ApiProperty({ type: ReferenceActorDto }) createdBy!: ReferenceActorDto;
  @ApiProperty({ type: ReferenceActorDto }) updatedBy!: ReferenceActorDto;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

export class ReferenceRateEventDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({
    enum: [
      'CREATED',
      'IMPORTED',
      'UPDATED',
      'PUBLISHED',
      'UNPUBLISHED',
      'ARCHIVED',
      'RESTORED',
    ],
  })
  action!: string;
  @ApiProperty({ type: ReferenceActorDto }) actor!: ReferenceActorDto;
  @ApiProperty({
    type: 'object',
    nullable: true,
    additionalProperties: true,
    description: 'Changed fields as [before, after]',
  })
  changes!: Record<string, unknown> | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class ReferenceRateDetailDto extends ReferenceRateDto {
  @ApiProperty({ type: [ReferenceRateEventDto] })
  history!: ReferenceRateEventDto[];
}

export class ReferenceRateListDto extends PageDto {
  @ApiProperty({ format: 'date' }) today!: string;
  @ApiProperty({ type: [ReferenceRateDto] }) items!: ReferenceRateDto[];
}

export class ReferenceRateIdDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() lockVersion!: number;
}

export class ReferenceImportIssueDto {
  @ApiProperty({ description: 'CSV line number, 1 is the header' })
  line!: number;
  @ApiProperty({ type: String, nullable: true }) field!: string | null;
  @ApiProperty() code!: string;
  @ApiProperty() message!: string;
}

export class ReferenceImportRowDto {
  @ApiProperty() line!: number;
  @ApiProperty({ enum: ['new', 'duplicate'] }) outcome!: 'new' | 'duplicate';
  @ApiProperty({ type: String, nullable: true }) lotCode!: string | null;
  @ApiProperty() gradeCode!: string;
  @ApiProperty() priceInrPerKg!: string;
  @ApiProperty({ format: 'date' }) validUntil!: string;
}

export class ReferenceImportResultDto {
  @ApiProperty() dryRun!: boolean;
  @ApiProperty({ description: 'False when nothing was saved' })
  committed!: boolean;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  importId!: string | null;
  @ApiProperty() rowCount!: number;
  @ApiProperty() newCount!: number;
  @ApiProperty() duplicateCount!: number;
  @ApiProperty({ type: [ReferenceImportIssueDto] })
  errors!: ReferenceImportIssueDto[];
  @ApiProperty({ type: [ReferenceImportRowDto] })
  rows!: ReferenceImportRowDto[];
}

class ReferenceSourceOptionDto {
  @ApiProperty() name!: string;
  @ApiProperty() url!: string;
}

export class ReferenceRateOptionsDto {
  @ApiProperty({ type: [TermDto] }) teaTypes!: TermDto[];
  @ApiProperty({ type: [ReferenceSourceOptionDto] })
  sources!: ReferenceSourceOptionDto[];
}

export class ReferenceImportPublishResultDto {
  @ApiProperty() published!: number;
  @ApiProperty({ description: 'Drafts skipped because they already expired' })
  skippedExpired!: number;
}
