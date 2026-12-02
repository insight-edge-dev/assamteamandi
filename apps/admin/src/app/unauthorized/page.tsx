import Link from 'next/link';
export default function Unauthorized() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-16">
      <p className="text-xs font-semibold uppercase tracking-[.18em] text-clay">
        Access restricted
      </p>
      <h1 className="mt-3 font-display text-3xl">
        Administrator access required
      </h1>
      <p className="mt-4">
        This workspace is available only to explicitly provisioned platform
        administrators.
      </p>
      <Link
        href="/login"
        className="mt-8 inline-flex min-h-11 items-center rounded-[0.7rem] border border-forest px-5 font-semibold focus-visible:outline-2 focus-visible:outline-forest"
      >
        Return to sign in
      </Link>
    </main>
  );
}
