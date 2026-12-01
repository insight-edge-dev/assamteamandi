import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from '../database/database.module';
import { AuthProvider } from './provider';
import { SupabaseAuthProvider } from './supabase.provider';
import { JwtVerifier } from './jwt-verifier';
import { AuthSessions } from './auth-sessions';
import { SessionInfrastructure } from './session-infrastructure';
import { AuthIdentityService } from './auth-identity.service';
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
    { provide: AuthProvider, useClass: SupabaseAuthProvider },
    JwtVerifier,
    AuthSessions,
    SessionInfrastructure,
    AuthIdentityService,
    marketplaceDelivery,
    MarketplaceAuth,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
  exports: [
    AuthProvider,
    AuthSessions,
    SessionInfrastructure,
    AuthIdentityService,
    JwtVerifier,
  ],
})
export class AuthModule {}
