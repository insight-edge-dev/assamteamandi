import type { Metadata } from 'next';
import { StudioMedia } from '../../../../components/studio-media';
import {
  StudioPageHeader,
  StudioSurface,
} from '../../../../components/studio/page-header';

export const metadata: Metadata = {
  title: 'Media | Manufacturer Studio',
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
        glyph="media"
        eyebrow="Media and brochures"
        title="Show the work behind your tea."
        lede="Add your own company and product images or brochures. New files stay private until reviewed; approved media remains visible while replacements wait."
      />
      <StudioSurface>
        <StudioMedia id={id} />
      </StudioSurface>
    </>
  );
}
