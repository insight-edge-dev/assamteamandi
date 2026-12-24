import type { Metadata } from 'next';
import { SectionPage } from '../../../components/account/section-page';

export const metadata: Metadata = {
  title: 'Profile | Assam Tea Mandi',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <SectionPage
      section="profile"
      title="Profile"
      lede="Your name and professional details. Company and city are optional."
    />
  );
}
