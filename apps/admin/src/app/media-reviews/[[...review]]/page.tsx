import Image from 'next/image';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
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
} from '../../../components/queue';
import {
  adminApplicationRequest,
  currentAdmin,
} from '../../../lib/admin-session';
import { decideMedia } from './actions';

const categories = {
  LOGO: 'Company logo',
  COVER: 'Cover image',
  GALLERY: 'Gallery image',
  PRODUCT: 'Product image',
  BROCHURE: 'PDF brochure',
};
const statuses = {
  IN_REVIEW: 'Pending review',
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};
const errors: Record<string, string> = {
  CONFIRMATION_REQUIRED: 'Confirm the decision before submitting.',
  REVIEW_REASON_REQUIRED: 'Enter a reason for corrections or rejection.',
  MEDIA_CONFLICT: 'This submission has changed. Review the current state.',
  MEDIA_PUBLICATION_LOCKED:
    'The company, product or previous asset is no longer eligible for publication.',
  MEDIA_STORAGE_UNAVAILABLE:
    'The private file could not be retrieved and verified.',
  INVALID_MEDIA_FILE: 'The stored file did not pass format validation.',
  MEDIA_SCAN_UNAVAILABLE:
    'The brochure could not be published because scanning is unavailable.',
  UNSAFE_BROCHURE: 'The brochure did not pass file safety checks.',
  REVIEW_CONFLICT_OF_INTEREST:
    'You cannot decide media for a company you belong to.',
};
const link = 'inline-flex min-h-11 items-center underline underline-offset-4';
const action = (value: string) =>
  value === 'REMOVE' ? 'Removal' : 'Publication';
type Queue = components['schemas']['MediaQueueDto'];
type Detail = components['schemas']['MediaReviewDetailDto'];

