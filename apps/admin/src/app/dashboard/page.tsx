import { redirect } from 'next/navigation';
import Link from 'next/link';
import { AdminShell } from '../../components/admin-shell';
import { currentAdmin } from '../../lib/admin-session';

export default async function Dashboard() {
  const admin = await currentAdmin();
  if (!admin) redirect('/login');
  return (
    <AdminShell admin={admin}>
      <div className="border-b border-forest/20 pb-7">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-clay">
          Dashboard
        </p>
        <h1 className="font-display text-3xl sm:text-4xl">
          Good to see you, {admin.fullName}.
        </h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-forest/80">
          Your administrator access is active.
        </p>
      </div>
      <section aria-labelledby="available-heading" className="mt-8">
        <h2 id="available-heading" className="font-display text-xl">
          Available now
        </h2>
        <div className="mt-4 border-l-4 border-leaf bg-sage px-5 py-4">
          <p className="font-semibold">Secure administrator identity</p>
          <p className="mt-1 text-sm">
            The API confirmed this account’s explicit administrator grant.
          </p>
        </div>
        <Link
          className="mt-6 inline-flex min-h-11 items-center underline"
          href="/applications"
        >
          Review manufacturer applications
        </Link>
      </section>
    </AdminShell>
  );
}
