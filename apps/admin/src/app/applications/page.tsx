import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../components/admin-shell';
import { adminApplicationRequest, currentAdmin } from '../../lib/admin-session';

const states = [
  ['IN_REVIEW', 'Pending review'],
  ['CHANGES_REQUESTED', 'Changes requested'],
  ['REJECTED', 'Rejected'],
  ['APPROVED', 'Approved'],
] as const;

export default async function Applications({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; search?: string; page?: string }>;
}) {
  const admin = await currentAdmin();
  if (!admin) redirect('/login');
  const query = await searchParams;
  const status =
    states.find(([value]) => value === query.status)?.[0] ?? 'IN_REVIEW';
  const search =
    typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '';
  const page =
    typeof query.page === 'string' && /^\d{1,5}$/.test(query.page)
      ? Math.max(1, Math.min(10000, Number(query.page)))
      : 1;
  const filters = new URLSearchParams({ status, ...(search && { search }) });
  const href = (index: number) =>
    `/applications?${new URLSearchParams({ ...Object.fromEntries(filters), page: String(index) })}`;
  const response = await adminApplicationRequest(
    `applications?${filters}&page=${page}`,
  );
  if (!response.ok) throw new Error('The application queue is unavailable.');
  const queue =
    (await response.json()) as components['schemas']['ApplicationQueueDto'];
  return (
    <AdminShell admin={admin} section="applications">
      <h1 className="font-display text-3xl">Manufacturer applications</h1>
      <form className="my-6 flex flex-wrap items-end gap-4">
        <label className="block text-sm font-semibold">
          Status
          <select
            className="mt-1 block min-h-11 max-w-full border border-forest/30 bg-white px-2"
            name="status"
            defaultValue={status}
          >
            {states.map(([value, title]) => (
              <option key={value} value={value}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label className="block max-w-full text-sm font-semibold">
          Company or city
          <input
            className="mt-1 block min-h-11 max-w-full border border-forest/30 bg-white px-2"
            name="search"
            defaultValue={search}
            maxLength={100}
          />
        </label>
        <button className="min-h-11 bg-forest px-4 text-paper">
          Apply filters
        </button>
      </form>
      {queue.items.length === 0 ? (
        <p>No applications match these filters.</p>
      ) : (
        <ul className="divide-y divide-forest/20 border-y border-forest/20">
          {queue.items.map((item) => (
            <li
              key={item.id}
              className="grid gap-2 py-4 text-sm md:grid-cols-[2fr_1fr_1fr]"
            >
              <div>
                <Link
                  href={`/applications/${item.id}`}
                  className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                >
                  {item.publicName}
                </Link>
                <p>
                  {item.categories.join(', ')} ·{' '}
                  {[item.city, item.region, item.countryCode]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p className="break-all text-forest/70">Owner {item.ownerId}</p>
              </div>
              <div>
                <p>
                  {states.find(([value]) => value === item.status)?.[1] ??
                    item.status}
                </p>
                <p>
                  {item.submittedAt?.slice(0, 10)} · Submission {item.version}
                </p>
              </div>
              <p>Evidence {item.evidenceStatus.toLowerCase()}</p>
            </li>
          ))}
        </ul>
      )}
      <nav
        aria-label="Application pages"
        className="mt-6 flex flex-wrap items-center gap-5 text-sm"
      >
        {queue.page > 1 && (
          <Link
            className="inline-flex min-h-11 items-center underline"
            href={href(queue.page - 1)}
          >
            Previous page
          </Link>
        )}
        <p>
          Page {queue.page} · {queue.total} submissions
        </p>
        {queue.page * queue.pageSize < queue.total && (
          <Link
            className="inline-flex min-h-11 items-center underline"
            href={href(queue.page + 1)}
          >
            Next page
          </Link>
        )}
      </nav>
    </AdminShell>
  );
}
