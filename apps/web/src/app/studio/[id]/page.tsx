import type { Metadata } from 'next';
import { StudioProfile } from '../../../components/studio-profile';
import { container } from '../../../components/ui';

export const metadata: Metadata = {
  title: 'Company draft | Manufacturer Studio',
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
        Manufacturer Studio / Company profile
      </p>
      <h1 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
        Shape your business profile.
      </h1>
      <p className="mt-4 max-w-2xl">
        Your saved changes stay private. Public listings need a separate review
        and approval.
      </p>
      <StudioProfile id={id} />
    </section>
  );
}
