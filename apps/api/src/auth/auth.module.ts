import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from '../database/database.module';
import { AuthSessions } from './auth-sessions';
import { SessionInfrastructure } from './session-infrastructure';
import { AuthGuard, CsrfGuard } from './auth.guards';
import { AuthController } from './auth.controller';
import { MeController } from './me.controller';
import { ContactModule } from '../contact/contact.controller';
import {
  MarketplaceAuth,
  marketplaceDelivery,
} from './self-hosted/marketplace-auth';

@Module({
  imports: [DatabaseModule, ContactModule],
  controllers: [AuthController, MeController],
  providers: [
    AuthSessions,
    SessionInfrastructure,
    marketplaceDelivery,
    MarketplaceAuth,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
  exports: [AuthSessions, SessionInfrastructure, MarketplaceAuth],
})
export class AuthModule {}
