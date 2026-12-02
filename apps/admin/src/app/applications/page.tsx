import { redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../components/admin-shell';
import {
  FilterBar,
  QueueDate,
  QueueEmpty,
  QueueHeader,
  QueuePager,
  QueueTable,
  StatusChip,
  filterControl,
  filterField,
} from '../../components/queue';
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
  const statusLabel = states.find(([value]) => value === status)?.[1];
  const filtered = Boolean(search) || status !== 'IN_REVIEW';
  return (
    <AdminShell admin={admin} section="applications">
      <QueueHeader
        title="Manufacturer applications"
        description="First publication requests from new companies. Approval publishes the profile; business verification is reviewed separately."
        total={queue.total}
        totalLabel={statusLabel?.toLowerCase() ?? 'matching'}
      />
      <FilterBar clearHref="/applications" active={filtered}>
        <label className={filterField}>
          Status
          <select className={filterControl} name="status" defaultValue={status}>
            {states.map(([value, title]) => (
              <option key={value} value={value}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label className={filterField}>
          Company or city
          <input
            className={filterControl}
            name="search"
            type="search"
            defaultValue={search}
            maxLength={100}
          />
        </label>
      </FilterBar>
      {queue.items.length === 0 ? (
        <QueueEmpty
          title={
            filtered
              ? 'No applications match these filters.'
              : 'No applications are waiting for review.'
          }
          detail={
            filtered
              ? 'Try another status or search term.'
              : 'New submissions appear here as soon as a manufacturer submits.'
          }
          clearHref={filtered ? '/applications' : undefined}
        />
      ) : (
        <QueueTable
          caption={`Manufacturer applications, ${statusLabel ?? ''}`}
          firstColumn="Company"
          columns={['Categories', 'Status', 'Submitted', 'Evidence']}
          rows={queue.items.map((item) => ({
            key: item.id,
            href: `/applications/${item.id}`,
            title: item.publicName,
            subtitle: [item.city, item.region, item.countryCode]
              .filter(Boolean)
              .join(', '),
            cells: [
              item.categories.length ? (
                item.categories.join(', ')
              ) : (
                <span className="text-(--ds-text-3)">Not chosen</span>
              ),
              <StatusChip key="status" status={item.status} />,
              <span key="submitted" className="grid gap-0.5">
                <QueueDate value={item.submittedAt} />
                <span className="text-xs text-(--ds-text-3)">
                  Submission {item.version}
                </span>
              </span>,
              <StatusChip
                key="evidence"
                status={
                  item.evidenceStatus === 'PENDING'
                    ? 'IN_REVIEW'
                    : item.evidenceStatus
                }
                label={
                  {
                    MISSING: 'Missing',
                    PENDING: 'Awaiting check',
                    REJECTED: 'Rejected',
                    ACCEPTED: 'Accepted',
                  }[item.evidenceStatus]
                }
              />,
            ],
          }))}
        />
      )}
      <QueuePager
        label="Application pages"
        page={queue.page}
        total={queue.total}
        pageSize={queue.pageSize}
        href={href}
        noun="submissions"
      />
    </AdminShell>
  );
}
