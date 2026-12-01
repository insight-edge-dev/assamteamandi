import type { Metadata } from 'next';
import { StudioStart } from '../../components/studio-start';
import { container } from '../../components/ui';
import { getTaxonomy } from '../../lib/api';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Manufacturer Studio | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default async function Page() {
  const regions = await getTaxonomy()
    .then((taxonomy) =>
      taxonomy.regions.filter((region) => region.countryCode === 'IN'),
    )
    .catch(() => []);
  return (
    <section className={`${container} py-8 md:py-14`}>
      <p className="text-sm font-semibold">Manufacturer Studio</p>
      <h1 className="mt-3 max-w-2xl font-display text-4xl leading-tight tracking-tight md:text-5xl">
        Bring your tea business to the marketplace.
      </h1>
      <p className="mt-4 max-w-2xl">
        Start a private company draft. Your profile will appear publicly only
        after review and approval.
      </p>
      <StudioStart regions={regions} />
    </section>
  );
}
