import type { Metadata } from 'next';
import { AccountShell } from '../../../components/account-shell';
import { AccountForms } from '../../../components/account-forms';

export const metadata: Metadata = {
  title: 'Keep your account yours. | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <AccountShell
      title="Keep your account yours."
      intro="Confirm your international phone number with a code sent to that number. Email confirmation alone does not unlock supplier contact."
      step={3}
    >
      <AccountForms mode="verify-phone" />
    </AccountShell>
  );
}
