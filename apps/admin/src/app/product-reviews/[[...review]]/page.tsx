import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import {
  CaseFacts,
  CaseLayout,
  CompareTable,
  DetailHeader,
  Panel,
  decision,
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
import { decideProduct } from './actions';

type Queue = components['schemas']['ProductReviewQueueDto'];
type Detail = components['schemas']['ProductReviewDetailDto'];
const pageSize = 20;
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
              <QueueDate key="date" value={item.submittedAt} age />,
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

type Listing = NonNullable<Detail['proposed']>;

function specValue(value: unknown) {
  if (value === undefined || value === null || value === '') return '—';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function comparisonRows(current: Detail['current'], proposed: Listing) {
  const fields: [string, (l: Listing) => string][] = [
    ['Tea name', (l) => l.title],
    ['Description', (l) => l.description || 'No description'],
    ['Tea type', (l) => l.teaType],
    ['Grade', (l) => l.grade ?? 'Unspecified'],
    ['Origin', (l) => l.origin],
    ['Processing method', (l) => l.processingMethod ?? 'Unspecified'],
  ];
  const rows = fields.map(([field, read]) => ({
    field,
    current: current ? read(current) : undefined,
    proposed: read(proposed),
    changed: current ? read(current) !== read(proposed) : false,
  }));
  const names = [
    ...new Set([
      ...Object.keys(current?.specifications ?? {}),
      ...Object.keys(proposed.specifications),
    ]),
  ];
  for (const name of names) {
    const before = specValue(current?.specifications[name]);
    const after = specValue(proposed.specifications[name]);
    rows.push({
      field: name,
      current: current ? before : undefined,
      proposed: after,
      changed: current ? before !== after : false,
    });
  }
  return rows;
}

function ReviewView({ row, error }: { row: Detail; error?: string }) {
  const pending = row.status === 'IN_REVIEW';
  const proposed = row.proposed;
  const rows = proposed ? comparisonRows(row.current, proposed) : [];
  const changed = rows.filter((item) => item.changed).length;
  return (
    <>
      <DetailHeader
        backHref="/product-reviews"
        backLabel="Back to product reviews"
        eyebrow={`${actionLabel(row.action, row.current)} · Version ${row.version}`}
        title={row.title}
        status={row.status}
      />
      {error && (
        <p role="alert" className={decision.alert}>
          {Object.hasOwn(errors, error)
            ? errors[error]
            : 'The decision could not be recorded.'}
        </p>
      )}
      <CaseLayout
        rail={
          <>
            <CaseFacts
              title="Case"
              facts={[
                { label: 'Supplier', value: row.company },
                {
                  label: 'Request',
                  value: actionLabel(row.action, row.current),
                },
                {
                  label: 'Submitted',
                  value: <QueueDate value={row.submittedAt} />,
                },
                {
                  label: 'Fields changed',
                  value: row.current ? String(changed) : 'New listing',
                },
              ]}
            />
            {pending && (
              <DecisionForm
                action={decideProduct.bind(null, row.id)}
                className={decision.form}
                destructive={{
                  REJECTED: {
                    title: 'Reject this listing submission?',
                    body: 'The supplier is told it was rejected, with your reason. Any approved listing stays as it is.',
                    confirm: 'Confirm rejection',
                  },
                }}
              >
                <h2 className={decision.title}>Decision</h2>
                {!row.approvalAvailable && (
                  <p className={decision.note}>
                    The company or listing is currently ineligible for approval.
                  </p>
                )}
                <input type="hidden" name="version" value={row.version} />
                <label className={decision.field}>
                  Reason for corrections or rejection
                  <textarea
                    name="reason"
                    rows={3}
                    maxLength={2000}
                    className={decision.control}
                  />
                </label>
                <label className={decision.confirm}>
                  <input type="checkbox" name="confirm" value="yes" required />I
                  confirm the selected decision
                </label>
                <div className={decision.actions}>
                  <button
                    name="decision"
                    value="APPROVED"
                    disabled={!row.approvalAvailable}
                    className={decision.approve}
                  >
                    {row.action === 'ARCHIVE'
                      ? 'Approve archive'
                      : 'Approve listing'}
                  </button>
                  <button
                    name="decision"
                    value="CHANGES_REQUESTED"
                    className={decision.secondary}
                  >
                    Request corrections
                  </button>
                  <button
                    name="decision"
                    value="REJECTED"
                    className={decision.danger}
                  >
                    Reject
                  </button>
                </div>
              </DecisionForm>
            )}
            <Panel title="Review history" id="history-title">
              <ol className="grid gap-3 text-sm">
                {row.history.map((item) => (
                  <li
                    key={item.id}
                    className="grid gap-1.5 border-l-2 border-(--ds-line-strong) pl-3 break-words"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/product-reviews/${item.id}`}
                        className="inline-flex min-h-11 items-center font-semibold text-(--ds-forest-800) underline underline-offset-4"
                      >
                        Version {item.version} · {actionLabel(item.action)}
                      </Link>
                      <StatusChip status={item.status} />
                    </div>
                    <p className="text-(--ds-text-2)">
                      Submitted <QueueDate value={item.submittedAt} />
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
                      <p className="rounded-lg bg-(--ds-canvas) px-3 py-2 whitespace-pre-wrap">
                        {item.reason}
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
          title={
            row.action === 'ARCHIVE'
              ? 'Listing to archive'
              : 'Listing comparison'
          }
          id="comparison-title"
          aside={
            row.current && proposed ? (
              <p className={decision.note}>
                Changed values are highlighted; unchanged values are muted.
              </p>
            ) : undefined
          }
        >
          {proposed ? (
            <CompareTable
              rows={rows}
              hasCurrent={Boolean(row.current)}
              currentLabel="Current at submission"
              proposedLabel={
                row.action === 'ARCHIVE' ? 'Listing' : 'Proposed listing'
              }
            />
          ) : (
            <p className={decision.note}>No listing for comparison.</p>
          )}
        </Panel>
        <Panel title="Product media" id="media-title">
          {row.media.length ? (
            <ul className="grid gap-2 text-sm">
              {row.media.map((media, index) => (
                <li
                  key={media.reviewId ?? `${media.label}-${index}`}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-(--ds-line) px-3 py-2 break-words"
                >
                  {media.reviewId ? (
                    <Link
                      href={`/media-reviews/${media.reviewId}`}
                      className="inline-flex min-h-11 items-center font-semibold text-(--ds-forest-800) underline underline-offset-4"
                    >
                      {media.label}
                    </Link>
                  ) : (
                    <span className="font-semibold">{media.label}</span>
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
            <p className={decision.note}>No media is attached.</p>
          )}
        </Panel>
      </CaseLayout>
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
