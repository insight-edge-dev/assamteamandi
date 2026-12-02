import type { Metadata } from 'next';
import { StudioContacts } from '../../../../components/studio-contacts';
import {
  StudioPageHeader,
  StudioSurface,
} from '../../../../components/studio/page-header';

export const metadata: Metadata = {
  title: 'Contact settings | Manufacturer Studio',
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
        glyph="contacts"
        eyebrow="Contact methods"
        title="A direct way to connect."
        lede="Contact destinations stay private. A new or changed channel needs review before buyers can use it."
      />
      <StudioSurface>
        <StudioContacts id={id} />
      </StudioSurface>
    </>
  );
}
