import type { Metadata } from 'next';
import { AccountShell } from '../../components/account-shell';
import { AccountForms } from '../../components/account-forms';

export const metadata: Metadata = {
  title: 'Welcome back. | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <AccountShell
      title="Welcome back."
      intro="Sign in to continue your supplier conversation. Your marketplace is right where you left it."
    >
      <AccountForms mode="login" />
    </AccountShell>
  );
}
