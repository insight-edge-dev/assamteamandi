import type { MetadataRoute } from 'next';
import { getKnowledgeSitemap, knowledgePath } from '../lib/api';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.WEB_BASE_URL ?? 'http://localhost:3000';
  const entries = await getKnowledgeSitemap();
  return [
    { url: new URL('/learn', base).href },
    ...entries.map(({ slug, lastReviewedAt }) => ({
      url: new URL(knowledgePath(slug), base).href,
      lastModified: lastReviewedAt,
    })),
  ];
}
