import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import {
  CaseFacts,
  CaseLayout,
  CompareTable,
  decision,
  DetailHeader,
  Panel,
} from '../../../components/queue';
import { DecisionForm } from '../../../components/review-client';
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

const utc = (v: string) => `${v.slice(0, 16).replace('T', ' ')} UTC`;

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

type RateTerms = NonNullable<Detail['proposed']>;

const unitLabel = (quantity: string, unit: string) =>
  unit === 'KG' ? 'kg' : Number(quantity) === 1 ? 'tonne' : 'tonnes';

function rateRows(current: Detail['current'], proposed: RateTerms) {
  const price = (t: RateTerms) =>
    t.priceInrPerKg === null ? (
      'Request price'
    ) : (
      <>
        <span>{t.priceInrPerKg}</span>{' '}
        <span className="text-(--ds-text-3)">INR per kg</span>
      </>
    );
  const fields: [
    string,
    (t: RateTerms) => React.ReactNode,
    (t: RateTerms) => string,
    boolean?,
  ][] = [
    [
      'Product',
      (t) => t.productTitle ?? 'No linked product',
      (t) => t.productTitle ?? '',
    ],
    ['Tea type', (t) => t.teaType, (t) => t.teaType],
    ['Grade', (t) => t.grade ?? 'Unspecified', (t) => t.grade ?? ''],
    ['SKU', (t) => t.sku ?? 'Unspecified', (t) => t.sku ?? ''],
    ['Price', price, (t) => t.priceInrPerKg ?? 'request', true],
    [
      'Minimum quantity',
      (t) =>
        `${t.minimumQuantity} ${unitLabel(t.minimumQuantity, t.minimumUnit)}`,
      (t) => `${t.minimumQuantity}${t.minimumUnit}`,
      true,
    ],
    ['Valid from', (t) => t.validFrom, (t) => t.validFrom, true],
    ['Valid until', (t) => t.validUntil, (t) => t.validUntil, true],
    [
      'Supplier conditions',
      (t) => t.notes ?? 'Unspecified',
      (t) => t.notes ?? '',
    ],
  ];
  return fields.map(([field, show, key, numeric]) => ({
    field,
    current: current ? show(current) : undefined,
    proposed: show(proposed),
    changed: current ? key(current) !== key(proposed) : false,
    numeric,
  }));
}

function Review({ review, error }: { review: Detail; error?: string }) {
  const proposed = review.proposed;
  const rows = proposed ? rateRows(review.current, proposed) : [];
  return (
    <>
      <DetailHeader
        backHref={path}
        backLabel="Back to rate reviews"
        eyebrow={`Wholesale rate · Version ${review.version}`}
        title={review.title}
        status={review.status}
      />
      {error && (
        <p role="alert" className={decision.alert}>
          {Object.hasOwn(errors, error)
            ? errors[error]
            : 'The rate decision could not be saved.'}
        </p>
      )}
      <CaseLayout
        rail={
          <>
            <CaseFacts
              title="Case"
              facts={[
                { label: 'Supplier', value: review.company },
                {
                  label: 'Request',
                  value: review.current
                    ? 'Revision of an approved rate'
                    : 'New rate',
                },
                { label: 'Currency', value: 'INR per kg' },
                {
                  label: 'Submitted',
                  value: <QueueDate value={review.submittedAt} />,
                },
              ]}
            />
            {review.status === 'IN_REVIEW' && (
              <DecisionForm
                className={decision.form}
                action={decideRate.bind(null, review.id)}
                destructive={{
                  REJECTED: {
                    title: 'Reject this rate submission?',
                    body: 'The submitted terms will not be published and the supplier sees your reason. Any approved rate is unchanged.',
                    confirm: 'Confirm rejection',
                  },
                }}
              >
                <h2 className={decision.title}>Decision</h2>
                <input type="hidden" name="version" value={review.version} />
                <label className={decision.field}>
                  Decision
                  <select
                    name="decision"
                    className={decision.control}
                    required
                    defaultValue=""
                  >
                    <option value="" disabled>
                      Choose a decision
                    </option>
                    <option
                      value="APPROVED"
                      disabled={!review.approvalAvailable}
                    >
                      Approve
                    </option>
                    <option value="CHANGES_REQUESTED">
                      Request corrections
                    </option>
                    <option value="REJECTED">Reject</option>
                  </select>
                </label>
                {!review.approvalAvailable && (
                  <p className={decision.note}>
                    Approval requires a published supplier, a published product
                    if linked, and a current validity window.
                  </p>
                )}
                <label className={decision.field}>
                  Reason (required for corrections or rejection)
                  <textarea
                    name="reason"
                    rows={3}
                    maxLength={2000}
                    className={decision.control}
                  />
                </label>
                <label className={decision.confirm}>
                  <input type="checkbox" name="confirm" value="yes" required />{' '}
                  Confirm decision for version {review.version}
                </label>
                <div className={decision.actions}>
                  <button className={decision.approve}>Save decision</button>
                </div>
              </DecisionForm>
            )}
            <Panel title="Submission and decision history" id="history-title">
              <ol className="grid gap-3 text-sm">
                {review.history.map((event) => (
                  <li
                    key={event.id}
                    className="grid gap-1.5 border-l-2 border-(--ds-line-strong) pl-3 break-words"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`${path}/${event.id}`}
                        className="inline-flex min-h-11 items-center font-semibold text-(--ds-forest-800) underline underline-offset-4"
                      >
                        Version {event.version}
                      </Link>
                      <StatusChip status={event.status} />
                    </div>
                    <p className="text-(--ds-text-2)">
                      Submitted {utc(event.submittedAt)} by{' '}
                      {event.submittedById}
                    </p>
                    {event.reviewedAt && (
                      <p className="text-(--ds-text-2)">
                        Reviewed {utc(event.reviewedAt)} by {event.reviewerId}
                      </p>
                    )}
                    {event.reason && (
                      <p className="rounded-lg bg-(--ds-canvas) px-3 py-2 whitespace-pre-wrap">
                        {event.reason}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </Panel>
          </>
        }
      >
        <Panel
          title="Rate terms"
          id="terms-title"
          aside={
            <p className={decision.note}>
              Rates are informational. Approval shows a current quote; it never
              creates an order.
            </p>
          }
        >
          {proposed ? (
            <CompareTable
              rows={rows}
              hasCurrent={Boolean(review.current)}
              currentLabel="Approved at submission"
              proposedLabel="Submitted terms"
            />
          ) : (
            <p className={decision.note}>No submitted terms.</p>
          )}
          {!review.current && (
            <p className={decision.note}>No previously approved rate.</p>
          )}
        </Panel>
      </CaseLayout>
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
