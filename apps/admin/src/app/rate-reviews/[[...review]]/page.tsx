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
import { decideRate } from './actions';

type Queue = components['schemas']['RateReviewQueueDto'];
type Detail = components['schemas']['RateReviewDetailDto'];
const path = '/rate-reviews';
const control =
  'mt-1 block min-h-11 w-full border border-forest/30 bg-white px-2';
const link = 'underline underline-offset-4';
const statuses = {
  IN_REVIEW: 'Pending review',
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};
const errors: Record<string, string> = {
  CONFIRMATION_REQUIRED: 'Confirm the decision before saving.',
  REVIEW_REASON_REQUIRED: 'Enter a reason for corrections or rejection.',
  REVIEW_CONFLICT_OF_INTEREST: 'A company member cannot review their own rate.',
  RATE_CONFLICT: 'The submission changed. Reload before reviewing.',
  RATE_PUBLICATION_LOCKED:
    'The supplier, product or validity dates are ineligible for approval.',
};

function RateQueue({
  queue,
  filters,
}: {
  queue: Queue;
  filters: { company: string; product: string; status: string };
}) {
  const pageLink = (page: number) =>
    `${path}?${new URLSearchParams({ ...filters, page: String(page) })}`;
  const filtered = Boolean(
    filters.company || filters.product || filters.status !== 'IN_REVIEW',
  );
  return (
    <>
      <QueueHeader
        title="Rate Reviews"
        description="Informational wholesale rates in INR per kilogram. Rates never create orders; approval only makes a current quote visible."
        total={queue.total}
        totalLabel="matching"
      />
      <FilterBar clearHref={path} active={filtered}>
        <label className={filterField}>
          Manufacturer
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
      {queue.items.length ? (
        <QueueTable
          caption="Rate submissions"
          firstColumn="Rate"
          columns={['Status', 'Version', 'Submitted']}
          rows={queue.items.map((item) => ({
            key: item.id,
            href: `${path}/${item.id}`,
            title: item.title,
            subtitle: item.company,
            cells: [
              <StatusChip key="status" status={item.status} />,
              `Version ${item.version}`,
              <QueueDate key="date" value={item.submittedAt} />,
            ],
          }))}
        />
      ) : (
        <QueueEmpty
          title="No rate submissions match these filters."
          detail={
            filtered
              ? 'Try another status, manufacturer or product.'
              : 'Submitted rates appear here.'
          }
          clearHref={filtered ? path : undefined}
        />
      )}
      <QueuePager
        label="Rate review pages"
        page={queue.page}
        total={queue.total}
        href={pageLink}
        previousLabel="Previous"
        nextLabel="Next"
        noun="submissions"
      />
    </>
  );
}

function Terms({ title, terms }: { title: string; terms: Detail['current'] }) {
  return (
    <section className="min-w-0 break-words border-t border-forest/20 pt-4">
      <h2 className="font-display text-xl">{title}</h2>
      {!terms ? (
        <p className="mt-2 text-sm">No previously approved rate.</p>
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <dt>Product</dt>
          <dd>{terms.productTitle ?? 'No linked product'}</dd>
          <dt>Tea type</dt>
          <dd>{terms.teaType}</dd>
          <dt>Grade</dt>
          <dd>{terms.grade ?? 'Unspecified'}</dd>
          <dt>SKU</dt>
          <dd>{terms.sku ?? 'Unspecified'}</dd>
          <dt>INR/kg</dt>
          <dd>{terms.priceInrPerKg ?? 'Request price'}</dd>
          <dt>MOQ</dt>
          <dd>
            {terms.minimumQuantity}{' '}
            {terms.minimumUnit === 'KG' ? 'kg' : 'tonne'}
          </dd>
          <dt>Valid from</dt>
          <dd>{terms.validFrom}</dd>
          <dt>Valid until</dt>
          <dd>{terms.validUntil}</dd>
          <dt>Supplier conditions</dt>
          <dd className="whitespace-pre-wrap">
            {terms.notes ?? 'Unspecified'}
          </dd>
        </dl>
      )}
    </section>
  );
}

