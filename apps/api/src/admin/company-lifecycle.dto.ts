import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const states = ['APPROVED', 'SUSPENDED'] as const;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CompanyLifecycleQueryDto {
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
}

export class CompanyLifecycleInputDto {
  @ApiProperty({ enum: states })
  @IsIn(states)
  expectedStatus!: (typeof states)[number];
  @ApiProperty({ format: 'date-time' })
  @IsISO8601({ strict: true })
  version!: string;
  @ApiProperty({ maxLength: 2000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
  @ApiProperty() @Equals(true) confirmed!: boolean;
}

export class CompanyLifecycleItemDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() publicName!: string;
  @ApiProperty() slug!: string;
  @ApiProperty({ enum: states }) status!: (typeof states)[number];
}

class CompanyLifecycleEventDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) actorId!: string;
  @ApiProperty({ enum: states }) previousStatus!: (typeof states)[number];
  @ApiProperty({ enum: states }) resultingStatus!: (typeof states)[number];
  @ApiProperty() reason!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class CompanyLifecyclePageDto {
  @ApiProperty({ type: [CompanyLifecycleItemDto] })
  items!: CompanyLifecycleItemDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
}

export class CompanyLifecycleDetailDto extends CompanyLifecycleItemDto {
  @ApiProperty({ format: 'date-time' }) version!: string;
  @ApiProperty({ format: 'date-time' }) publishedAt!: string;
  @ApiProperty({ type: [CompanyLifecycleEventDto] })
  history!: CompanyLifecycleEventDto[];
}
