import type { NextConfig } from 'next';
import { resolve } from 'node:path';
import { config as loadEnvironment } from 'dotenv';
import { readRelayConfig } from '@assam/config/ingress.cjs';
import {
  invalidProductionOrigins,
  missingStage,
} from '@assam/config/domains.cjs';

// Runtime environment wins; the ignored root .env supplies local development.
loadEnvironment({ path: resolve(process.cwd(), '../../.env'), quiet: true });
readRelayConfig(process.env);
// A production build must state its stage, and production is pinned to the
// official admin origin; report names only.
const invalidAdmin = [
  ...missingStage(process.env),
  ...invalidProductionOrigins(process.env, ['ADMIN_BASE_URL']),
];
if (invalidAdmin.length) {
  const error = new Error(
    `Invalid environment variable${invalidAdmin.length > 1 ? 's' : ''}: ${invalidAdmin.join(', ')}`,
  );
  error.name = 'ConfigurationError';
  throw error;
}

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
