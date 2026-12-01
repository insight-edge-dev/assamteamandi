import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthRequest } from '../auth/auth.guards';
import { StudioRateDto, StudioRateInputDto } from './studio-rate.dto';
import { StudioRateService } from './studio-rate.service';

@ApiTags('Manufacturer Studio')
@ApiBearerAuth()
@ApiCookieAuth('web-session')
@Controller('studio/organizations/:id/rates')
export class StudioRateController {
  constructor(private readonly rates: StudioRateService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: [StudioRateDto] })
  list(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.rates.list(req.principal!, id);
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiCreatedResponse({ type: StudioRateDto })
  create(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: StudioRateInputDto,
  ) {
    return this.rates.save(req.principal!, id, input);
  }

  @Patch(':rateId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: StudioRateDto })
  update(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('rateId', ParseUUIDPipe) rateId: string,
    @Body() input: StudioRateInputDto,
  ) {
    return this.rates.save(req.principal!, id, input, rateId);
  }

  @Post(':rateId/submit')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  @ApiOkResponse({ type: StudioRateDto })
  submit(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('rateId', ParseUUIDPipe) rateId: string,
  ) {
    return this.rates.changeStatus(req.principal!, id, rateId, 'submit');
  }

  @Post(':rateId/withdraw')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  @ApiOkResponse({ type: StudioRateDto })
  withdraw(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('rateId', ParseUUIDPipe) rateId: string,
  ) {
    return this.rates.changeStatus(req.principal!, id, rateId, 'withdraw');
  }

  @Delete(':rateId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: StudioRateDto })
  archive(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('rateId', ParseUUIDPipe) rateId: string,
  ) {
    return this.rates.changeStatus(req.principal!, id, rateId, 'archive');
  }

  @Post(':rateId/unpublish')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  @ApiOkResponse({ type: StudioRateDto })
  unpublish(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('rateId', ParseUUIDPipe) rateId: string,
  ) {
    return this.rates.changeStatus(req.principal!, id, rateId, 'unpublish');
  }
}
