import type { Metadata } from 'next';
import Link from 'next/link';
import ds from '../../../components/ds/ds.module.css';
import account from '../../../components/ds/account.module.css';

export const metadata: Metadata = {
  title: 'Deletion requested | Assam Tea Mandi',
  robots: { index: false, follow: false },
};

/** Shown after a recorded deletion request; the session has already ended. */
export default function Page() {
  return (
    <div className={ds.root}>
      <section
        className={`${ds.container} ${account.page}`}
        aria-labelledby="deletion-title"
      >
        <h1 id="deletion-title" className={account.title}>
          Your deletion request was recorded
        </h1>
        <p className="mt-3 max-w-prose">
          You have been signed out everywhere and this account can no longer be
          used. The platform team processes the request; until then your saved
          items and preferences stay hidden. A confirmation was sent to your
          email address. Contact platform support if this was a mistake.
        </p>
        <p className="mt-6">
          <Link href="/" className={`${ds.btn} ${ds.secondary}`}>
            Return to the Marketplace
          </Link>
        </p>
      </section>
    </div>
  );
}
