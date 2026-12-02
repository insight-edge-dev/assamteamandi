import type { Metadata } from 'next';
import { StudioRevision } from '../../../../components/studio-revision';
import {
  StudioPageHeader,
  StudioSurface,
} from '../../../../components/studio/page-header';
import { getTaxonomy } from '../../../../lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Proposed profile changes | Manufacturer Studio',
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
        glyph="revision"
        eyebrow="Profile changes"
        title="Prepare the next version."
        lede="Your approved profile stays visible to buyers while you prepare changes. Proposed details do not appear publicly until they are reviewed."
      />
      <StudioSurface>
        <StudioRevision id={id} taxonomy={taxonomy} />
      </StudioSurface>
    </>
  );
}
