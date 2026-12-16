import type { INestApplication } from '@nestjs/common';
import { getStorageToken } from '@nestjs/throttler';

/**
 * Starts a fresh per-minute route throttle window for in-process tests, so a
 * test's 429s do not depend on how many requests earlier tests made.
 *
 * Uses the storage service's own sweep with a far-future clock, which removes
 * both the records and their hit timestamps together. The sweep is private in
 * @nestjs/throttler 6.x; fail loudly if an upgrade removes it rather than
 * silently keep stale counts. Database-backed quotas (sign-in attempts, OTP
 * sends) are separate and unaffected.
 */
export function resetRouteThrottles(app: INestApplication): void {
  const storage = app.get(getStorageToken()) as {
    evictIdleRecords?: (now: number) => void;
  };
  if (typeof storage.evictIdleRecords !== 'function')
    throw new Error('Throttler storage no longer exposes its sweep method');
  storage.evictIdleRecords(Number.MAX_SAFE_INTEGER);
}
