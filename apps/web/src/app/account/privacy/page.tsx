import type { Metadata } from 'next';
import { SectionPage } from '../../../components/account/section-page';

export const metadata: Metadata = {
  title: 'Privacy and deletion | Assam Tea Mandi',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <SectionPage
      section="privacy"
      title="Privacy and deletion"
      lede="How your details are used, and how to request account deletion."
    />
  );
}
