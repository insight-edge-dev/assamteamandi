import type { Metadata } from 'next';
import { AccountShell } from '../../../components/account-shell';
import { AccountForms } from '../../../components/account-forms';

export const metadata: Metadata = {
  title: 'A fresh start, securely. | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <AccountShell
      title="A fresh start, securely."
      intro="Use your recovery email to choose a new password."
    >
      <AccountForms mode="reset-password" />
    </AccountShell>
  );
}
