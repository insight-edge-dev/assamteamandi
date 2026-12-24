import type { Metadata } from 'next';
import { SectionPage } from '../../../components/account/section-page';

export const metadata: Metadata = {
  title: 'Saved suppliers | Assam Tea Mandi',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <SectionPage
      section="saved-suppliers"
      title="Saved suppliers"
      lede="Suppliers you bookmarked while sourcing. Saving is private and does not contact them."
    />
  );
}
