import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { PublicRoute } from '../common/public-route';
import {
  PublicReferenceRatePageDto,
  ReferenceRateQueryDto,
} from './reference-rate.dto';
import { ReferenceRateService } from './reference-rate.service';

@ApiTags('Wholesale rates')
@PublicRoute()
@Controller('reference-rates')
export class PublicReferenceRateController {
  constructor(private readonly rates: ReferenceRateService) {}

  /**
   * Published external reference prices with source attribution. `period`
   * defaults to entries valid today (Asia/Kolkata); expired entries are only
   * returned with `period=past` and are marked `current: false`.
   */
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PublicReferenceRatePageDto })
  list(@Query() query: ReferenceRateQueryDto) {
    return this.rates.publicList(query);
  }
}
