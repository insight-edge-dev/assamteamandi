import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { normalizeIp } from '@assam/config/ingress.cjs';

/**
 * One key per client network. IPv4 counts per address. IPv6 counts per /64:
 * that is what one subscriber line or handset receives, so moving between
 * addresses inside it must not start a fresh budget.
 */
export function clientNetwork(address: string | undefined): string {
  const ip = normalizeIp(address);
  if (!ip) return address ?? 'unknown';
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups =
    tail === undefined
      ? left
      : [
          ...left,
          ...Array<string>(8 - left.length - right.length).fill('0'),
          ...right,
        ];
  return `${groups.slice(0, 4).join(':')}::/64`;
}

@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: { ip?: string }): Promise<string> {
    return Promise.resolve(clientNetwork(req.ip));
  }
}

/** Shared public budget per client network and route (PUBLIC_RATE_LIMIT). */
export const publicLimit = () => Number(process.env.PUBLIC_RATE_LIMIT ?? 300);

/**
 * Fixed-window counter held in memory, like the route throttles: the API runs
 * as one process. Used where only some requests should count, so people who
 * share a carrier address do not spend each other's budget.
 */
export class WindowCounter {
  private readonly windows = new Map<string, { until: number; hits: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 50_000,
  ) {}

  /** Reserves one hit; returns its release, or null when the limit is reached. */
  take(key: string, now = Date.now()): (() => void) | null {
    let current = this.windows.get(key);
    if (!current || current.until <= now) {
      if (this.windows.size >= this.maxKeys) this.sweep(now);
      this.windows.delete(key);
      current = { until: now + this.windowMs, hits: 0 };
      this.windows.set(key, current);
    }
    if (current.hits >= this.limit) return null;
    current.hits += 1;
    const taken = current;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      taken.hits -= 1;
    };
  }

  private sweep(now: number) {
    for (const [key, value] of this.windows)
      if (value.until <= now) this.windows.delete(key);
    // Still full: drop the oldest windows rather than grow without bound.
    for (const key of this.windows.keys()) {
      if (this.windows.size < this.maxKeys) break;
      this.windows.delete(key);
    }
  }
}
