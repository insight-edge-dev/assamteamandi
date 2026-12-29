import type { Metadata } from 'next';
import Link from 'next/link';
import { AccountShell } from '../../components/account-shell';
import { AccountForms } from '../../components/account-forms';
import ds from '../../components/ds/ds.module.css';
import { getAccess } from '../../lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Create your tea-trade account. | Assam Tea Mandi',
  robots: { index: false, follow: false },
};
export default async function Page() {
  if ((await getAccess())?.registrationAvailable === false)
    return (
      <AccountShell
        title="New accounts are not open yet."
        intro="Assam Tea Mandi is in early access. You can browse everything that is published without an account, and we are not collecting registrations for now."
      >
        <div className="flex flex-wrap gap-2">
          <Link href="/regions/assam" className={`${ds.btn} ${ds.primary}`}>
            Explore Assam’s tea districts
          </Link>
          <Link href="/login" className={`${ds.btn} ${ds.secondary}`}>
            I already have an account
          </Link>
        </div>
      </AccountShell>
    );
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
