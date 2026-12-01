import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MediaCategory } from '../generated/prisma/enums';

const decisions = ['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'] as const;
const states = ['IN_REVIEW', ...decisions, 'WITHDRAWN'] as const;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class MediaReviewQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 10000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page = 1;
  @ApiPropertyOptional({ enum: MediaCategory })
  @IsOptional()
  @IsEnum(MediaCategory)
  category?: MediaCategory;
  @ApiPropertyOptional({ enum: states, default: 'IN_REVIEW' })
  @IsOptional()
  @IsIn(states)
  status?: (typeof states)[number];
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class MediaReviewDecisionDto {
  @ApiProperty({ enum: decisions })
  @IsIn(decisions)
  decision!: (typeof decisions)[number];
  @ApiProperty({ format: 'date-time' })
  @IsString()
  @Length(24, 24)
  version!: string;
  @ApiProperty() @Equals(true) confirmed!: boolean;
  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @Transform(trim)
  @MaxLength(2000)
  reason?: string;
}

class MediaReviewEventDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['PUBLISH', 'REMOVE'] }) action!: string;
  @ApiProperty({ enum: states }) status!: string;
  @ApiProperty() submittedAt!: string;
  @ApiProperty({ type: String, nullable: true }) reviewedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) reviewerId!: string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
}

class ReviewFileDto {
  @ApiProperty() fileName!: string;
  @ApiProperty() altText!: string;
  @ApiProperty() mimeType!: string;
  @ApiProperty() byteSize!: number;
  @ApiProperty({ type: Number, nullable: true }) width!: number | null;
  @ApiProperty({ type: Number, nullable: true }) height!: number | null;
}

class MediaQueueItemDto extends MediaReviewEventDto {
  @ApiProperty() company!: string;
  @ApiProperty({ enum: MediaCategory }) category!: string;
  @ApiProperty({ type: String, nullable: true }) product!: string | null;
}

export class MediaQueueDto {
  @ApiProperty({ type: [MediaQueueItemDto] }) items!: MediaQueueItemDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
}

export class MediaReviewDetailDto extends MediaQueueItemDto {
  @ApiProperty({ format: 'date-time' }) version!: string;
  @ApiProperty({ type: ReviewFileDto, nullable: true })
  current!: ReviewFileDto | null;
  @ApiProperty({ type: ReviewFileDto, nullable: true })
  proposed!: ReviewFileDto | null;
  @ApiProperty() approvalAvailable!: boolean;
  @ApiProperty({ type: String, nullable: true }) approvalBlock!: string | null;
  @ApiProperty({ type: [MediaReviewEventDto] }) history!: MediaReviewEventDto[];
}
