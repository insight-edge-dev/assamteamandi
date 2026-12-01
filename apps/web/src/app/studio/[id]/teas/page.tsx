import type { Metadata } from 'next';
import { StudioCatalog } from '../../../../components/studio-catalog';
import { container } from '../../../../components/ui';
import { getTaxonomy } from '../../../../lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Tea catalog | Manufacturer Studio',
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const taxonomy = await getTaxonomy().catch(() => null);
  return (
    <section className={`${container} py-8 md:py-14`}>
      <p className="text-sm font-semibold">Manufacturer Studio / Tea catalog</p>
      <h1 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
        Your tea catalog.
      </h1>
      <p className="mt-4 max-w-2xl">
        Save each tea as a private draft. Publication requires review and
        approval.
      </p>
      <StudioCatalog id={id} taxonomy={taxonomy} />
    </section>
  );
}
