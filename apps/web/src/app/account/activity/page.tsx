import type { Metadata } from 'next';
import { SectionPage } from '../../../components/account/section-page';

export const metadata: Metadata = {
  title: 'Contact activity | Assam Tea Mandi',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <SectionPage
      section="activity"
      title="Contact activity"
      lede="Contact options you opened, by supplier, tea, channel and time. These are clicks, not messages or sales."
    />
  );
}
