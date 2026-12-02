import type { Metadata } from 'next';
import { StudioProfile } from '../../../components/studio-profile';
import {
  StudioPageHeader,
  StudioSurface,
} from '../../../components/studio/page-header';

export const metadata: Metadata = {
  title: 'Company draft | Manufacturer Studio',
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
        glyph="profile"
        eyebrow="Business profile"
        title="Shape your business profile."
        lede="Your saved changes stay private. Public listings need a separate review and approval."
      />
      <StudioSurface>
        <StudioProfile id={id} />
      </StudioSurface>
    </>
  );
}
