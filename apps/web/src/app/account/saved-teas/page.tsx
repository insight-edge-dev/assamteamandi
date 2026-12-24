import type { Metadata } from 'next';
import { SectionPage } from '../../../components/account/section-page';

export const metadata: Metadata = {
  title: 'Saved teas | Assam Tea Mandi',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <SectionPage
      section="saved-teas"
      title="Saved teas"
      lede="Teas you bookmarked for comparison and follow-up. A saved tea is not an order."
    />
  );
}
