import type { Metadata } from 'next';
import { StudioEvidence } from '../../../../components/studio-evidence';
import {
  ReviewTracks,
  StudioPageHeader,
  StudioSurface,
} from '../../../../components/studio/page-header';

export const metadata: Metadata = {
  title: 'Evidence and publication | Manufacturer Studio',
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
        glyph="evidence"
        eyebrow="Evidence and verification"
        title="Prepare for a careful review."
        lede="Business documents stay private. Submitting sends the company or proposed changes to review; it never publishes them automatically."
      />
      <ReviewTracks />
      <StudioSurface>
        <StudioEvidence id={id} />
      </StudioSurface>
    </>
  );
}
