import type { Metadata } from 'next';
import { StudioContacts } from '../../../../components/studio-contacts';
import { container } from '../../../../components/ui';

export const metadata: Metadata = {
  title: 'Contact settings | Manufacturer Studio',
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
        Manufacturer Studio / Contact settings
      </p>
      <h1 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">
        A direct way to connect.
      </h1>
      <p className="mt-4 max-w-2xl">
        Contact destinations stay private. A new or changed channel needs review
        before buyers can use it.
      </p>
      <StudioContacts id={id} />
    </section>
  );
}
