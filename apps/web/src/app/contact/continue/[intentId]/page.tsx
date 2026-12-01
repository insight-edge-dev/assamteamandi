import type { Metadata } from 'next';
import { AccountShell } from '../../../../components/account-shell';
import { ContactContinue } from '../../../../components/contact-actions';
export const metadata: Metadata = {
  title: 'Continue your connection | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ intentId: string }>;
}) {
  const { intentId } = await params;
  return (
    <AccountShell
      title="One thoughtful connection."
      intro="Check the supplier, tea and contact method you selected before continuing. Your selection stays with this browser while you finish account setup."
    >
      <ContactContinue intentId={intentId} />
    </AccountShell>
  );
}
