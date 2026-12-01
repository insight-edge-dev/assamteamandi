import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { DiscoveryQueryDto } from '../discovery/query.dto';
import { PageDto, TermDto } from '../discovery/response.dto';

const sortValues = ['recent', 'expiring', 'price'] as const;
export class RateQueryDto extends PickType(DiscoveryQueryDto, [
  'q',
  'type',
  'grade',
  'region',
  'origin',
  'company',
  'page',
  'limit',
] as const) {
  @ApiPropertyOptional({ enum: sortValues, default: 'recent' })
  @IsOptional()
  @IsIn(sortValues)
  sort: (typeof sortValues)[number] = 'recent';
  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  priced?: 'true' | 'false';
}

class RateSupplierDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() publicName!: string;
  @ApiProperty() city!: string;
  @ApiProperty({ type: TermDto }) region!: TermDto;
}

class RateProductDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: TermDto }) origin!: TermDto;
}

export class PublicRateDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: RateSupplierDto }) supplier!: RateSupplierDto;
  @ApiProperty({ type: RateProductDto, nullable: true })
  product!: RateProductDto | null;
  @ApiProperty({ type: TermDto }) teaType!: TermDto;
  @ApiProperty({ type: TermDto, nullable: true }) grade!: TermDto | null;
  @ApiProperty({ type: String, nullable: true }) sku!: string | null;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ type: String, nullable: true }) priceInrPerKg!: string | null;
  @ApiProperty({ enum: ['INR'] }) currency!: 'INR';
  @ApiProperty() minimumQuantity!: string;
  @ApiProperty({ enum: ['KG', 'TONNE'] }) minimumUnit!: 'KG' | 'TONNE';
  @ApiProperty({ format: 'date' }) validFrom!: string;
  @ApiProperty({ format: 'date' }) validUntil!: string;
  @ApiProperty({ format: 'date-time' }) lastConfirmedAt!: string;
}

export class PublicRatePageDto extends PageDto {
  @ApiProperty({ type: [PublicRateDto] }) items!: PublicRateDto[];
}
