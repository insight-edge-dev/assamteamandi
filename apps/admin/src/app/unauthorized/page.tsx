import Link from 'next/link';
import { AuthFrame } from '../../components/auth-frame';
import { productionOrigins } from '@assam/config/domains.cjs';

export default function Unauthorized() {
  return (
    <AuthFrame>
      <p className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--ds-copper-ink)]">
        Access restricted
      </p>
      <h1 className="mt-3 font-display text-3xl leading-tight sm:text-4xl">
        Administrator access required
      </h1>
      <p className="mt-4 leading-relaxed">
        This workspace is available only to explicitly provisioned platform
        administrators. A marketplace buyer or manufacturer account does not
        grant Admin access.
      </p>
      <div className="mt-8 rounded-[0.8rem] border border-[var(--ds-line)] bg-white px-4 py-3.5 text-sm leading-relaxed">
        If you should have access, ask your platform operator to confirm your
        administrator grant, then sign in again.
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/login"
          className="inline-flex min-h-12 items-center rounded-[0.7rem] bg-forest px-5 font-semibold text-paper transition-colors hover:bg-forest/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          Return to sign in
        </Link>
        <a
          href={productionOrigins.web}
          className="inline-flex min-h-12 items-center rounded-[0.7rem] border border-[var(--ds-line-strong)] px-5 font-semibold transition-colors hover:border-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          Go to marketplace
        </a>
      </div>
    </AuthFrame>
  );
}
