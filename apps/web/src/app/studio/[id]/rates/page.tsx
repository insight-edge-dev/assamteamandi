import type { Metadata } from 'next';
import { StudioRates } from '../../../../components/studio-rates';
import {
  StudioPageHeader,
  StudioSurface,
} from '../../../../components/studio/page-header';
import { getTaxonomy } from '../../../../lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Wholesale rates | Manufacturer Studio',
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
        glyph="rates"
        eyebrow="Wholesale rates"
        title="Wholesale rates"
        lede="Prepare private quotes in INR per kilogram and submit them for review."
      />
      <StudioSurface>
        <StudioRates id={id} taxonomy={taxonomy} />
      </StudioSurface>
    </>
  );
}
