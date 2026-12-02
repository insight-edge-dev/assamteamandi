import type { Metadata } from 'next';
import { StudioCatalog } from '../../../../components/studio-catalog';
import {
  StudioPageHeader,
  StudioSurface,
} from '../../../../components/studio/page-header';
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
        title="Your tea catalog."
        lede="Save each tea as a private draft. Publication requires review and approval."
      />
      <StudioSurface>
        <StudioCatalog id={id} taxonomy={taxonomy} />
      </StudioSurface>
    </>
  );
}
