import { Controller, Get } from '@nestjs/common';
import { PublicRoute } from '../common/public-route';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DiscoveryService } from './discovery.service';
import { RegionDto, TaxonomyDto, TeaTypeDto, TermDto } from './response.dto';

@ApiTags('Taxonomy')
@Controller('taxonomy')
@PublicRoute()
export class TaxonomyController {
  constructor(private readonly discovery: DiscoveryService) {}
  @Get()
  @ApiOperation({ operationId: 'getTaxonomy' })
  @ApiOkResponse({ type: TaxonomyDto })
  all() {
    return this.discovery.taxonomy();
  }
  @Get('roles') @ApiOkResponse({ type: [TermDto] }) async roles() {
    return (await this.all()).roles;
  }
  @Get('tea-types') @ApiOkResponse({ type: [TeaTypeDto] }) async types() {
    return (await this.all()).teaTypes;
  }
  @Get('processing-methods')
  @ApiOkResponse({ type: [TermDto] })
  async processing() {
    return (await this.all()).processingMethods;
  }
  @Get('grades') @ApiOkResponse({ type: [TermDto] }) async grades() {
    return (await this.all()).grades;
  }
  @Get('regions') @ApiOkResponse({ type: [RegionDto] }) async regions() {
    return (await this.all()).regions;
  }
}
