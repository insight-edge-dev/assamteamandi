import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const decisions = ['APPROVED', 'CHANGES_REQUESTED', 'REJECTED'] as const;
const statuses = ['IN_REVIEW', ...decisions] as const;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ProductReviewQueryDto {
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
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  product?: string;
  @ApiPropertyOptional({ enum: statuses })
  @IsOptional()
  @IsIn(statuses)
  status?: (typeof statuses)[number];
}

export class ProductReviewDecisionDto {
  @ApiProperty({ enum: decisions })
  @IsIn(decisions)
  decision!: (typeof decisions)[number];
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
}

class ProductReviewEventDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['PUBLISH', 'ARCHIVE'] }) action!: string;
  @ApiProperty({ enum: statuses }) status!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'date-time' }) submittedAt!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  reviewedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) reviewerId!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
}

class ProductReviewItemDto extends ProductReviewEventDto {
  @ApiProperty() company!: string;
  @ApiProperty() title!: string;
}

class ProductReviewSnapshotDto {
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty() teaType!: string;
  @ApiProperty() origin!: string;
  @ApiProperty({ type: String, nullable: true }) grade!: string | null;
  @ApiProperty({ type: String, nullable: true }) processingMethod!:
    string | null;
  @ApiProperty({ type: 'object', additionalProperties: true })
  specifications!: Record<string, unknown>;
}

class ProductReviewMediaDto {
  @ApiProperty() label!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ type: String, nullable: true }) reviewStatus!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) reviewId!:
    string | null;
}

export class ProductReviewQueueDto {
  @ApiProperty({ type: [ProductReviewItemDto] }) items!: ProductReviewItemDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
}

export class ProductReviewDetailDto extends ProductReviewItemDto {
  @ApiProperty({ type: ProductReviewSnapshotDto, nullable: true })
  current!: ProductReviewSnapshotDto | null;
  @ApiProperty({ type: ProductReviewSnapshotDto, nullable: true })
  proposed!: ProductReviewSnapshotDto | null;
  @ApiProperty({ type: [ProductReviewMediaDto] })
  media!: ProductReviewMediaDto[];
  @ApiProperty({ type: [ProductReviewEventDto] })
  history!: ProductReviewEventDto[];
  @ApiProperty() approvalAvailable!: boolean;
}
