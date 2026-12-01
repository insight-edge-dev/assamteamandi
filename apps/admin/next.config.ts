import type { NextConfig } from 'next';
import { resolve } from 'node:path';
import { config as loadEnvironment } from 'dotenv';
import { readRelayConfig } from '@assam/config/ingress.cjs';

// Runtime environment wins; the ignored root .env supplies local development.
loadEnvironment({ path: resolve(process.cwd(), '../../.env'), quiet: true });
readRelayConfig(process.env);

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Cache-Control', value: 'private, no-store' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};
export default config;
