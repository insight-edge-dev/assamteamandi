import type { Metadata } from 'next';
import { StudioEvidence } from '../../../../components/studio-evidence';
import { container } from '../../../../components/ui';

export const metadata: Metadata = {
  title: 'Evidence and publication | Manufacturer Studio',
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <section className={`${container} py-8 md:py-14`}>
      <p className="text-sm font-semibold">
        Manufacturer Studio / Evidence and publication
      </p>
      <h1 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
        Prepare for a careful review.
      </h1>
      <p className="mt-4 max-w-2xl">
        Business documents stay private. Submitting sends the company or
        proposed changes to review; it never publishes them automatically.
      </p>
      <StudioEvidence id={id} />
    </section>
  );
}
