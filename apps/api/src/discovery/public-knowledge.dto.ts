import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { DiscoveryQueryDto } from './query.dto';
import { PageDto } from './response.dto';

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class PublicKnowledgeQueryDto extends PickType(DiscoveryQueryDto, [
  'q',
  'page',
  'limit',
] as const) {
  @ApiPropertyOptional({ maxLength: 100, pattern: slug.source })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Matches(slug)
  category?: string;
  @ApiPropertyOptional({ maxLength: 100, pattern: slug.source })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Matches(slug)
  tag?: string;
}

class KnowledgePublicTermDto {
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
}

class KnowledgeCoverDto {
  @ApiProperty() alt!: string;
  @ApiProperty() width!: number;
  @ApiProperty() height!: number;
}

export class KnowledgeSitemapEntryDto {
  @ApiProperty() slug!: string;
  @ApiProperty({ format: 'date-time' }) lastReviewedAt!: string;
}

class PublicKnowledgeCardDto extends KnowledgeSitemapEntryDto {
  @ApiProperty() title!: string;
  @ApiProperty() summary!: string;
  @ApiProperty({ format: 'date-time' }) publishedAt!: string;
  @ApiProperty({ type: KnowledgePublicTermDto })
  category!: KnowledgePublicTermDto;
  @ApiProperty({ type: KnowledgeCoverDto, nullable: true })
  cover!: KnowledgeCoverDto | null;
}

class PublicKnowledgeBlockDto {
  @ApiProperty({ enum: ['heading', 'paragraph'] }) kind!:
    'heading' | 'paragraph';
  @ApiProperty() text!: string;
}

class PublicKnowledgeSourceDto {
  @ApiProperty() label!: string;
  @ApiProperty({ format: 'uri' }) url!: string;
}

class PublicKnowledgeAuthorDto {
  @ApiProperty({
    description:
      'Public byline. Platform-authored articles show the editorial team; no account data is exposed.',
    example: 'Assam Tea Mandi Editorial Team',
  })
  name!: string;
  @ApiProperty({
    enum: ['EDITORIAL_TEAM'],
    description:
      'Kind of byline. Only the editorial team exists today; named authors may be added later.',
  })
  kind!: 'EDITORIAL_TEAM';
}

export class PublicKnowledgeArticleDto extends PublicKnowledgeCardDto {
  @ApiProperty({ type: PublicKnowledgeAuthorDto })
  author!: PublicKnowledgeAuthorDto;
  @ApiProperty({ type: [KnowledgePublicTermDto] })
  tags!: KnowledgePublicTermDto[];
  @ApiProperty({ type: [PublicKnowledgeBlockDto] })
  blocks!: PublicKnowledgeBlockDto[];
  @ApiProperty({ type: [PublicKnowledgeSourceDto] })
  sources!: PublicKnowledgeSourceDto[];
  @ApiProperty({ type: [PublicKnowledgeCardDto] })
  related!: PublicKnowledgeCardDto[];
}

export class PublicKnowledgePageDto extends PageDto {
  @ApiProperty({ type: [PublicKnowledgeCardDto] })
  items!: PublicKnowledgeCardDto[];
  @ApiProperty({ type: [KnowledgePublicTermDto] })
  categories!: KnowledgePublicTermDto[];
  @ApiProperty({ type: [KnowledgePublicTermDto] })
  tags!: KnowledgePublicTermDto[];
}
