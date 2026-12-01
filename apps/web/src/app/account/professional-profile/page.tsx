import type { Metadata } from 'next';
import { AccountShell } from '../../../components/account-shell';
import { AccountForms } from '../../../components/account-forms';

export const metadata: Metadata = {
  title: 'A little about your work. | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <AccountShell
      title="A little about your work."
      intro="Tell us what brings you to the tea industry. Add your purpose once, then return to the supplier you chose."
      step={4}
    >
      <AccountForms mode="professional-profile" />
    </AccountShell>
  );
}
