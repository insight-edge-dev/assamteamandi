import type { NextConfig } from 'next';
import { resolve } from 'node:path';
import { config as loadEnvironment } from 'dotenv';
import { validateWebEnvironment } from './src/env';
import { readRelayConfig } from '@assam/config/ingress.cjs';

loadEnvironment({ path: resolve(process.cwd(), '../../.env'), quiet: true });
validateWebEnvironment(process.env);
readRelayConfig(process.env);

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      '/account/:path*',
      '/login',
      '/register',
      '/contact/:path*',
      '/studio/:path*',
    ].map((source) => ({
      source,
      headers: [
        { key: 'Cache-Control', value: 'no-store' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      ],
    }));
  },
};

export default config;
