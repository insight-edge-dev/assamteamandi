import type { Metadata } from 'next';
import { StudioSpecializations } from '../../../../components/studio-specializations';
import { container } from '../../../../components/ui';
import { getTaxonomy } from '../../../../lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Specializations | Manufacturer Studio',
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
        Manufacturer Studio / Business and tea
      </p>
      <h1 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
        Tell buyers what you do.
      </h1>
      <p className="mt-4 max-w-2xl">
        Choose the business categories and tea work that accurately describe
        your company. These selections remain private until approval.
      </p>
      <StudioSpecializations id={id} taxonomy={taxonomy} />
    </section>
  );
}
