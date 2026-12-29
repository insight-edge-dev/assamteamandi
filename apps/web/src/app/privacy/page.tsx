import type { Metadata } from 'next';
import Link from 'next/link';
import { Fact, LegalPage } from '../../components/legal/legal-page';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Privacy Policy | Assam Tea Mandi',
  description:
    'What Assam Tea Mandi collects, why, who handles it and how to ask for deletion.',
};

export default function Page() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={
        <>
          Assam Tea Mandi is operated by <Fact name="operator" />,{' '}
          <Fact name="address" />. You can browse the site without an account.
        </>
      }
    >
      <h2>When you browse</h2>
      <p>
        Our server records technical details of each request: IP address, time,
        page requested, referring page and browser type. We use them to keep the
        site secure, limit abuse and fix faults. They are kept for{' '}
        <Fact name="logRetention" />.
      </p>
      <p>We do not use advertising or third-party analytics trackers.</p>

      <h2>When you have an account</h2>
      <p>
        New accounts may be closed at times. If you create or already have one,
        we handle:
      </p>
      <ul>
        <li>your name, email address and, if you give it, phone number;</li>
        <li>your password, stored only in a scrambled (hashed) form;</li>
        <li>
          your purpose in the tea trade and, if you add them, company and city;
        </li>
        <li>suppliers and teas you save, and your notification choices;</li>
        <li>
          which supplier contact option you opened and when. We do not see the
          conversation that follows.
        </li>
      </ul>
      <p>
        Businesses that prepare a listing also give us business details, contact
        channels and documents for review.
      </p>

      <h2>Why we use it</h2>
      <ul>
        <li>to run your account and confirm that it is yours;</li>
        <li>to send account emails such as confirmation and recovery links;</li>
        <li>to review businesses before they are published;</li>
        <li>to protect the site and meet legal duties.</li>
      </ul>
      <p>
        We do not sell personal data. Opening a contact option does not send
        your email or phone to the supplier.
      </p>

      <h2>Cookies</h2>
      <p>
        We use only cookies the site needs. A session cookie is set when you use
        account or contact features; signed-in sessions end after 30 minutes
        without activity and after 8 hours at most. Before public launch, a
        separate cookie remembers tester access for up to 30 days.
      </p>

      <h2>Who handles data for us</h2>
      <ul>
        <li>
          Hostinger, which hosts our server in <Fact name="hostingRegion" />.
        </li>
        <li>Resend, which delivers our account emails.</li>
      </ul>
      <p>
        We may also disclose data when the law requires it. If you follow a link
        to another service, that service’s own policy applies.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Account data is kept while the account exists. After a deletion request
        is completed, copies can remain in our database backups until those
        backups are replaced. We keep records longer only where the law or an
        open dispute requires it.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask to see, correct or delete your personal data, or withdraw
        consent. See{' '}
        <Link href="/support#delete-account" prefetch={false}>
          how to delete your account
        </Link>{' '}
        or write to <Fact name="supportEmail" />.
      </p>

      <h2>Complaints</h2>
      <p>
        Send privacy complaints to <Fact name="grievanceContact" /> at{' '}
        <Fact name="supportEmail" />. You may also have the right to complain to
        the data protection authority where you live.
      </p>

      <h2>Age</h2>
      <p>Accounts are for people aged 18 or over who work in the tea trade.</p>

      <h2>Changes</h2>
      <p>
        We post changes on this page with a new date, and email account holders
        about important ones.
      </p>
    </LegalPage>
  );
}
