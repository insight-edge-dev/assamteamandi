import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import { DetailHeader, Panel, decision } from '../../../components/queue';
import {
  DecisionForm,
  ProtectedPreview,
} from '../../../components/review-client';
import {
  CaseFacts,
  CaseLayout,
  FilterBar,
  filterControl,
  filterField,
  QueueDate,
  QueueEmpty,
  QueueHeader,
  QueuePager,
  QueueTable,
  StatusChip,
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
  removal,
}: {
  id: string;
  target: 'current' | 'proposed';
  asset: Detail['current'];
  removal: boolean;
}) {
  const path = `/media-reviews/${id}/content/${target}`;
  const title =
    target === 'current'
      ? removal
        ? 'Asset to remove'
        : 'Previous asset'
      : 'Proposed asset';
  return (
    <section
      className="grid min-w-0 content-start gap-3 rounded-xl border border-(--ds-line) p-3"
      aria-label={title}
    >
      <h3 className="text-xs font-semibold tracking-wide text-(--ds-text-3) uppercase">
        {title}
      </h3>
      {asset ? (
        <>
          {asset.mimeType === 'application/pdf' ? (
            <div className="flex min-h-24 items-center gap-3 rounded-xl bg-(--ds-canvas) p-4 text-sm">
              <span className="rounded-md bg-(--ds-copper-100) px-2 py-1 text-xs font-bold text-(--ds-copper-ink)">
                PDF
              </span>
              Brochures are not previewed inline; download the checked file.
            </div>
          ) : (
            <ProtectedPreview src={path} alt={asset.altText} />
          )}
          <p className="font-semibold break-all">{asset.fileName}</p>
          <p className="text-sm text-(--ds-text-2)">
            <span className="tabular-nums">
              {asset.mimeType} · {Math.ceil(asset.byteSize / 1024)} KB
              {asset.width && asset.height
                ? ` · ${asset.width} × ${asset.height}`
                : ''}
            </span>
          </p>
          {asset.altText && (
            <p className="text-sm text-(--ds-text-2)">
              Alt text: {asset.altText}
            </p>
          )}
          <a href={path} className={`${link} text-sm font-semibold`}>
            {asset.mimeType === 'application/pdf'
              ? 'Download checked brochure'
              : 'Open protected preview'}
          </a>
        </>
      ) : (
        <p className="text-sm text-(--ds-text-2)">No asset for comparison.</p>
      )}
    </section>
  );
}

function DetailView({ row, error }: { row: Detail; error?: string }) {
  const removal = row.action === 'REMOVE';
  return (
    <>
      <DetailHeader
        backHref="/media-reviews"
        backLabel="Back to media reviews"
        eyebrow={`${categories[row.category]} · ${action(row.action)}`}
        title={row.company}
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
                { label: 'Media type', value: categories[row.category] },
                { label: 'Product', value: row.product ?? 'Company media' },
                {
                  label: 'Request',
                  value: removal ? 'Remove from profile' : 'Publish',
                },
                {
                  label: 'Submitted',
                  value: <QueueDate value={row.submittedAt} />,
                },
              ]}
            />
            {row.status === 'IN_REVIEW' && (
              <DecisionForm
                action={decideMedia.bind(null, row.id)}
                className={decision.form}
                destructive={{
                  REJECTED: {
                    title: 'Reject this media submission?',
                    body: 'The file stays private and the supplier sees your reason. Approved media already on the profile is unchanged.',
                    confirm: 'Confirm rejection',
                  },
                }}
              >
                <h2 className={decision.title}>Decision</h2>
                {row.approvalBlock && (
                  <p className={decision.note}>{row.approvalBlock}</p>
                )}
                <input type="hidden" name="version" value={row.version} />
                <label className={decision.field}>
                  Reason for corrections or rejection
                  <textarea
                    name="reason"
                    maxLength={2000}
                    rows={3}
                    className={decision.control}
                  />
                </label>
                <label className={decision.confirm}>
                  <input type="checkbox" name="confirm" value="yes" required />{' '}
                  I confirm the selected decision
                </label>
                <div className={decision.actions}>
                  <button
                    name="decision"
                    value="APPROVED"
                    disabled={!row.approvalAvailable}
                    className={decision.approve}
                  >
                    Approve {removal ? 'removal' : 'media'}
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
                        className="inline-flex min-h-11 items-center font-semibold text-(--ds-forest-800) underline underline-offset-4"
                        href={`/media-reviews/${item.id}`}
                      >
                        {action(item.action)} · {item.submittedAt.slice(0, 10)}
                      </Link>
                      <StatusChip status={item.status} />
                    </div>
                    {item.reviewedAt && (
                      <p className="text-(--ds-text-2)">
                        Reviewed {item.reviewedAt.slice(0, 10)}
                        {item.reviewerId && ` · ${item.reviewerId}`}
                      </p>
                    )}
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
          title={removal ? 'Removal request' : 'Files'}
          id="files-title"
          aside={
            <p className={decision.note}>
              Files are served only through this authenticated review; nothing
              is public until approved.
            </p>
          }
        >
          <div className="grid gap-3 md:grid-cols-2">
            <Preview
              id={row.id}
              target="current"
              asset={row.current}
              removal={removal}
            />
            {!removal && (
              <Preview
                id={row.id}
                target="proposed"
                asset={row.proposed}
                removal={false}
              />
            )}
          </div>
        </Panel>
      </CaseLayout>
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
