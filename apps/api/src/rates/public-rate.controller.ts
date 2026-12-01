import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { PublicRoute } from '../common/public-route';
import {
  PublicRateDto,
  PublicRatePageDto,
  RateQueryDto,
} from './public-rate.dto';
import { PublicRateService } from './public-rate.service';

@ApiTags('Wholesale rates')
@PublicRoute()
@Controller('rates')
export class PublicRateController {
  constructor(private readonly rates: PublicRateService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PublicRatePageDto })
  list(@Query() query: RateQueryDto) {
    return this.rates.list(query);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PublicRateDto })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.rates.detail(id);
  }
}
