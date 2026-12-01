import type { Metadata } from 'next';
import { StudioMedia } from '../../../../components/studio-media';
import { container } from '../../../../components/ui';

export const metadata: Metadata = {
  title: 'Media | Manufacturer Studio',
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
      <p className="text-sm font-semibold">Manufacturer Studio / Media</p>
      <h1 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
        Show the work behind your tea.
      </h1>
      <p className="mt-4 max-w-2xl">
        Add your own company and product images or brochures. New files stay
        private until reviewed; approved media remains visible while
        replacements wait.
      </p>
      <StudioMedia id={id} />
    </section>
  );
}
