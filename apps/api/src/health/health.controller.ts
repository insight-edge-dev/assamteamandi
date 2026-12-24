import { Controller, Get, Header, Res } from '@nestjs/common';
import { PublicRoute } from '../common/public-route';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { DatabaseService } from '../database/database.module';
import { MarketplaceAuth } from '../auth/self-hosted/marketplace-auth';
import { HealthDto, ReadinessDto } from './health.dto';

@ApiTags('Health')
@Controller('health')
@PublicRoute()
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    private readonly marketplace: MarketplaceAuth,
  ) {}

  @Get()
  @ApiOperation({
    operationId: 'getHealth',
    summary: 'API liveness; does not assert database readiness',
  })
  @ApiOkResponse({ type: HealthDto })
  getHealth(): HealthDto {
    return { status: 'ok', service: 'assam-tea-mandi-api' };
  }

  /**
   * Readiness, separate from liveness (S82, S81 finding C). Coarse verdicts
   * only: no host names, error text or credentials. Production is ready only
   * with a working database and an email transport that connects and
   * authenticates; this probe never sends mail and does not mean delivery
   * was live-verified.
   */
  @Get('ready')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'getReadiness',
    summary: 'Readiness: database and email transport (503 when not ready)',
  })
  @ApiOkResponse({ type: ReadinessDto })
  async getReadiness(
    @Res({ passthrough: true }) response: Response,
  ): Promise<ReadinessDto> {
    const [database, email] = await Promise.all([
      this.db.client.$queryRaw`SELECT 1`.then(
        () => 'ok' as const,
        () => 'fail' as const,
      ),
      this.marketplace.emailReadiness(),
    ]);
    const production = process.env.DEPLOYMENT_ENV === 'production';
    const ready =
      database === 'ok' &&
      (email === 'ok' || (!production && email === 'not_configured'));
    if (!ready) response.status(503);
    return {
      status: ready ? 'ready' : 'not_ready',
      checks: { database, email },
    };
  }
}
