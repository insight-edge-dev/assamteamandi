import type { Metadata } from 'next';
import { StudioStart } from '../../components/studio-start';
import { StudioPageHeader } from '../../components/studio/page-header';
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
    <>
      <StudioPageHeader
        glyph="applications"
        eyebrow="Manufacturer Studio"
        title="Bring your tea business to the marketplace."
        lede="Start a private company draft. Your profile will appear publicly only after review and approval."
      />
      <StudioStart regions={regions} />
    </>
  );
}
