import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

export class StudioMediaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['LOGO', 'COVER', 'GALLERY', 'PRODUCT', 'BROCHURE'] })
  category!: string;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) productId!:
    string | null;
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  replacesAssetId!: string | null;
  @ApiProperty({
    enum: [
      'DRAFT',
      'IN_REVIEW',
      'APPROVED',
      'REJECTED',
      'CHANGES_REQUESTED',
      'RETIRED',
    ],
  })
  status!: string;
  @ApiProperty() originalFileName!: string;
  @ApiProperty() mimeType!: string;
  @ApiProperty() byteSize!: number;
  @ApiProperty({ type: Number, nullable: true }) width!: number | null;
  @ApiProperty({ type: Number, nullable: true }) height!: number | null;
  @ApiProperty() altText!: string;
  @ApiProperty() sortOrder!: number;
  @ApiProperty() isPrimary!: boolean;
  @ApiProperty() removalRequested!: boolean;
  @ApiPropertyOptional() reviewAction?: string;
  @ApiPropertyOptional() reviewStatus?: string;
  @ApiPropertyOptional({ type: String, nullable: true }) reviewReason?:
    string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class StudioMediaOrderDto {
  @ApiProperty({ minimum: 0, maximum: 1000 })
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder!: number;
  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}
