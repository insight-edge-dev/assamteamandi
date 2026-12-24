import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
export class CreateOrganizationDraftDto {
  @ApiProperty({ minLength: 2, maxLength: 180 })
  @IsString()
  @Length(2, 180)
  publicName!: string;
  @ApiProperty({ minLength: 2, maxLength: 220 })
  @IsString()
  @Length(2, 220)
  legalName!: string;
  @ApiProperty({ minLength: 2, maxLength: 120 })
  @IsString()
  @Length(2, 120)
  city!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() regionId!: string;
  @ApiProperty({ pattern: '^[A-Z]{2}$' })
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;
}
export class InitialReviewDto {
  @ApiProperty({
    enum: ['IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED'],
  })
  status!: string;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
}

export class OrganizationDraftDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() publicName!: string;
  @ApiProperty() legalName!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() city!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ type: [String] }) capabilities!: string[];
  @ApiProperty({ format: 'uuid' }) regionId!: string;
  @ApiProperty() countryCode!: string;
  @ApiProperty({
    enum: [
      'DRAFT',
      'IN_REVIEW',
      'APPROVED',
      'REJECTED',
      'SUSPENDED',
      'ARCHIVED',
    ],
  })
  status!: string;
  @ApiProperty({ enum: ['OWNER', 'EDITOR'] }) role!: string;
  @ApiPropertyOptional({ type: InitialReviewDto })
  initialReview?: InitialReviewDto;
}

export class UpdateOrganizationDraftDto {
  @ApiProperty({ minLength: 2, maxLength: 180 })
  @IsString()
  @Length(2, 180)
  publicName!: string;
  @ApiProperty({ minLength: 2, maxLength: 220 })
  @IsString()
  @Length(2, 220)
  legalName!: string;
  @ApiProperty({ minLength: 2, maxLength: 120 })
  @IsString()
  @Length(2, 120)
  city!: string;
  @ApiProperty({ maxLength: 6000 })
  @IsString()
  @Length(0, 6000)
  description!: string;
  @ApiProperty({ type: [String], maxItems: 12 })
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @Length(2, 120, { each: true })
  capabilities!: string[];
}

export class StudioTeaInputDto {
  @ApiProperty({ minLength: 2, maxLength: 180 })
  @IsString()
  @Length(2, 180)
  title!: string;
  @ApiProperty({ maxLength: 6000 })
  @IsString()
  @Length(0, 6000)
  description!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() teaTypeId!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() originId!: string;
  @ApiProperty({ format: 'uuid', required: false })
  @IsOptional()
  @IsUUID()
  gradeId?: string;
  @ApiProperty({ format: 'uuid', required: false })
  @IsOptional()
  @IsUUID()
  processingMethodId?: string;
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'string' },
  })
  @IsOptional()
  @IsObject()
  specifications?: Record<string, string>;
}

export class StudioTeaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) organizationId!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ format: 'uuid' }) teaTypeId!: string;
  @ApiProperty({ format: 'uuid' }) originId!: string;
  @ApiProperty({ format: 'uuid', nullable: true }) gradeId!: string | null;
  @ApiProperty({ format: 'uuid', nullable: true }) processingMethodId!:
    string | null;
  @ApiProperty({
    enum: [
      'DRAFT',
      'IN_REVIEW',
      'APPROVED',
      'REJECTED',
      'SUSPENDED',
      'ARCHIVED',
    ],
  })
  status!: string;
  @ApiProperty({ type: 'object', additionalProperties: true })
  specifications!: Record<string, unknown>;
  @ApiPropertyOptional({ enum: ['PUBLISH', 'ARCHIVE'] })
  reviewAction?: string;
  @ApiPropertyOptional({
    enum: [
      'DRAFT',
      'IN_REVIEW',
      'APPROVED',
      'REJECTED',
      'CHANGES_REQUESTED',
      'WITHDRAWN',
    ],
  })
  reviewStatus?: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  reviewReason?: string | null;
}

