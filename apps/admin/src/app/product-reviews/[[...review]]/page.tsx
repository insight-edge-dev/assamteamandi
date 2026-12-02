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
import { decideProduct } from './actions';

type Queue = components['schemas']['ProductReviewQueueDto'];
type Detail = components['schemas']['ProductReviewDetailDto'];
const pageSize = 20;
const link = 'underline underline-offset-4';
const statuses = {
  IN_REVIEW: 'In review',
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Rejected',
};
const errors: Record<string, string> = {
  CONFIRMATION_REQUIRED: 'Confirm the decision before saving.',
  REVIEW_REASON_REQUIRED: 'Enter a reason for corrections or rejection.',
  REVIEW_CONFLICT_OF_INTEREST:
    'A business member cannot review their own listing.',
  PRODUCT_REVIEW_CONFLICT:
    'The submission has changed. Reload before reviewing.',
  PRODUCT_PUBLICATION_LOCKED:
    'The company or product is no longer eligible for approval.',
  INVALID_TEA_TAXONOMY:
    'A tea classification is inactive. Request corrections.',
};

function actionLabel(action: Detail['action'], current?: Detail['current']) {
  if (action === 'ARCHIVE') return 'Archive request';
  if (current === undefined) return 'Listing submission';
  return current ? 'Listing revision' : 'New listing';
}

function QueueView({
  queue,
  filters,
}: {
  queue: Queue;
  filters: { company: string; product: string; status: string };
}) {
  const pageLink = (page: number) =>
    `/product-reviews?${new URLSearchParams({ ...filters, page: String(page) })}`;
  const filtered = Boolean(
    filters.company || filters.product || filters.status !== 'IN_REVIEW',
  );
  return (
    <>
      <QueueHeader
        title="Product review"
        description="Tea listings, listing revisions and archive requests. Approved listings stay live while a revision is reviewed."
        total={queue.total}
        totalLabel="matching"
      />
      <FilterBar clearHref="/product-reviews" active={filtered}>
        <label className={filterField}>
          Company
          <input
            name="company"
            type="search"
            defaultValue={filters.company}
            maxLength={100}
            className={filterControl}
          />
        </label>
        <label className={filterField}>
          Product
          <input
            name="product"
            type="search"
            defaultValue={filters.product}
            maxLength={100}
            className={filterControl}
          />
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
          title="No product submissions match these filters."
          detail={
            filtered
              ? 'Try another status, company or product.'
              : 'Submitted tea listings appear here.'
          }
          clearHref={filtered ? '/product-reviews' : undefined}
        />
      ) : (
        <QueueTable
          caption="Product submissions"
          firstColumn="Tea listing"
          columns={['Request', 'Status', 'Submitted']}
          rows={queue.items.map((item) => ({
            key: item.id,
            href: `/product-reviews/${item.id}`,
            title: item.title,
            subtitle: item.company,
            cells: [
              actionLabel(item.action),
              <StatusChip key="status" status={item.status} />,
              <QueueDate key="date" value={item.submittedAt} />,
            ],
          }))}
        />
      )}
      <QueuePager
        label="Product review pages"
        page={queue.page}
        total={queue.total}
        pageSize={pageSize}
        href={pageLink}
        previousLabel="Previous"
        nextLabel="Next"
        noun="submissions"
      />
    </>
  );
}

