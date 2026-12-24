import type { Metadata } from 'next';
import { SectionPage } from '../../../components/account/section-page';

export const metadata: Metadata = {
  title: 'Preferences | Assam Tea Mandi',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <SectionPage
      section="preferences"
      title="Preferences"
      lede="Choose which optional updates you receive. Security notices are always on."
    />
  );
}
