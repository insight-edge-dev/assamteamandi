import type { Metadata } from 'next';
import { DiscoveryLanding } from '../../../components/discovery-landing';
import { getTaxonomy } from '../../../lib/api';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const term = (await getTaxonomy()).teaTypes.find((x) => x.slug === slug);
    return term
      ? {
          title: `${term.name} Suppliers & Catalogs | Assam Tea Mandi`,
          description: term.description,
          alternates: { canonical: `/categories/${term.slug}` },
        }
      : { title: 'Category not found' };
  } catch {
    return { title: 'Tea categories | Assam Tea Mandi' };
  }
}
export default async function CategoryPage({ params }: Props) {
  return <DiscoveryLanding kind="category" slug={(await params).slug} />;
}
