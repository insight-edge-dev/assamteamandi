import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorDto } from '../common/error.dto';
import { PublicRoute } from '../common/public-route';
import { DiscoveryService } from './discovery.service';
import {
  CompanySlugDto,
  CompanyQueryDto,
  TeaQueryDto,
  ProductSlugDto,
} from './query.dto';
import {
  CompanyDetailDto,
  CompanyListDto,
  TeaDetailDto,
  TeaListDto,
} from './response.dto';

@ApiTags('Public discovery')
@ApiResponse({
  status: 422,
  description: 'Invalid query/path input',
  type: ErrorDto,
})
@ApiResponse({
  status: 429,
  description: 'Public API rate limit exceeded',
  type: ErrorDto,
})
@Controller()
@PublicRoute()
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Get('companies')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'listCompanies' })
  @ApiOkResponse({ type: CompanyListDto })
  companies(@Query() query: CompanyQueryDto) {
    return this.discovery.companies(query);
  }

  @Get('companies/:companySlug')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'getCompany',
    description:
      'Current or historical slug. Response contains current canonical slug.',
  })
  @ApiOkResponse({ type: CompanyDetailDto })
  @ApiResponse({
    status: 404,
    description: 'Missing or unpublished supplier',
    type: ErrorDto,
  })
  company(@Param() params: CompanySlugDto) {
    return this.discovery.company(params.companySlug);
  }

  @Get('companies/:companySlug/teas/:productSlug')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'getTea',
    description:
      'Supplier-scoped current/historical slugs; response contains current canonical slugs.',
  })
  @ApiOkResponse({ type: TeaDetailDto })
  @ApiResponse({
    status: 404,
    description: 'Missing or unpublished supplier/product',
    type: ErrorDto,
  })
  tea(@Param() params: ProductSlugDto) {
    return this.discovery.tea(params.companySlug, params.productSlug);
  }

  @Get('teas')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'listTeas' })
  @ApiOkResponse({ type: TeaListDto })
  teas(@Query() query: TeaQueryDto) {
    return this.discovery.teas(query);
  }
}