function Review({ review, error }: { review: Detail; error?: string }) {
  return (
    <>
      <Link href={path} className={`${link} text-sm`}>
        Back to rate reviews
      </Link>
      <h1 className="mt-4 break-words font-display text-3xl">{review.title}</h1>
      <p className="mt-2 text-sm">
        {review.company} · {statuses[review.status]} · Version {review.version}
      </p>
      {error && (
        <p role="alert" className="mt-4 border-l-4 border-clay bg-sage p-3">
          {Object.hasOwn(errors, error)
            ? errors[error]
            : 'The rate decision could not be saved.'}
        </p>
      )}
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <Terms title="Approved at submission" terms={review.current} />
        <Terms title="Submitted terms" terms={review.proposed} />
      </div>
      {review.status === 'IN_REVIEW' && (
        <form
          className="mt-6 max-w-xl space-y-4 border-t border-forest/20 pt-4"
          action={decideRate.bind(null, review.id)}
        >
          <input type="hidden" name="version" value={review.version} />
          <label className="block text-sm font-semibold">
            Decision
            <select
              name="decision"
              className={control}
              required
              defaultValue=""
            >
              <option value="" disabled>
                Choose a decision
              </option>
              <option value="APPROVED" disabled={!review.approvalAvailable}>
                Approve
              </option>
              <option value="CHANGES_REQUESTED">Request corrections</option>
              <option value="REJECTED">Reject</option>
            </select>
          </label>
          {!review.approvalAvailable && (
            <p className="text-sm">
              Approval requires a published supplier, a published product if
              linked, and a current validity window.
            </p>
          )}
          <label className="block text-sm font-semibold">
            Reason (required for corrections or rejection)
            <textarea
              name="reason"
              rows={3}
              maxLength={2000}
              className={control}
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="confirm" value="yes" required />{' '}
            Confirm decision for version {review.version}
          </label>
          <button className="min-h-11 bg-forest px-4 text-sm text-paper">
            Save decision
          </button>
        </form>
      )}
      <section className="mt-7 border-t border-forest/20 pt-4">
        <h2 className="font-display text-xl">
          Submission and decision history
        </h2>
        <ol className="mt-3 divide-y divide-forest/20">
          {review.history.map((event) => (
            <li key={event.id} className="space-y-1 break-words py-3 text-sm">
              <Link href={`${path}/${event.id}`} className={link}>
                Version {event.version}
              </Link>{' '}
              · {statuses[event.status]}
              <p>
                Submitted {event.submittedAt} by {event.submittedById}
              </p>
              {event.reviewedAt && (
                <p>
                  Reviewed {event.reviewedAt} by {event.reviewerId}
                </p>
              )}
              {event.reason && (
                <p className="whitespace-pre-wrap">{event.reason}</p>
              )}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

export default async function RateReviews({
  params,
  searchParams,
}: {
  params: Promise<{ review?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { review = [] } = await params;
  const [id] = review;
  if (review.length > 1 || (id && !/^[0-9a-f-]{36}$/i.test(id))) notFound();
  const admin = await currentAdmin();
  if (!admin) redirect('/login');
  const query = await searchParams;
  const clean = (value: unknown) =>
    typeof value === 'string' ? value.trim().slice(0, 100) : '';
  const status = clean(query.status);
  const filters = {
    company: clean(query.company),
    product: clean(query.product),
    status: Object.hasOwn(statuses, status) ? status : 'IN_REVIEW',
  };
  const requestedPage = Number(clean(query.page) || 1);
  const page =
    Number.isInteger(requestedPage) &&
    requestedPage >= 1 &&
    requestedPage <= 10000
      ? requestedPage
      : 1;
  const search = new URLSearchParams({ ...filters, page: String(page) });
  const response = await adminApplicationRequest(
    id ? `rate-reviews/${id}` : `rate-reviews?${search}`,
  );
  if (response.status === 401) redirect('/login');
  if (response.status === 403) redirect('/unauthorized');
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('Rate reviews are unavailable.');
  return (
    <AdminShell admin={admin} section="rate-reviews">
      {id ? (
        <Review
          review={(await response.json()) as Detail}
          error={clean(query.error)}
        />
      ) : (
        <RateQueue queue={(await response.json()) as Queue} filters={filters} />
      )}
    </AdminShell>
  );
}
