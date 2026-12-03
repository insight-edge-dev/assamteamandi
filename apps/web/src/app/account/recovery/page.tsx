import type { Metadata } from 'next';
import { AccountShell } from '../../../components/account-shell';
import { AccountForms } from '../../../components/account-forms';

export const metadata: Metadata = {
  title: 'Let’s get you back in. | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <AccountShell
      panel="recovery"
      title="Let’s get you back in."
      intro="Request recovery using your account email. The response will not reveal whether an account exists."
    >
      <AccountForms mode="recovery" />
    </AccountShell>
  );
}
