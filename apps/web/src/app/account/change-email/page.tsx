import type { Metadata } from 'next';
import { AccountShell } from '../../../components/account-shell';
import { EmailChangeConfirm } from '../../../components/account/email-change-confirm';

export const metadata: Metadata = {
  title: 'Confirm your new email. | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <AccountShell
      title="Confirm your new email."
      intro="Your account keeps its current email until you confirm this one."
    >
      <EmailChangeConfirm />
    </AccountShell>
  );
}
