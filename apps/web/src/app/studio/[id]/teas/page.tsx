import type { Metadata } from 'next';
import { StudioCatalog } from '../../../../components/studio-catalog';
import { StudioPageHeader } from '../../../../components/studio/page-header';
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
    <>
      <StudioPageHeader
        glyph="teas"
        eyebrow="Tea catalog"
        title="Tea catalog"
        lede="Every tea is a private draft until it is submitted and approved. Approved listings stay live while a revision is reviewed."
      />
      <StudioCatalog id={id} taxonomy={taxonomy} />
    </>
  );
}
