import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

const units = ['KG', 'TONNE'] as const;
const pricePattern = /^\d{1,10}(?:\.\d{1,4})?$/;
const quantityPattern = /^\d{1,11}(?:\.\d{1,3})?$/;
const datePattern = /^[1-9]\d{3}-\d{2}-\d{2}$/;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const optionalText = (input: { value: unknown }) =>
  trim(input) === '' ? null : trim(input);

export class StudioRateInputDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() teaTypeId!: string;
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  gradeId?: string | null;
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  productId?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80 })
  @Transform(optionalText)
  @IsOptional()
  @IsString()
  @MaxLength(80)
  sku?: string | null;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    pattern: pricePattern.source,
  })
  @Transform(optionalText)
  @IsOptional()
  @Matches(pricePattern)
  priceInrPerKg?: string | null;
  @ApiProperty({ pattern: quantityPattern.source })
  @Transform(trim)
  @Matches(quantityPattern)
  minimumQuantity!: string;
  @ApiProperty({ enum: units })
  @IsIn(units)
  minimumUnit!: (typeof units)[number];
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 1000 })
  @Transform(optionalText)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
  @ApiProperty({ format: 'date' }) @Matches(datePattern) validFrom!: string;
  @ApiProperty({ format: 'date' }) @Matches(datePattern) validUntil!: string;
}

class ApprovedRateDto {
  @ApiProperty({ type: String, nullable: true }) priceInrPerKg!: string | null;
  @ApiProperty() minimumQuantity!: string;
  @ApiProperty({ enum: units }) minimumUnit!: string;
  @ApiProperty({ format: 'date' }) validFrom!: string;
  @ApiProperty({ format: 'date' }) validUntil!: string;
  @ApiProperty() expired!: boolean;
}

export class StudioRateDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) organizationId!: string;
  @ApiProperty({ format: 'uuid' }) teaTypeId!: string;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) gradeId!:
    string | null;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) productId!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) sku!: string | null;
  @ApiProperty({ type: String, nullable: true }) priceInrPerKg!: string | null;
  @ApiProperty({ enum: ['INR'] }) currency!: 'INR';
  @ApiProperty() minimumQuantity!: string;
  @ApiProperty({ enum: units }) minimumUnit!: string;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ format: 'date' }) validFrom!: string;
  @ApiProperty({ format: 'date' }) validUntil!: string;
  @ApiProperty({
    enum: [
      'DRAFT',
      'IN_REVIEW',
      'APPROVED',
      'CHANGES_REQUESTED',
      'REJECTED',
      'EXPIRED',
      'ARCHIVED',
    ],
  })
  status!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  lastConfirmedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiProperty() canEdit!: boolean;
  @ApiProperty() canSubmit!: boolean;
  @ApiProperty() canWithdraw!: boolean;
  @ApiProperty() canArchive!: boolean;
  @ApiProperty() canRevise!: boolean;
  @ApiProperty() canUnpublish!: boolean;
  @ApiProperty({ type: String, nullable: true }) reviewerReason!: string | null;
  @ApiProperty({ type: ApprovedRateDto, nullable: true })
  currentApproved!: ApprovedRateDto | null;
}
