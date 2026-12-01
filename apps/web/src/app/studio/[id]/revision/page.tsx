import type { Metadata } from 'next';
import { StudioRevision } from '../../../../components/studio-revision';
import { container } from '../../../../components/ui';
import { getTaxonomy } from '../../../../lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Proposed profile changes | Manufacturer Studio',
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
      <p className="text-sm font-semibold">
        Manufacturer Studio / Proposed changes
      </p>
      <h1 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
        Prepare the next version.
      </h1>
      <p className="mt-4 max-w-2xl">
        Your approved profile stays visible to buyers while you prepare changes.
        Proposed details do not appear publicly until they are reviewed.
      </p>
      <StudioRevision id={id} taxonomy={taxonomy} />
    </section>
  );
}
