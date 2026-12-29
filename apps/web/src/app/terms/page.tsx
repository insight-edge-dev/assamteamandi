import type { Metadata } from 'next';
import Link from 'next/link';
import { Fact, LegalPage } from '../../components/legal/legal-page';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Terms of Use | Assam Tea Mandi',
  description: 'The rules for using Assam Tea Mandi.',
};

export default function Page() {
  return (
    <LegalPage
      title="Terms of Use"
      intro={
        <>
          These terms apply when you use Assam Tea Mandi, operated by{' '}
          <Fact name="operator" />.
        </>
      }
    >
      <h2>What this site is</h2>
      <p>
        Assam Tea Mandi is a directory for the tea trade. We do not sell tea,
        take orders or payments, arrange delivery, or act for buyers or
        suppliers. Any deal is made directly between them.
      </p>

      <h2>Early access</h2>
      <p>
        The site is in early access. Some features are not open, and features
        may change, pause or be withdrawn.
      </p>

      <h2>Listings and prices</h2>
      <ul>
        <li>
          A business is published only after review. Publication is not an
          endorsement or a guarantee of quality, price or delivery.
        </li>
        <li>
          “Business verified” is a separate check of submitted documents at one
          point in time.
        </li>
        <li>
          Prices are for information and are not offers. Reference prices name
          their source and dates; confirm any price before you rely on it.
        </li>
      </ul>

      <h2>Your account</h2>
      <ul>
        <li>You must be 18 or over and give accurate details.</li>
        <li>Keep your password private and tell us if it is misused.</li>
        <li>You are responsible for what is done from your account.</li>
      </ul>

      <h2>Fair use</h2>
      <p>You must not:</p>
      <ul>
        <li>publish false, misleading or unlawful content;</li>
        <li>pretend to be another person or business;</li>
        <li>send spam or misuse supplier contact details;</li>
        <li>
          copy the directory in bulk, or try to break or overload the site.
        </li>
      </ul>
      <p>We may remove content or suspend accounts that break these rules.</p>

      <h2>Content</h2>
      <p>
        Suppliers keep ownership of what they submit and allow us to display it
        on the site. Our own text, design and brand may not be reused without
        permission. Credited photographs keep their own licences.
      </p>

      <h2>Responsibility</h2>
      <p>
        We work to keep the site accurate and available but cannot promise that
        it always will be. As far as the law allows, we are not liable for deals
        between users or for losses from relying on a listing or price. Nothing
        here limits rights that the law does not allow to be limited.
      </p>

      <h2>Privacy, help and complaints</h2>
      <p>
        See the{' '}
        <Link href="/privacy" prefetch={false}>
          Privacy Policy
        </Link>{' '}
        and{' '}
        <Link href="/support" prefetch={false}>
          Support
        </Link>
        , or write to <Fact name="supportEmail" />.
      </p>

      <h2>Law</h2>
      <p>
        Governing law and courts: <Fact name="jurisdiction" />.
      </p>
    </LegalPage>
  );
}
