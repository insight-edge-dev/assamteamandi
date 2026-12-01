import type { Metadata } from 'next';
import { AccountDashboard } from '../../components/ds/account-dashboard';

export const metadata: Metadata = {
  title: 'Your account, at a glance. | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default function Page() {
  return <AccountDashboard />;
}
