import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  Equals,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';
import { StudioRateDto } from '../studio/studio-rate.dto';
import { ProductReviewQueryDto } from './product-review.dto';

const reviewStatuses = [
  'IN_REVIEW',
  'APPROVED',
  'CHANGES_REQUESTED',
  'REJECTED',
  'WITHDRAWN',
] as const;

export class RateReviewQueryDto extends OmitType(ProductReviewQueryDto, [
  'status',
]) {
  @ApiPropertyOptional({ enum: reviewStatuses })
  @IsOptional()
  @IsIn(reviewStatuses)
  status?: (typeof reviewStatuses)[number];
}

export class RateReviewSnapshotDto extends OmitType(StudioRateDto, [
  'id',
  'organizationId',
  'status',
  'currency',
  'lastConfirmedAt',
  'createdAt',
  'updatedAt',
  'canEdit',
  'canSubmit',
  'canWithdraw',
  'canArchive',
  'canRevise',
  'canUnpublish',
  'reviewerReason',
  'currentApproved',
]) {
  @ApiProperty() teaType!: string;
  @ApiProperty({ type: String, nullable: true }) grade!: string | null;
  @ApiProperty({ type: String, nullable: true }) productTitle!: string | null;
}

class RateReviewEventDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: reviewStatuses }) status!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'date-time' }) submittedAt!: string;
  @ApiProperty({ format: 'uuid' }) submittedById!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  reviewedAt!: string | null;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) reviewerId!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
}

class RateReviewItemDto extends RateReviewEventDto {
  @ApiProperty({ format: 'uuid' }) rateId!: string;
  @ApiProperty() company!: string;
  @ApiProperty() title!: string;
}

export class RateReviewQueueDto {
  @ApiProperty({ type: [RateReviewItemDto] }) items!: RateReviewItemDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
}

export class RateReviewDetailDto extends RateReviewItemDto {
  @ApiProperty({ type: RateReviewSnapshotDto, nullable: true })
  current!: RateReviewSnapshotDto | null;
  @ApiProperty({ type: RateReviewSnapshotDto })
  proposed!: RateReviewSnapshotDto;
  @ApiProperty({ type: [RateReviewEventDto] }) history!: RateReviewEventDto[];
  @ApiProperty() approvalAvailable!: boolean;
}

export class RateTakedownDto {
  @ApiProperty({
    minLength: 3,
    maxLength: 2000,
    description:
      'Why the published quote is being removed. Kept in the audit record.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(3, 2000)
  @Matches(/^[^\0]*$/)
  reason!: string;
  @ApiProperty()
  @Equals(true)
  confirmed!: boolean;
}
