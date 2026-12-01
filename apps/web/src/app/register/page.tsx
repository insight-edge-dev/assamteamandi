import type { Metadata } from 'next';
import { AccountShell } from '../../components/account-shell';
import { AccountForms } from '../../components/account-forms';

export const metadata: Metadata = {
  title: 'Create your tea-trade account. | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <AccountShell
      title="Create your tea-trade account."
      intro="A few details to get started. Confirm your email and phone before making your first supplier connection."
      step={1}
    >
      <AccountForms mode="register" />
    </AccountShell>
  );
}
