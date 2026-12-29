import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module';
import { DiscoveryModule } from './discovery/discovery.module';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { ClientThrottlerGuard, publicLimit } from './common/client-throttle';
import { AuthModule } from './auth/auth.module';
import { ContactModule } from './contact/contact.controller';
import { StudioModule } from './studio/studio.controller';
import { AdminModule } from './admin/admin.controller';
import { AccountModule } from './account/account.controller';

@Module({
  imports: [
    AuthModule,
    ContactModule,
    StudioModule,
    AdminModule,
    AccountModule,
    HealthModule,
    DiscoveryModule,
    ThrottlerModule.forRoot([{ ttl: 60000, limit: publicLimit() }]),
  ],
  providers: [{ provide: APP_GUARD, useClass: ClientThrottlerGuard }],
})
export class AppModule {}
