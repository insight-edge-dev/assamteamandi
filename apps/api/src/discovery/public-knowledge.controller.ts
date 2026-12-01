import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import { PublicRoute } from '../common/public-route';
import {
  KnowledgeSitemapEntryDto,
  PublicKnowledgeArticleDto,
  PublicKnowledgePageDto,
  PublicKnowledgeQueryDto,
} from './public-knowledge.dto';
import { PublicKnowledgeService } from './public-knowledge.service';

@ApiTags('Public Knowledge Hub')
@PublicRoute()
@Controller('knowledge')
export class PublicKnowledgeController {
  constructor(private readonly knowledge: PublicKnowledgeService) {}

  @Get('articles')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PublicKnowledgePageDto })
  list(@Query() query: PublicKnowledgeQueryDto) {
    return this.knowledge.list(query);
  }

  @Get('articles/:slug')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PublicKnowledgeArticleDto })
  detail(@Param('slug') slug: string) {
    return this.knowledge.detail(slug);
  }

  @Get('sitemap')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: [KnowledgeSitemapEntryDto] })
  sitemap() {
    return this.knowledge.sitemap();
  }

  @Get('articles/:slug/cover')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiProduces('image/png', 'image/jpeg')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async cover(@Param('slug') slug: string) {
    const { bytes, mimeType } = await this.knowledge.cover(slug);
    return new StreamableFile(bytes, { type: mimeType });
  }
}
