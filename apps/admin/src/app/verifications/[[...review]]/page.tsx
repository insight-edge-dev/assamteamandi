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
import { decideVerification } from './actions';

type Queue = components['schemas']['VerificationQueueDto'];
type Detail = components['schemas']['VerificationDetailDto'];
const statuses = {
  IN_REVIEW: 'Pending',
  VERIFIED: 'Verified',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Rejected',
  REVOKED: 'Revoked',
  EXPIRED: 'Expired',
  UNVERIFIED: 'Unverified',
};
const errors: Record<string, string> = {
  CONFIRMATION_REQUIRED: 'Confirm the selected decision.',
  REVIEW_REASON_REQUIRED: 'Enter a reason for this decision.',
  REVIEW_CONFLICT_OF_INTEREST:
    'A business member cannot decide their own verification.',
  EVIDENCE_NOT_READY:
    'Confirm both documents after successful private retrieval and safety checks.',
  EVIDENCE_UNAVAILABLE: 'A private document could not be retrieved safely.',
  VERIFICATION_CONFLICT:
    'The verification state changed. Reload before reviewing.',
  VERIFICATION_INELIGIBLE: 'The business must be published before approval.',
};
const link = 'underline underline-offset-4';

function VerificationQueue({
  queue,
  filters,
}: {
  queue: Queue;
  filters: { company: string; status: string };
}) {
  const href = (page: number) =>
    `/verifications?${new URLSearchParams({ ...filters, page: String(page) })}`;
  const filtered = Boolean(filters.company || filters.status !== 'IN_REVIEW');
  return (
    <>
      <QueueHeader
        title="Business verification"
        description="Optional verification of published businesses from private identity and authority documents. Independent of publication approval."
        total={queue.total}
        totalLabel="matching"
      />
      <FilterBar clearHref="/verifications" active={filtered}>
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
          Status
          <select
            name="status"
            defaultValue={filters.status}
            className={filterControl}
          >
            {Object.entries(statuses)
              .filter(([key]) => key !== 'UNVERIFIED')
              .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
          </select>
        </label>
      </FilterBar>
      {queue.items.length ? (
        <QueueTable
          caption="Verification cases"
          firstColumn="Company"
          columns={['Status', 'Case', 'Submitted']}
          rows={queue.items.map((item) => ({
            key: item.id,
            href: `/verifications/${item.id}`,
            title: item.company,
            cells: [
              <StatusChip
                key="status"
                status={item.status}
                label={statuses[item.status]}
              />,
              `Version ${item.version}`,
              <QueueDate key="date" value={item.submittedAt} />,
            ],
          }))}
        />
      ) : (
        <QueueEmpty
          title="No verification cases match these filters."
          detail={
            filtered
              ? 'Try another status or company.'
              : 'Verification requests appear here when a published business submits documents.'
          }
          clearHref={filtered ? '/verifications' : undefined}
        />
      )}
      <QueuePager
        label="Verification queue pages"
        page={queue.page}
        total={queue.total}
        href={href}
        previousLabel="Previous"
        nextLabel="Next"
        noun="cases"
      />
    </>
  );
}

function VerificationDetail({ row, error }: { row: Detail; error?: string }) {
  const pending = row.status === 'IN_REVIEW';
  return (
    <>
      <Link href="/verifications" className={`${link} text-sm`}>
        Back to verification queue
      </Link>
      <h1 className="mt-2 break-words font-display text-3xl">{row.company}</h1>
      <p className="mt-2">
        {statuses[row.status]} · Version {row.version} · Publication{' '}
        {row.publicationStatus.toLowerCase()}
      </p>
      <dl className="mt-3 break-words text-sm">
        <dt className="font-semibold">Submitting owner</dt>
        <dd>
          {row.ownerName} · {row.ownerEmail}
        </dd>
      </dl>
      {error && (
        <p role="alert" className="mt-4 border-l-4 border-clay bg-sage p-4">
          {Object.hasOwn(errors, error)
            ? errors[error]
            : 'The decision could not be recorded.'}
        </p>
      )}
      <form
        action={decideVerification.bind(null, row.id)}
        className="mt-6 space-y-4 border-t border-forest/20 pt-4"
      >
        <input type="hidden" name="version" value={row.version} />
        <h2 className="font-display text-xl">Submitted evidence</h2>
        <ul className="space-y-3 text-sm">
          {row.evidence.map((item) => (
            <li key={item.id} className="break-words">
              <Link
                href={`/verifications/${row.id}/evidence/${item.id}`}
                className={link}
                prefetch={false}
              >
                {item.originalFileName}
              </Link>
              <p>
                {item.kind === 'BUSINESS_IDENTITY'
                  ? 'Business identity'
                  : 'Representative authority'}{' '}
                · {item.mimeType} · {Math.ceil(item.byteSize / 1024)} KB ·{' '}
                {item.scanStatus.toLowerCase()}
              </p>
              {pending && row.approvalAvailable && (
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    name="reviewedEvidence"
                    value={item.id}
                  />
                  I reviewed {item.originalFileName} as evidence for this
                  business
                </label>
              )}
            </li>
          ))}
        </ul>
        {pending && !row.approvalAvailable && (
          <p className="text-sm">
            Approval is unavailable until eligibility and private-document
            safety checks pass.
          </p>
        )}
        {(pending || row.canRevoke) && (
          <>
            <label className="block text-sm font-semibold">
              Reason for corrections, rejection or revocation
              <textarea
                name="reason"
                rows={3}
                maxLength={2000}
                className="mt-1 block w-full max-w-xl border border-forest/30 bg-white p-2"
              />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="confirm" value="yes" required /> I
              confirm the selected decision
            </label>
            <div className="flex flex-wrap gap-3 text-sm">
              {pending && (
                <>
                  <button
                    name="decision"
                    value="APPROVED"
                    disabled={!row.approvalAvailable}
                    className="min-h-11 bg-forest px-4 text-paper disabled:opacity-50"
                  >
                    Approve verification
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
                </>
              )}
              {row.canRevoke && (
                <button
                  name="decision"
                  value="REVOKED"
                  className="min-h-11 border border-forest px-4"
                >
                  Revoke verification
                </button>
              )}
            </div>
          </>
        )}
      </form>
      <section className="mt-6 border-t border-forest/20 pt-4">
        <h2 className="font-display text-xl">Verification history</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {row.history.map((item) => (
            <li key={item.id} className="break-words">
              <Link href={`/verifications/${item.id}`} className={link}>
                Version {item.version} · {statuses[item.status]}
              </Link>
              <p>Submitted {item.submittedAt.slice(0, 10)}</p>
              {item.reviewedAt && (
                <p>
                  Reviewed {item.reviewedAt.slice(0, 16).replace('T', ' ')} UTC
                  · {item.reviewerId}
                </p>
              )}
              {item.expiresAt && (
                <p>Expiry date {item.expiresAt.slice(0, 10)}</p>
              )}
              {item.reason && (
                <p className="whitespace-pre-wrap">{item.reason}</p>
              )}
              {item.revokedAt && (
                <p>
                  Revoked {item.revokedAt.slice(0, 16).replace('T', ' ')} UTC ·{' '}
                  {item.revokedById}
                </p>
              )}
              {item.revocationReason && (
                <p className="whitespace-pre-wrap">{item.revocationReason}</p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export default async function Verifications({
  params,
  searchParams,
}: {
  params: Promise<{ review?: string[] }>;
  searchParams: Promise<{
    company?: string;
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
    const response = await adminApplicationRequest(`verifications/${id}`);
    if (response.status === 404) notFound();
    if (!response.ok) throw new Error('The verification case is unavailable.');
    return (
      <AdminShell admin={admin} section="verifications">
        <VerificationDetail
          row={(await response.json()) as Detail}
          error={query.error}
        />
      </AdminShell>
    );
  }
  const filters = {
    company:
      typeof query.company === 'string'
        ? query.company.trim().slice(0, 100)
        : '',
    status:
      typeof query.status === 'string' &&
      query.status !== 'UNVERIFIED' &&
      Object.hasOwn(statuses, query.status)
        ? query.status
        : 'IN_REVIEW',
  };
  const page = Number(query.page ?? 1);
  const search = new URLSearchParams({
    ...filters,
    page: String(
      Number.isInteger(page) && page >= 1 && page <= 10000 ? page : 1,
    ),
  });
  const response = await adminApplicationRequest(`verifications?${search}`);
  if (!response.ok) throw new Error('The verification queue is unavailable.');
  return (
    <AdminShell admin={admin} section="verifications">
      <VerificationQueue
        queue={(await response.json()) as Queue}
        filters={filters}
      />
    </AdminShell>
  );
}
