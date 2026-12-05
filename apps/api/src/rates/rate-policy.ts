import type { Prisma } from '../generated/prisma/client';
import {
  deploymentEnvironment,
  publicOrganizationWhere,
  publicProductWhere,
} from '../discovery/public-policy';

const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export const dateOnly = (value: Date) => value.toISOString().slice(0, 10);
export const rateCalendarDay = (now = new Date()) => calendar.format(now);

let stagingOpenedAt: number | undefined;

function rateDiscoveryEnabled(intentCreatedAt?: Date) {
  const deployment = deploymentEnvironment();
  if (
    deployment === 'staging' &&
    process.env.STAGING_WHOLESALE_RATES === 'enabled'
  ) {
    // Each API process opens a new staging window. Earlier intents stay stale
    // through a rollback and restart, even when the same opt-in is set again.
    stagingOpenedAt ??= Date.now();
    return !intentCreatedAt || intentCreatedAt.getTime() > stagingOpenedAt;
  }
  stagingOpenedAt = undefined;
  const runtime = process.env.NODE_ENV;
  return (
    ['development', 'test'].includes(deployment) &&
    (runtime === undefined || ['development', 'test'].includes(runtime))
  );
}

/**
 * External reference prices follow the same environment gate as supplier
 * rates: shown in development and test, in staging only with the explicit
 * opt-in, and never in production until rates are approved for launch.
 */
export function referenceRatesEnabled() {
  return rateDiscoveryEnabled();
}

export function publicRateWhere(
  now = new Date(),
  intentCreatedAt?: Date,
): Prisma.WholesaleRateWhereInput {
  if (!rateDiscoveryEnabled(intentCreatedAt)) return { id: { in: [] } };
  const day = new Date(`${rateCalendarDay(now)}T00:00:00.000Z`);
  return {
    status: 'APPROVED',
    lastConfirmedAt: { lte: now },
    validFrom: { lte: day },
    validUntil: { gte: day },
    organization: { ...publicOrganizationWhere(now), isDemo: false },
    OR: [{ productId: null }, { product: publicProductWhere(now) }],
  };
}
