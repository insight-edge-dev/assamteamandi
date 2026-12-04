import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, ArrowSquareOut, Tray } from '@phosphor-icons/react/ssr';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import {
  FilterBar,
  QueueDate,
  QueuePager,
  StatusChip,
  decision,
  filterControl,
  filterField,
  humanize,
} from '../../../components/queue';
import { DecisionForm } from '../../../components/review-client';
import {
  adminApplicationRequest,
  currentAdmin,
} from '../../../lib/admin-session';
import { decideProduct } from './actions';
import s from './product-review.module.css';

type Queue = components['schemas']['ProductReviewQueueDto'];
type Item = Queue['items'][number];
type Detail = components['schemas']['ProductReviewDetailDto'];
type Listing = NonNullable<Detail['proposed']>;
type Filters = { company: string; product: string; status: string };

const pageSize = 20;
const statuses = {
  IN_REVIEW: 'In review',
  CHANGES_REQUESTED: 'Changes requested',
  APPROVED: 'Approved',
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

/** Whole days since a timestamp, at request time. No targets are implied. */
function daysSince(value: string) {
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

function Waiting({ value }: { value: string }) {
  const days = daysSince(value);
  if (days === null) return null;
  return (
    <span className={s.age} data-age={days >= 7 ? 'week' : undefined}>
      {days === 0 ? 'Today' : days === 1 ? '1 day' : `${days} days`}
    </span>
  );
}

async function fetchQueue(params: Record<string, string>) {
  const response = await adminApplicationRequest(
    `product-reviews?${new URLSearchParams(params)}`,
  );
  if (!response.ok) return null;
  return (await response.json()) as Queue;
}

/* ---------- Queue ---------- */

function QueueView({
  queue,
  filters,
  totals,
}: {
  queue: Queue;
  filters: Filters;
  totals: Record<string, number | null>;
}) {
  const link = (next: Partial<Filters> & { page?: number }) => {
    const merged = { ...filters, ...next };
    const params = new URLSearchParams();
    if (merged.company) params.set('company', merged.company);
    if (merged.product) params.set('product', merged.product);
    params.set('status', merged.status);
    if (next.page) params.set('page', String(next.page));
    return `/product-reviews?${params}`;
  };
  const searched = Boolean(filters.company || filters.product);
  const filtered = searched || filters.status !== 'IN_REVIEW';
  return (
    <div className={s.desk}>
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Review queue</p>
          <h1 className={s.title}>Product review</h1>
          <p className={s.lede}>
            Tea listings, listing revisions and archive requests. An approved
            listing stays live while its revision is reviewed.
          </p>
        </div>
      </header>

      <nav aria-label="Review status" className={s.tabs}>
        {Object.entries(statuses).map(([value, label]) => (
          <Link
            key={value}
            href={link({ status: value })}
            aria-current={filters.status === value ? 'page' : undefined}
            className={s.tab}
          >
            <span>{label}</span>
            {totals[value] !== null && totals[value] !== undefined && (
              <span className={s.tabCount}>{totals[value]}</span>
            )}
          </Link>
        ))}
      </nav>

      <div className={s.filterRow}>
        <FilterBar clearHref="/product-reviews" active={filtered}>
          <input type="hidden" name="status" value={filters.status} />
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
        </FilterBar>
      </div>

      <p className={s.resultLine} aria-live="polite">
        <strong>{queue.total}</strong>{' '}
        {queue.total === 1 ? 'submission' : 'submissions'} ·{' '}
        {statuses[filters.status as keyof typeof statuses].toLowerCase()}
        {searched && ' · filtered'}
      </p>

      {queue.items.length === 0 ? (
        <div className={s.empty}>
          <Tray size={28} aria-hidden="true" />
          <div>
            <p className={s.emptyTitle}>
              No product submissions match these filters.
            </p>
            <p>
              {filtered
                ? 'Try another status, company or product.'
                : 'Submitted tea listings appear here as soon as a supplier sends them.'}
            </p>
          </div>
          {filtered && (
            <Link href="/product-reviews" className={s.textLink}>
              Clear filters
            </Link>
          )}
        </div>
      ) : (
        <QueueList items={queue.items} />
      )}

      <QueuePager
        label="Product review pages"
        page={queue.page}
        total={queue.total}
        pageSize={pageSize}
        href={(page) => link({ page })}
        previousLabel="Previous"
        nextLabel="Next"
        noun="submissions"
      />
    </div>
  );
}

function QueueList({ items }: { items: Item[] }) {
  return (
    <table className={s.queue}>
      <caption className="sr-only">Product submissions</caption>
      <thead>
        <tr>
          <th scope="col">Tea listing</th>
          <th scope="col">Request</th>
          <th scope="col">Status</th>
          <th scope="col">Submitted</th>
          <th scope="col">Waiting</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id}>
            <th scope="row">
              <Link href={`/product-reviews/${item.id}`} className={s.rowLink}>
                {item.title}
              </Link>
              <span className={s.rowSub}>{item.company}</span>
            </th>
            <td data-label="Request">
              {actionLabel(item.action)}
              <span className={s.rowSub}>Version {item.version}</span>
            </td>
            <td data-label="Status">
              <StatusChip status={item.status} />
            </td>
            <td data-label="Submitted">
              <QueueDate value={item.submittedAt} />
            </td>
            <td data-label="Waiting">
              {item.status === 'IN_REVIEW' ? (
                <Waiting value={item.submittedAt} />
              ) : (
                <span className={s.muted}>Decided</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ---------- Case ---------- */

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
    group: 'Listing',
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
      group: 'Specification',
      current: current ? before : undefined,
      proposed: after,
      changed: current ? before !== after : false,
    });
  }
  return rows;
}

function QueueRail({
  items,
  total,
  currentId,
}: {
  items: Item[] | null;
  total: number;
  currentId: string;
}) {
  return (
    <nav className={s.rail} aria-label="Submissions in review">
      <div className={s.railHead}>
        <Link href="/product-reviews" className={s.back}>
          <ArrowLeft size={14} aria-hidden="true" />
          Back to product reviews
        </Link>
        <p className={s.railTitle}>
          In review{items && <span className={s.tabCount}>{total}</span>}
        </p>
      </div>
      {items === null ? (
        <p className={s.railEmpty}>The queue could not be loaded.</p>
      ) : items.length === 0 ? (
        <p className={s.railEmpty}>Nothing else is waiting for review.</p>
      ) : (
        <ol className={s.railList}>
          {[...items]
            .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
            .map((item) => (
              <li key={item.id}>
                <Link
                  href={`/product-reviews/${item.id}`}
                  aria-current={item.id === currentId ? 'page' : undefined}
                  className={s.railItem}
                >
                  <span className={s.railItemTitle}>{item.title}</span>
                  <span className={s.railItemMeta}>
                    {item.company} · v{item.version}
                  </span>
                  <Waiting value={item.submittedAt} />
                </Link>
              </li>
            ))}
        </ol>
      )}
    </nav>
  );
}

function ReviewView({
  row,
  error,
  queue,
}: {
  row: Detail;
  error?: string;
  queue: Queue | null;
}) {
  const pending = row.status === 'IN_REVIEW';
  const proposed = row.proposed;
  const rows = proposed ? comparisonRows(row.current, proposed) : [];
  const changedRows = rows.filter((item) => item.changed);
  const hasCurrent = Boolean(row.current);
  const request = actionLabel(row.action, row.current);
  const history = [...row.history].sort((a, b) => b.version - a.version);
  return (
    <div className={s.console}>
      <QueueRail
        items={queue?.items ?? null}
        total={queue?.total ?? 0}
        currentId={row.id}
      />

      <div className={s.caseCol}>
        <header className={s.caseHead}>
          <Link href="/product-reviews" className={`${s.back} ${s.backMobile}`}>
            <ArrowLeft size={14} aria-hidden="true" />
            Back to product reviews
          </Link>
          <p className={s.eyebrow}>
            {request} · Version {row.version}
          </p>
          <div className={s.caseTitleRow}>
            <h1 className={s.caseTitle}>{row.title}</h1>
            <StatusChip status={row.status} />
          </div>
          <dl className={s.caseFacts}>
            <div>
              <dt>Supplier</dt>
              <dd>{row.company}</dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd>
                <QueueDate value={row.submittedAt} />
              </dd>
            </div>
            <div>
              <dt>{pending ? 'Waiting' : 'Decided'}</dt>
              <dd>
                {pending ? (
                  <Waiting value={row.submittedAt} />
                ) : row.reviewedAt ? (
                  <QueueDate value={row.reviewedAt} />
                ) : (
                  'Not recorded'
                )}
              </dd>
            </div>
            <div>
              <dt>Fields changed</dt>
              <dd>
                {hasCurrent
                  ? `${changedRows.length} of ${rows.length}`
                  : 'New listing'}
              </dd>
            </div>
          </dl>
        </header>

        {error && (
          <p role="alert" className={s.alert}>
            {Object.hasOwn(errors, error)
              ? errors[error]
              : 'The decision could not be recorded.'}
          </p>
        )}

        <div className={s.caseGrid}>
          <div className={s.caseMain}>
            <section
              className={s.panel}
              aria-labelledby="comparison-title"
              data-compare=""
            >
              <div className={s.panelHead}>
                <h2 id="comparison-title" className={s.panelTitle}>
                  {row.action === 'ARCHIVE'
                    ? 'Listing to archive'
                    : 'Listing comparison'}
                </h2>
                {hasCurrent && changedRows.length > 0 && (
                  <label className={s.toggle}>
                    <input type="checkbox" name="changed-only" />
                    Changed fields only
                  </label>
                )}
              </div>
              {hasCurrent && changedRows.length > 0 && (
                <p className={s.changeSummary}>
                  Changed: {changedRows.map((r) => r.field).join(', ')}
                </p>
              )}
              {proposed ? (
                <div
                  className={s.compare}
                  data-single={hasCurrent ? undefined : ''}
                >
                  <div className={s.compareHead} aria-hidden="true">
                    <span>Field</span>
                    {hasCurrent && <span>Current at submission</span>}
                    <span>
                      {row.action === 'ARCHIVE'
                        ? 'Listing'
                        : 'Proposed listing'}
                    </span>
                  </div>
                  {rows.map((item) => (
                    <div
                      key={`${item.group}-${item.field}`}
                      className={s.compareRow}
                      data-changed={item.changed ? '' : undefined}
                    >
                      <div className={s.compareField}>
                        {item.field}
                        {item.group === 'Specification' && (
                          <span className={s.compareGroup}>Specification</span>
                        )}
                        {item.changed && (
                          <span className="sr-only"> (changed)</span>
                        )}
                      </div>
                      {hasCurrent && (
                        <div className={s.compareValue} data-side="current">
                          <span className={s.compareTag} aria-hidden="true">
                            Current
                          </span>
                          <span>{item.current}</span>
                        </div>
                      )}
                      <div className={s.compareValue} data-side="proposed">
                        {hasCurrent && (
                          <span className={s.compareTag} aria-hidden="true">
                            Proposed
                          </span>
                        )}
                        <span>{item.proposed}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className={s.muted}>No listing for comparison.</p>
              )}
            </section>

            <section className={s.panel} aria-labelledby="media-title">
              <div className={s.panelHead}>
                <h2 id="media-title" className={s.panelTitle}>
                  Product media
                </h2>
                <span className={s.muted}>
                  {row.media.length
                    ? `${row.media.length} ${row.media.length === 1 ? 'file' : 'files'}`
                    : 'None attached'}
                </span>
              </div>
              {row.media.length ? (
                <ul className={s.mediaList}>
                  {row.media.map((media, index) => (
                    <li key={media.reviewId ?? `${media.label}-${index}`}>
                      {media.reviewId ? (
                        <Link
                          href={`/media-reviews/${media.reviewId}`}
                          className={s.mediaLink}
                        >
                          {media.label}
                          <ArrowSquareOut size={13} aria-hidden="true" />
                        </Link>
                      ) : (
                        <span className={s.mediaName}>{media.label}</span>
                      )}{' '}
                      <span className={s.mediaState}>
                        · {media.status.toLowerCase().replaceAll('_', ' ')}
                        {media.reviewStatus &&
                          media.reviewStatus !== media.status &&
                          ` · review ${media.reviewStatus.toLowerCase().replaceAll('_', ' ')}`}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={s.muted}>No media is attached to this listing.</p>
              )}
              <p className={s.panelNote}>
                Media files are reviewed in Media review. Statuses here are as
                reported by that queue.
              </p>
            </section>
          </div>

          <aside className={s.side} aria-label="Decision and history">
            {pending ? (
              <DecisionForm
                action={decideProduct.bind(null, row.id)}
                className={s.decision}
                destructive={{
                  REJECTED: {
                    title: 'Reject this listing submission?',
                    body: 'The supplier is told it was rejected, with your reason. Any approved listing stays as it is.',
                    confirm: 'Confirm rejection',
                  },
                }}
              >
                <h2 className={s.panelTitle}>Decision</h2>
                {!row.approvalAvailable && (
                  <p className={s.warn}>
                    The company or listing is currently ineligible for approval.
                  </p>
                )}
                <input type="hidden" name="version" value={row.version} />
                <label className={decision.field}>
                  Reason for corrections or rejection
                  <textarea
                    name="reason"
                    rows={4}
                    maxLength={2000}
                    className={decision.control}
                  />
                </label>
                <p className={s.hint}>
                  Required for corrections or rejection. The supplier sees it.
                </p>
                <label className={decision.confirm}>
                  <input type="checkbox" name="confirm" value="yes" required />I
                  confirm the selected decision
                </label>
                <div className={s.decisionActions}>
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
            ) : (
              <section className={s.decided} aria-label="Decision">
                <h2 className={s.panelTitle}>Decision</h2>
                <p>
                  This version is{' '}
                  <strong>{humanize(row.status).toLowerCase()}</strong>. No
                  further decision is open.
                </p>
              </section>
            )}

            <section className={s.panel} aria-labelledby="history-title">
              <div className={s.panelHead}>
                <h2 id="history-title" className={s.panelTitle}>
                  Review history
                </h2>
              </div>
              {history.length ? (
                <ol className={s.history}>
                  {history.map((item) => (
                    <li
                      key={item.id}
                      data-current={item.id === row.id ? '' : undefined}
                    >
                      <div className={s.historyHead}>
                        <Link
                          href={`/product-reviews/${item.id}`}
                          className={s.historyLink}
                          aria-current={item.id === row.id ? 'page' : undefined}
                        >
                          Version {item.version} · {actionLabel(item.action)}
                        </Link>
                        <StatusChip status={item.status} />
                      </div>
                      <p className={s.historyMeta}>
                        Submitted <QueueDate value={item.submittedAt} />
                        {item.reviewedAt && (
                          <>
                            {' '}
                            · Reviewed <QueueDate value={item.reviewedAt} />
                          </>
                        )}
                      </p>
                      {item.reviewerId && (
                        <p className={s.historyReviewer}>
                          Reviewer {item.reviewerId}
                        </p>
                      )}
                      {item.reason && (
                        <p className={s.historyReason}>{item.reason}</p>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className={s.muted}>No earlier decisions are recorded.</p>
              )}
            </section>
          </aside>
        </div>
      </div>
    </div>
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
    const [response, queue] = await Promise.all([
      adminApplicationRequest(`product-reviews/${id}`),
      fetchQueue({ status: 'IN_REVIEW', page: '1' }).catch(() => null),
    ]);
    if (response.status === 404) notFound();
    if (!response.ok) throw new Error('The product submission is unavailable.');
    return (
      <AdminShell admin={admin} section="product-reviews">
        <ReviewView
          row={(await response.json()) as Detail}
          error={query.error}
          queue={queue}
        />
      </AdminShell>
    );
  }
  const cleaned = (value?: string) =>
    typeof value === 'string' ? value.trim().slice(0, 100) : '';
  const filters: Filters = {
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
  // Per-status totals for the tabs, with the same search applied. A failed
  // count is left blank rather than shown as zero.
  const [response, ...counts] = await Promise.all([
    adminApplicationRequest(`product-reviews?${search}`),
    ...Object.keys(statuses).map((status) =>
      fetchQueue({
        company: filters.company,
        product: filters.product,
        status,
        page: '1',
      }).catch(() => null),
    ),
  ]);
  if (!response.ok) throw new Error('The product queue is unavailable.');
  const totals = Object.fromEntries(
    Object.keys(statuses).map((status, i) => [
      status,
      counts[i]?.total ?? null,
    ]),
  );
  return (
    <AdminShell admin={admin} section="product-reviews">
      <QueueView
        queue={(await response.json()) as Queue}
        filters={filters}
        totals={totals}
      />
    </AdminShell>
  );
}
