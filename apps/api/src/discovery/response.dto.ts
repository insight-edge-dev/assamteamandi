import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TermDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String }) slug!: string;
  @ApiProperty({ type: String }) name!: string;
}

export class RegionDto extends TermDto {
  @ApiProperty({ type: String }) countryCode!: string;
  @ApiProperty({ type: String }) description!: string;
  @ApiProperty({ type: String, nullable: true }) parentId!: string | null;
}

export class TeaTypeDto extends TermDto {
  @ApiProperty({ type: String }) description!: string;
}

export class TaxonomyDto {
  @ApiProperty({ type: [TermDto] }) roles!: TermDto[];
  @ApiProperty({ type: [TeaTypeDto] }) teaTypes!: TeaTypeDto[];
  @ApiProperty({ type: [TermDto] }) processingMethods!: TermDto[];
  @ApiProperty({ type: [TermDto] }) grades!: TermDto[];
  @ApiProperty({ type: [RegionDto] }) regions!: RegionDto[];
}

export class PublicMediaDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String }) url!: string;
  @ApiProperty({ type: String }) altText!: string;
  @ApiProperty({ type: String }) mimeType!: string;
  @ApiProperty({ type: Number, nullable: true }) width!: number | null;
  @ApiProperty({ type: Number, nullable: true }) height!: number | null;
  @ApiProperty({ type: String, nullable: true }) credit!: string | null;
  @ApiPropertyOptional({ type: String }) purpose?: string;
}

export class SupplierDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String }) slug!: string;
  @ApiProperty({ type: String }) publicName!: string;
  @ApiProperty({ type: String }) city!: string;
  @ApiProperty({ type: RegionDto }) region!: RegionDto;
  @ApiProperty({ type: Boolean }) isDemo!: boolean;
  @ApiProperty({ type: Boolean }) verified!: boolean;
}

export class CompanyCardDto extends SupplierDto {
  @ApiProperty({ type: String }) excerpt!: string;
  @ApiProperty({ type: [TermDto] }) roles!: TermDto[];
  @ApiProperty({ type: [TermDto] }) teaTypes!: TermDto[];
  @ApiProperty({ type: [TermDto] }) processingMethods!: TermDto[];
  @ApiProperty({ type: [PublicMediaDto] }) media!: PublicMediaDto[];
  @ApiProperty({ type: Number }) productCount!: number;
}

export class TeaCardDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String }) slug!: string;
  @ApiProperty({ type: String }) title!: string;
  @ApiProperty({ type: String }) excerpt!: string;
  @ApiProperty({ type: SupplierDto }) supplier!: SupplierDto;
  @ApiProperty({ type: TermDto }) teaType!: TermDto;
  @ApiProperty({ type: TermDto, nullable: true })
  processingMethod!: TermDto | null;
  @ApiProperty({ type: TermDto, nullable: true }) grade!: TermDto | null;
  @ApiProperty({ type: RegionDto }) origin!: RegionDto;
  @ApiProperty({ type: [PublicMediaDto] }) media!: PublicMediaDto[];
}

export class CompanyDetailDto extends CompanyCardDto {
  @ApiProperty({ type: String }) description!: string;
  @ApiProperty({ type: [String] }) capabilities!: string[];
  @ApiProperty({ type: [TeaCardDto] }) products!: TeaCardDto[];
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: string;
}

export class TeaDetailDto extends TeaCardDto {
  @ApiProperty({ type: String }) description!: string;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } })
  specifications!: Record<string, string>;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: string;
}

export class PageDto {
  @ApiProperty({ type: Number }) page!: number;
  @ApiProperty({ type: Number }) limit!: number;
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: Number }) pages!: number;
}
export class CompanyListDto extends PageDto {
  @ApiProperty({ type: [CompanyCardDto] }) items!: CompanyCardDto[];
}
export class TeaListDto extends PageDto {
  @ApiProperty({ type: [TeaCardDto] }) items!: TeaCardDto[];
}
