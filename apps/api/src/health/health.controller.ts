import { Controller, Get } from '@nestjs/common';
import { PublicRoute } from '../common/public-route';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthDto } from './health.dto';

@ApiTags('Health')
@Controller('health')
@PublicRoute()
export class HealthController {
  @Get()
  @ApiOperation({
    operationId: 'getHealth',
    summary: 'API liveness; does not assert database readiness',
  })
  @ApiOkResponse({ type: HealthDto })
  getHealth(): HealthDto {
    return { status: 'ok', service: 'assam-tea-mandi-api' };
  }
}