function Listing({
  label,
  listing,
}: {
  label: string;
  listing: Detail['current'];
}) {
  return (
    <section className="min-w-0 border-t border-forest/20 pt-4">
      <h2 className="font-display text-xl">{label}</h2>
      {!listing ? (
        <p className="mt-2 text-sm">No listing for comparison.</p>
      ) : (
        <>
          <p className="mt-2 break-words font-semibold">{listing.title}</p>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm">
            {listing.description || 'No description'}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-2 break-words text-sm">
            <dt>Tea type</dt>
            <dd>{listing.teaType}</dd>
            <dt>Grade</dt>
            <dd>{listing.grade ?? 'Unspecified'}</dd>
            <dt>Origin</dt>
            <dd>{listing.origin}</dd>
            <dt>Processing method</dt>
            <dd>{listing.processingMethod ?? 'Unspecified'}</dd>
          </dl>
          <h3 className="mt-3 text-sm font-semibold">Specifications</h3>
          {Object.entries(listing.specifications).length ? (
            <dl className="mt-1 space-y-1 break-words text-sm">
              {Object.entries(listing.specifications).map(([name, value]) => (
                <div key={name} className="grid grid-cols-2 gap-2">
                  <dt>{name}</dt>
                  <dd>
                    {typeof value === 'string' ? value : JSON.stringify(value)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm">None provided.</p>
          )}
        </>
      )}
    </section>
  );
}

function ReviewView({ row, error }: { row: Detail; error?: string }) {
  return (
    <>
      <Link href="/product-reviews" className={`${link} text-sm`}>
        Back to product reviews
      </Link>
      <h1 className="mt-2 break-words font-display text-3xl">{row.title}</h1>
      <p className="mt-2">
        {row.company} · {actionLabel(row.action, row.current)} ·{' '}
        {statuses[row.status]} · Version {row.version}
      </p>
      {error && (
        <p role="alert" className="mt-4 border-l-4 border-clay bg-sage p-4">
          {Object.hasOwn(errors, error)
            ? errors[error]
            : 'The decision could not be recorded.'}
        </p>
      )}
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <Listing label="Current at submission" listing={row.current} />
        <Listing label="Proposed listing" listing={row.proposed} />
      </div>
      <section className="mt-6 border-t border-forest/20 pt-4">
        <h2 className="font-display text-xl">Product media</h2>
        {row.media.length ? (
          <ul className="mt-2 space-y-1 break-words text-sm">
            {row.media.map((media, index) => (
              <li key={media.reviewId ?? `${media.label}-${index}`}>
                {media.reviewId ? (
                  <Link
                    href={`/media-reviews/${media.reviewId}`}
                    className={link}
                  >
                    {media.label}
                  </Link>
                ) : (
                  media.label
                )}
                {' · '}
                {media.status.toLowerCase().replaceAll('_', ' ')}
                {media.reviewStatus &&
                  media.reviewStatus !== media.status &&
                  ` · Review ${media.reviewStatus.toLowerCase().replaceAll('_', ' ')}`}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm">No media is attached.</p>
        )}
      </section>
      {row.status === 'IN_REVIEW' && (
        <form
          action={decideProduct.bind(null, row.id)}
          className="mt-6 space-y-4 border-t border-forest/20 pt-4"
        >
          {!row.approvalAvailable && (
            <p className="text-sm">
              The company or listing is currently ineligible for approval.
            </p>
          )}
          <input type="hidden" name="version" value={row.version} />
          <label className="block text-sm font-semibold">
            Reason for corrections or rejection
            <textarea
              name="reason"
              rows={3}
              maxLength={2000}
              className="mt-1 block w-full max-w-xl border border-forest/30 bg-white p-2"
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="confirm" value="yes" required />I
            confirm the selected decision
          </label>
          <div className="flex flex-wrap gap-3 text-sm">
            <button
              name="decision"
              value="APPROVED"
              disabled={!row.approvalAvailable}
              className="min-h-11 bg-forest px-4 text-paper disabled:opacity-50"
            >
              {row.action === 'ARCHIVE' ? 'Approve archive' : 'Approve listing'}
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
              <Link href={`/product-reviews/${item.id}`} className={link}>
                Version {item.version} · {actionLabel(item.action)} ·{' '}
                {statuses[item.status]}
              </Link>
              <p className="break-all">
                <time dateTime={item.submittedAt}>
                  {item.submittedAt.slice(0, 10)}
                </time>
                {item.reviewedAt && (
                  <>
                    {' '}
                    · Reviewed{' '}
                    <time dateTime={item.reviewedAt}>
                      {item.reviewedAt.slice(0, 16).replace('T', ' ')} UTC
                    </time>
                  </>
                )}
                {item.reviewerId && ` · ${item.reviewerId}`}
              </p>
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

export default async function ProductReviews({
  params,
  searchParams,
}: {
  params: Promise<{ review?: string[] }>;
  searchParams: Promise<{
    company?: string;
    product?: string;
    status?: string;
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
    const response = await adminApplicationRequest(`product-reviews/${id}`);
    if (response.status === 404) notFound();
    if (!response.ok) throw new Error('The product submission is unavailable.');
    return (
      <AdminShell admin={admin} section="product-reviews">
        <ReviewView
          row={(await response.json()) as Detail}
          error={query.error}
        />
      </AdminShell>
    );
  }
  const cleaned = (value?: string) =>
    typeof value === 'string' ? value.trim().slice(0, 100) : '';
  const filters = {
    company: cleaned(query.company),
    product: cleaned(query.product),
    status:
      typeof query.status === 'string' && Object.hasOwn(statuses, query.status)
        ? query.status
        : 'IN_REVIEW',
  };
  const page = Number(query.page ?? 1);
  const search = new URLSearchParams({
    ...filters,
    page: String(
      Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
    ),
  });
  const response = await adminApplicationRequest(`product-reviews?${search}`);
  if (!response.ok) throw new Error('The product queue is unavailable.');
  return (
    <AdminShell admin={admin} section="product-reviews">
      <QueueView queue={(await response.json()) as Queue} filters={filters} />
    </AdminShell>
  );
}
