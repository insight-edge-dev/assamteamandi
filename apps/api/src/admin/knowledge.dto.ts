import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export enum KnowledgeTermKind {
  Categories = 'categories',
  Tags = 'tags',
}
export const knowledgeStates = [
  'DRAFT',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'REJECTED',
  'PUBLISHED',
  'ARCHIVED',
] as const;
const blockTypes = ['heading', 'paragraph'] as const;
const decisions = ['APPROVED', 'CHANGES_REQUESTED', 'REJECTED'] as const;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class KnowledgeTermInputDto {
  @ApiProperty({ maxLength: 100, pattern: slug.source })
  @IsString()
  @MaxLength(100)
  @Matches(slug)
  slug!: string;
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;
}

export class KnowledgeTermEditDto {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;
  @ApiProperty() @IsBoolean() active!: boolean;
}

export class KnowledgeTermDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
  @ApiProperty() active!: boolean;
}

class KnowledgeBlockDto {
  @ApiProperty({ enum: blockTypes })
  @IsIn(blockTypes)
  kind!: (typeof blockTypes)[number];
  @ApiProperty({ maxLength: 4000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  text!: string;
}

class KnowledgeSourceDto {
  @ApiProperty({ maxLength: 160 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  label!: string;
  @ApiProperty({ maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  url!: string;
}

export class KnowledgeDraftDto {
  @ApiProperty({ maxLength: 180 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  title!: string;
  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  summary!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() categoryId!: string;
  @ApiProperty({ type: [String], maxItems: 12 })
  @IsArray()
  @ArrayMaxSize(12)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  tagIds!: string[];
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  coverId?: string | null;
  @ApiProperty({ type: [KnowledgeBlockDto], maxItems: 60 })
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => KnowledgeBlockDto)
  blocks!: KnowledgeBlockDto[];
  @ApiProperty({ type: [KnowledgeSourceDto], maxItems: 20 })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => KnowledgeSourceDto)
  sources!: KnowledgeSourceDto[];
}

export class KnowledgeCreateDto extends KnowledgeDraftDto {
  @ApiProperty({ maxLength: 150, pattern: slug.source })
  @IsString()
  @MaxLength(150)
  @Matches(slug)
  slug!: string;
}

export class KnowledgeEditDto extends KnowledgeDraftDto {
  @ApiProperty() @IsInt() @Min(1) lockVersion!: number;
}

export class KnowledgeVersionDto {
  @ApiProperty() @IsInt() @Min(1) lockVersion!: number;
  @ApiProperty() @IsInt() @Min(1) version!: number;
}

export class KnowledgeDecisionDto extends KnowledgeVersionDto {
  @ApiProperty({ enum: decisions })
  @IsIn(decisions)
  decision!: (typeof decisions)[number];
  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

export class KnowledgeQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 10000 })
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
  q?: string;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;
  @ApiPropertyOptional({ enum: knowledgeStates })
  @IsOptional()
  @IsIn(knowledgeStates)
  status?: (typeof knowledgeStates)[number];
}

class KnowledgeEventDto {
  @ApiProperty() version!: number;
  @ApiProperty({
    enum: [
      'DRAFT',
      'IN_REVIEW',
      'CHANGES_REQUESTED',
      'REJECTED',
      'APPROVED',
      'WITHDRAWN',
    ],
  })
  status!: string;
  @ApiProperty({ format: 'uuid' }) authorId!: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  submittedById!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) reviewerId!:
    string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  submittedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  reviewedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
}

class KnowledgeRevisionDto extends KnowledgeEventDto {
  @ApiProperty() title!: string;
  @ApiProperty() summary!: string;
  @ApiProperty({ type: KnowledgeTermDto }) category!: KnowledgeTermDto;
  @ApiProperty({ type: [KnowledgeTermDto] }) tags!: KnowledgeTermDto[];
  @ApiProperty({ type: [KnowledgeBlockDto] }) blocks!: KnowledgeBlockDto[];
  @ApiProperty({ type: [KnowledgeSourceDto] }) sources!: KnowledgeSourceDto[];
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) coverId!:
    string | null;
}

class KnowledgeItemDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: KnowledgeTermDto }) category!: KnowledgeTermDto;
  @ApiProperty({ enum: knowledgeStates }) status!: string;
  @ApiProperty({ type: Number, nullable: true }) publishedVersion!:
    number | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  publishedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  lastReviewedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

export class KnowledgeListDto {
  @ApiProperty({ type: [KnowledgeItemDto] }) items!: KnowledgeItemDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
}

export class KnowledgeDetailDto extends KnowledgeItemDto {
  @ApiProperty() lockVersion!: number;
  @ApiProperty({ type: KnowledgeRevisionDto }) current!: KnowledgeRevisionDto;
  @ApiProperty({ type: KnowledgeRevisionDto, nullable: true })
  published!: KnowledgeRevisionDto | null;
  @ApiProperty({ type: [KnowledgeEventDto] }) history!: KnowledgeEventDto[];
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  archivedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) archivedById!:
    string | null;
  @ApiProperty() canApprove!: boolean;
}

export class KnowledgeIdDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
}
