import type { Metadata } from 'next';
import { StudioSpecializations } from '../../../../components/studio-specializations';
import {
  StudioPageHeader,
  StudioSurface,
} from '../../../../components/studio/page-header';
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
    <>
      <StudioPageHeader
        glyph="specializations"
        eyebrow="Specializations"
        title="Tell buyers what you do."
        lede="Choose the business categories and tea work that accurately describe your company. These selections remain private until approval."
      />
      <StudioSurface>
        <StudioSpecializations id={id} taxonomy={taxonomy} />
      </StudioSurface>
    </>
  );
}
