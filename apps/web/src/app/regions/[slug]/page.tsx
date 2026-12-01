import type { Metadata } from 'next';
import { DiscoveryLanding } from '../../../components/discovery-landing';
import { getTaxonomy } from '../../../lib/api';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const term = (await getTaxonomy()).regions.find((x) => x.slug === slug);
    return term
      ? {
          title: `Tea Companies in ${term.name} | Assam Tea Mandi`,
          description: term.description,
          alternates: { canonical: `/regions/${term.slug}` },
        }
      : { title: 'Region not found' };
  } catch {
    return { title: 'Tea regions | Assam Tea Mandi' };
  }
}
export default async function RegionPage({ params }: Props) {
  return <DiscoveryLanding kind="region" slug={(await params).slug} />;
}
