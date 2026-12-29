import type { Metadata } from 'next';
import Link from 'next/link';
import { Fact, LegalPage } from '../../components/legal/legal-page';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Support | Assam Tea Mandi',
  description:
    'How to get help, raise a privacy complaint or ask for an account to be deleted.',
};

export default function Page() {
  return (
    <LegalPage
      title="Support"
      intro="One address handles questions, privacy complaints and deletion requests."
    >
      <h2>Contact us</h2>
      <p>
        Write to <Fact name="supportEmail" />. Never send a password or a
        confirmation code: we will not ask for one.
      </p>
      <h2 id="privacy-complaint">Privacy question or complaint</h2>
      <p>
        Put “Privacy” in the subject and tell us what happened and what you
        would like us to do. Your message goes to{' '}
        <Fact name="grievanceContact" />.
      </p>
      <h2 id="delete-account">Delete your account</h2>
      <ol>
        <li>
          Write from the email address on the account, with “Delete my account”
          in the subject.
        </li>
        <li>
          We may ask you to confirm the request from that address, so nobody
          else can delete your account.
        </li>
        <li>
          We tell you when it is done and what, if anything, must be kept.
        </li>
      </ol>
      <p>
        If your account has a confirmed phone, you can also make the request
        under{' '}
        <Link href="/account/privacy" prefetch={false}>
          Privacy and deletion
        </Link>
        .
      </p>
      <h2>Report a listing or a price</h2>
      <p>
        Send the page address and what is wrong with it. Rates on this site are
        for information, and each reference price names its source.
      </p>
    </LegalPage>
  );
}
