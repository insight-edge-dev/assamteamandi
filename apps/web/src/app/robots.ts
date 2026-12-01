import type { MetadataRoute } from 'next';
import { isProduction } from '../lib/api';

export default function robots(): MetadataRoute.Robots {
  return {
    ...(isProduction() && {
      sitemap: new URL(
        '/sitemap.xml',
        process.env.WEB_BASE_URL ?? 'http://localhost:3000',
      ).href,
    }),
    rules: {
      userAgent: '*',
      ...(isProduction() ? { allow: '/' } : { disallow: '/' }),
    },
  };
}