function QueueView({
  queue,
  filters,
}: {
  queue: Queue;
  filters: { status: string; category?: string; search?: string };
}) {
  const pageLink = (page: number) =>
    `/media-reviews?${new URLSearchParams({ ...filters, page: String(page) })}`;
  const filtered = Boolean(
    filters.search || filters.category || filters.status !== 'IN_REVIEW',
  );
  return (
    <>
      <QueueHeader
        title="Manufacturer media review"
        description="Logos, cover and gallery images, product photos and PDF brochures. Files are retrieved privately and checked before publication."
        total={queue.total}
        totalLabel="matching"
      />
      <FilterBar clearHref="/media-reviews" active={filtered}>
        <label className={filterField}>
          Company
          <input
            name="search"
            type="search"
            maxLength={100}
            defaultValue={filters.search}
            className={filterControl}
          />
        </label>
        <label className={filterField}>
          Media type
          <select
            name="category"
            defaultValue={filters.category ?? ''}
            className={filterControl}
          >
            <option value="">All types</option>
            {Object.entries(categories).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className={filterField}>
          Status
          <select
            name="status"
            defaultValue={filters.status}
            className={filterControl}
          >
            {Object.entries(statuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </FilterBar>
      {queue.items.length === 0 ? (
        <QueueEmpty
          title="No media submissions match these filters."
          detail={
            filtered
              ? 'Try another media type, status or company.'
              : 'Uploaded media appears here once a manufacturer submits it.'
          }
          clearHref={filtered ? '/media-reviews' : undefined}
        />
      ) : (
        <QueueTable
          caption="Media submissions"
          firstColumn="Company"
          columns={['Media', 'Request', 'Status', 'Submitted']}
          rows={queue.items.map((item) => ({
            key: item.id,
            href: `/media-reviews/${item.id}`,
            title: item.company,
            subtitle: item.product ?? undefined,
            cells: [
              categories[item.category],
              action(item.action),
              <StatusChip key="status" status={item.status} />,
              <QueueDate key="date" value={item.submittedAt} />,
            ],
          }))}
        />
      )}
      <QueuePager
        label="Media review pages"
        page={queue.page}
        total={queue.total}
        href={pageLink}
        noun="submissions"
      />
    </>
  );
}

function Preview({
  id,
  target,
  asset,
}: {
  id: string;
  target: 'current' | 'proposed';
  asset: Detail['current'];
}) {
  const path = `/media-reviews/${id}/content/${target}`;
  return (
    <section className="min-w-0 border-t border-forest/20 pt-4">
      <h2 className="font-display text-xl">
        {target === 'current' ? 'Previous asset' : 'Proposed asset'}
      </h2>
      {asset ? (
        <>
          <p className="mt-2 break-all font-semibold">{asset.fileName}</p>
          <p className="mt-1 text-sm">
            {asset.mimeType} · {Math.ceil(asset.byteSize / 1024)} KB
            {asset.width && asset.height
              ? ` · ${asset.width} × ${asset.height}`
              : ''}
          </p>
          {asset.mimeType !== 'application/pdf' && (
            <Image
              src={path}
              alt={asset.altText}
              width={400}
              height={250}
              unoptimized
              className="mt-3 h-auto max-w-full border border-forest/20"
            />
          )}
          <a href={path} className={`${link} text-sm`}>
            {asset.mimeType === 'application/pdf'
              ? 'Download checked brochure'
              : 'Open protected preview'}
          </a>
        </>
      ) : (
        <p className="mt-2 text-sm">No asset for comparison.</p>
      )}
    </section>
  );
}

function DetailView({ row, error }: { row: Detail; error?: string }) {
  return (
    <>
      <Link className={`${link} text-sm`} href="/media-reviews">
        Back to media reviews
      </Link>
      <h1 className="font-display text-3xl">{row.company}</h1>
      <p className="mt-2">
        {categories[row.category]}
        {row.product && ` · ${row.product}`} · {action(row.action)} ·{' '}
        {statuses[row.status]}
      </p>
      {error && (
        <p role="alert" className="mt-4 border-l-4 border-clay bg-sage p-4">
          {Object.hasOwn(errors, error)
            ? errors[error]
            : 'The decision could not be recorded.'}
        </p>
      )}
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <Preview id={row.id} target="current" asset={row.current} />
        <Preview id={row.id} target="proposed" asset={row.proposed} />
      </div>
      {row.status === 'IN_REVIEW' && (
        <form
          action={decideMedia.bind(null, row.id)}
          className="mt-6 space-y-4 border-t border-forest/20 pt-4"
        >
          {row.approvalBlock && <p className="text-sm">{row.approvalBlock}</p>}
          <input type="hidden" name="version" value={row.version} />
          <label className="block text-sm font-semibold">
            Reason for corrections or rejection
            <textarea
              name="reason"
              maxLength={2000}
              rows={3}
              className="mt-1 block w-full max-w-xl border border-forest/30 bg-white p-2"
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="confirm" value="yes" required /> I
            confirm the selected decision
          </label>
          <div className="flex flex-wrap gap-3 text-sm">
            <button
              name="decision"
              value="APPROVED"
              disabled={!row.approvalAvailable}
              className="min-h-11 bg-forest px-4 text-paper disabled:opacity-50"
            >
              Approve {row.action === 'REMOVE' ? 'removal' : 'media'}
            </button>
            <button
              name="decision"
              value="CHANGES_REQUESTED"
              className="min-h-11 border border-forest px-4"
            >
              Request corrections
            </button>
            <button
              name="decision"
              value="REJECTED"
              className="min-h-11 border border-forest px-4"
            >
              Reject
            </button>
          </div>
        </form>
      )}
      <section className="mt-6 border-t border-forest/20 pt-4">
        <h2 className="font-display text-xl">Review history</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {row.history.map((item) => (
            <li key={item.id}>
              <Link className="underline" href={`/media-reviews/${item.id}`}>
                {action(item.action)} · {statuses[item.status]} ·{' '}
                {item.submittedAt.slice(0, 10)}
              </Link>
              {item.reviewedAt && (
                <p className="break-all">
                  Reviewed {item.reviewedAt.slice(0, 10)}
                  {item.reviewerId && ` · ${item.reviewerId}`}
                </p>
              )}
              {item.reason && (
                <p className="whitespace-pre-wrap break-words">{item.reason}</p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export default async function MediaReviews({
  params,
  searchParams,
}: {
  params: Promise<{ review?: string[] }>;
  searchParams: Promise<{
    status?: string;
    category?: string;
    search?: string;
    page?: string;
    error?: string;
  }>;
}) {
  const { review = [] } = await params;
  const [id] = review;
  if (review.length > 1 || (id && !/^[0-9a-f-]{36}$/i.test(id))) notFound();
  const admin = await currentAdmin();
  if (!admin) redirect('/login');
  const query = await searchParams;
  if (id) {
    const response = await adminApplicationRequest(`media-reviews/${id}`);
    if (response.status === 404) notFound();
    if (!response.ok) throw new Error('The media submission is unavailable.');
    return (
      <AdminShell admin={admin} section="media-reviews">
        <DetailView
          row={(await response.json()) as Detail}
          error={query.error}
        />
      </AdminShell>
    );
  }
  const filters = {
    status:
      typeof query.status === 'string' && Object.hasOwn(statuses, query.status)
        ? query.status
        : 'IN_REVIEW',
    ...(typeof query.category === 'string' &&
      Object.hasOwn(categories, query.category) && {
        category: query.category,
      }),
    ...(typeof query.search === 'string' &&
      query.search.trim() && { search: query.search.trim().slice(0, 100) }),
  };
  const page = Number(query.page ?? 1);
  const filtersWithPage = new URLSearchParams({
    ...filters,
    page: String(
      Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
    ),
  });
  const response = await adminApplicationRequest(
    `media-reviews?${filtersWithPage}`,
  );
  if (!response.ok) throw new Error('The media queue is unavailable.');
  return (
    <AdminShell admin={admin} section="media-reviews">
      <QueueView queue={(await response.json()) as Queue} filters={filters} />
    </AdminShell>
  );
}
