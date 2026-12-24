import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module';
import { DiscoveryModule } from './discovery/discovery.module';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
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
    ThrottlerModule.forRoot([
      { ttl: 60000, limit: Number(process.env.PUBLIC_RATE_LIMIT ?? 300) },
    ]),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
