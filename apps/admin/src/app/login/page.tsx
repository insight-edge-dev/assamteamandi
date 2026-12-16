import { AuthFrame } from '../../components/auth-frame';
import { login } from './actions';
import { adminLoginReady } from '../../lib/admin-session';
import { productionOrigins } from '@assam/config/domains.cjs';

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; unavailable?: string }>;
}) {
  const query = await searchParams;
  const ready = await adminLoginReady();
  return (
    <AuthFrame>
      <p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-[var(--ds-copper-ink)]">
        Administrator sign in
      </p>
      <h1 className="font-display text-3xl leading-tight sm:text-4xl">
        Welcome back
      </h1>
      <p className="mt-3 text-sm leading-relaxed">
        Use your explicitly provisioned administrator account.
      </p>
      {!ready || query.unavailable ? (
        <p
          role="status"
          className="mt-8 border-l-4 border-clay bg-sage px-4 py-3 text-sm"
        >
          Administrator sign in is temporarily unavailable.
        </p>
      ) : null}
      {query.error ? (
        <p
          role="alert"
          className="mt-8 border-l-4 border-clay bg-sage px-4 py-3 text-sm"
        >
          Sign in could not be completed. Check your credentials and access.
        </p>
      ) : null}
      <form action={login} className="mt-8 space-y-5">
        <div>
          <label htmlFor="email" className="mb-2 block text-sm font-semibold">
            Email address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            className="min-h-12 w-full rounded-[0.7rem] border border-[var(--ds-line-strong)] bg-white px-3 focus-visible:outline-2 focus-visible:outline-forest"
          />
        </div>
        <div>
          <label
            htmlFor="password"
            className="mb-2 block text-sm font-semibold"
          >
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="min-h-12 w-full rounded-[0.7rem] border border-[var(--ds-line-strong)] bg-white px-3 focus-visible:outline-2 focus-visible:outline-forest"
          />
        </div>
        <button
          disabled={!ready}
          className="min-h-12 w-full rounded-[0.7rem] bg-forest px-5 font-semibold text-paper focus-visible:outline-2 focus-visible:outline-clay disabled:cursor-not-allowed disabled:opacity-60"
        >
          Sign in to operations
        </button>
      </form>
      <p className="mt-7 text-sm text-forest/75">
        Need account recovery? Contact your platform operator.{' '}
        <a
          href={productionOrigins.web}
          className="underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-forest"
        >
          Go to marketplace
        </a>
      </p>
    </AuthFrame>
  );
}
