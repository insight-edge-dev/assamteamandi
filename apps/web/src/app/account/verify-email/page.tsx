import type { Metadata } from 'next';
import { AccountShell } from '../../../components/account-shell';
import { AccountForms } from '../../../components/account-forms';

export const metadata: Metadata = {
  title: 'First, confirm your email. | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <AccountShell
      title="First, confirm your email."
      intro="Use the confirmation email sent to the address you registered with."
      step={2}
    >
      <AccountForms mode="verify-email" />
    </AccountShell>
  );
}