export class StudioContactInputDto {
  @ApiProperty({ minLength: 3, maxLength: 1000 })
  @IsString()
  @Length(3, 1000)
  destination!: string;
}
export class StudioContactAvailabilityDto {
  @ApiProperty({
    description: 'true shows the approved channel; false hides it.',
  })
  @IsBoolean()
  enabled!: boolean;
}
export class StudioContactDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['WHATSAPP', 'PHONE', 'EMAIL', 'WEBSITE'] })
  kind!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({
    enum: [
      'DRAFT',
      'IN_REVIEW',
      'APPROVED',
      'REJECTED',
      'SUSPENDED',
      'ARCHIVED',
    ],
  })
  status!: string;
  @ApiProperty() configured!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    enum: ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED'],
  })
  pendingStatus!: string | null;
  @ApiPropertyOptional({ enum: ['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'] })
  reviewStatus?: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  reviewReason?: string | null;
}

export class StudioClassificationsDto {
  @ApiProperty({ type: [String], format: 'uuid', maxItems: 8 })
  @IsArray()
  @ArrayMaxSize(8)
  @IsUUID('all', { each: true })
  roleIds!: string[];
  @ApiProperty({ type: [String], format: 'uuid', maxItems: 16 })
  @IsArray()
  @ArrayMaxSize(16)
  @IsUUID('all', { each: true })
  teaTypeIds!: string[];
  @ApiProperty({ type: [String], format: 'uuid', maxItems: 16 })
  @IsArray()
  @ArrayMaxSize(16)
  @IsUUID('all', { each: true })
  processingMethodIds!: string[];
}

export class SaveOrganizationRevisionDto extends UpdateOrganizationDraftDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() regionId!: string;
  @ApiProperty({ pattern: '^[A-Z]{2}$' })
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;
  @ApiProperty({ type: [String], maxItems: 8 })
  @IsArray()
  @ArrayMaxSize(8)
  @IsUUID('all', { each: true })
  roleIds!: string[];
  @ApiProperty({ type: [String], maxItems: 16 })
  @IsArray()
  @ArrayMaxSize(16)
  @IsUUID('all', { each: true })
  teaTypeIds!: string[];
  @ApiProperty({ type: [String], maxItems: 16 })
  @IsArray()
  @ArrayMaxSize(16)
  @IsUUID('all', { each: true })
  processingMethodIds!: string[];
}

export class OrganizationRevisionDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) organizationId!: string;
  @ApiProperty() version!: number;
  @ApiProperty({
    enum: ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED'],
  })
  status!: string;
  @ApiProperty() publicName!: string;
  @ApiProperty() legalName!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ type: [String] }) capabilities!: string[];
  @ApiProperty() city!: string;
  @ApiProperty({ format: 'uuid' }) regionId!: string;
  @ApiProperty() countryCode!: string;
  @ApiProperty({ type: [String] }) roleIds!: string[];
  @ApiProperty({ type: [String] }) teaTypeIds!: string[];
  @ApiProperty({ type: [String] }) processingMethodIds!: string[];
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  submittedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) reviewReason!: string | null;
}
export class OrganizationRevisionResponseDto {
  @ApiProperty({ type: OrganizationRevisionDto, nullable: true })
  revision!: OrganizationRevisionDto | null;
}

export class StudioEvidenceDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['BUSINESS_IDENTITY', 'REPRESENTATIVE_AUTHORITY'] })
  kind!: string;
  @ApiProperty() originalFileName!: string;
  @ApiProperty({ enum: ['application/pdf', 'image/jpeg', 'image/png'] })
  mimeType!: string;
  @ApiProperty() byteSize!: number;
  @ApiProperty({ enum: ['PENDING', 'ACCEPTED', 'REJECTED'] })
  scanStatus!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class StudioSubmissionDto {
  @ApiProperty({ enum: ['IN_REVIEW', 'APPROVED'] })
  organizationStatus!: string;
  @ApiProperty({ type: String, nullable: true, enum: ['IN_REVIEW'] })
  revisionStatus!: string | null;
  @ApiProperty() contactProposalsInReview!: number;
}
