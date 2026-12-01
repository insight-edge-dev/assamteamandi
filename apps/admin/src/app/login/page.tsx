import Link from 'next/link';
import { login } from './actions';
import { adminLoginReady } from '../../lib/admin-session';

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; unavailable?: string }>;
}) {
  const query = await searchParams;
  const ready = await adminLoginReady();
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(320px,42%)_1fr]">
      <section className="flex flex-col justify-between bg-forest px-6 py-8 text-paper sm:px-12 lg:px-16">
        <Link
          href="/"
          className="font-display text-2xl tracking-tight focus-visible:outline-2 focus-visible:outline-honey"
        >
          Assam Tea Mandi
          <span className="block font-sans text-xs uppercase tracking-[.22em] text-sage">
            Operations
          </span>
        </Link>
        <div className="my-16 max-w-md">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[.2em] text-honey">
            Private platform workspace
          </p>
          <h1 className="font-display text-4xl leading-tight sm:text-5xl">
            A careful eye on every listing.
          </h1>
          <p className="mt-6 max-w-sm text-base leading-relaxed text-sage">
            Review work belongs to authorized Assam Tea Mandi staff. Supplier
            and buyer accounts use the main marketplace.
          </p>
        </div>
        <p className="text-sm text-sage">
          Internal access only · assammandi.com
        </p>
      </section>
      <section className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-clay">
            Administrator sign in
          </p>
          <h2 className="font-display text-3xl">Welcome back</h2>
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
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-semibold"
              >
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                required
                className="min-h-12 w-full border border-forest/30 bg-white px-3 focus-visible:outline-2 focus-visible:outline-forest"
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
                className="min-h-12 w-full border border-forest/30 bg-white px-3 focus-visible:outline-2 focus-visible:outline-forest"
              />
            </div>
            <button
              disabled={!ready}
              className="min-h-12 w-full bg-forest px-5 font-semibold text-paper focus-visible:outline-2 focus-visible:outline-clay disabled:cursor-not-allowed disabled:opacity-60"
            >
              Sign in to operations
            </button>
          </form>
          <p className="mt-7 text-sm text-forest/75">
            Need account recovery? Contact your platform operator.{' '}
            <a
              href="https://assammandi.com"
              className="underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-forest"
            >
              Go to marketplace
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}
