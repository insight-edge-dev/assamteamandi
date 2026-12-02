import type { Metadata } from 'next';
import { StudioOverview } from '../../../../components/studio/studio-overview';
import { StudioPageHeader } from '../../../../components/studio/page-header';

export const metadata: Metadata = {
  title: 'Overview | Manufacturer Studio',
  robots: { index: false, follow: false },
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <>
      <StudioPageHeader
        glyph="overview"
        eyebrow="Overview"
        title="Your business at a glance."
        lede="Publication, verification, catalog and review status, taken from your live Studio records."
      />
      <StudioOverview id={id} />
    </>
  );
}
