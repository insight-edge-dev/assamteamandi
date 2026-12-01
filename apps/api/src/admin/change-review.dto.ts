import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  Equals,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
} from 'class-validator';

export enum ChangeKind {
  revisions = 'revisions',
  contacts = 'contacts',
}
const decisions = ['APPROVED', 'CHANGES_REQUESTED', 'REJECTED'] as const;

export class ChangeDecisionDto {
  @ApiProperty({ enum: decisions })
  @IsIn(decisions)
  decision!: (typeof decisions)[number];
  @ApiProperty()
  @IsString()
  @Length(1, 32)
  version!: string;
  @ApiProperty()
  @Equals(true)
  confirmed!: boolean;
  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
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

export class ChangeHistoryDto {
  @ApiProperty() id!: string;
  @ApiProperty() version!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ type: String, nullable: true }) submittedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) reviewedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({ type: String, nullable: true }) reviewerId!: string | null;
}

export class ChangeQueueItemDto extends ChangeHistoryDto {
  @ApiProperty() company!: string;
  @ApiProperty({ type: String, nullable: true }) channel!: string | null;
}

export class ChangeQueueDto {
  @ApiProperty({ type: [ChangeQueueItemDto] }) items!: ChangeQueueItemDto[];
  @ApiProperty() page!: number;
  @ApiProperty() total!: number;
}

class ChangeFieldDto {
  @ApiProperty() field!: string;
  @ApiProperty() current!: string;
  @ApiProperty() proposed!: string;
}

class ChangeEvidenceDto {
  @ApiProperty() id!: string;
  @ApiProperty() kind!: string;
  @ApiProperty() scanStatus!: string;
}

export class ChangeDetailDto extends ChangeQueueItemDto {
  @ApiProperty({ type: [ChangeFieldDto] }) changes!: ChangeFieldDto[];
  @ApiProperty({ type: [ChangeHistoryDto] }) history!: ChangeHistoryDto[];
  @ApiProperty({ type: [ChangeEvidenceDto] }) evidence!: ChangeEvidenceDto[];
  @ApiProperty() approvalAvailable!: boolean;
}
