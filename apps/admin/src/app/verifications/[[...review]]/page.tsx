import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import {
  CaseFacts,
  CaseLayout,
  decision,
  DetailHeader,
  humanize,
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
      <DetailHeader
        backHref="/verifications"
        backLabel="Back to verification queue"
        eyebrow={`Business verification · Version ${row.version}`}
        title={row.company}
        status={row.status}
      />
      <p className="mb-2 rounded-xl border border-(--ds-line) bg-white px-4 py-3 text-sm text-(--ds-text-2)">
        <strong className="text-(--ds-text)">Two separate decisions.</strong>{' '}
        Publication approval controls whether the profile is public. Business
        verification adds a trust badge from private documents. Neither implies
        the other, and revoking verification does not unpublish the company.
      </p>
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
                {
                  label: 'Publication approval',
                  value: humanize(row.publicationStatus),
                },
                { label: 'Business verification', value: statuses[row.status] },
                {
                  label: 'Submitted',
                  value: <QueueDate value={row.submittedAt} />,
                },
                {
                  label: 'Expires',
                  value: row.expiresAt ? (
                    <QueueDate value={row.expiresAt} />
                  ) : (
                    'No expiry set'
                  ),
                },
              ]}
            />
            <DecisionForm
              action={decideVerification.bind(null, row.id)}
              destructive={{
                REJECTED: {
                  title: 'Reject this verification request?',
                  body: 'The business stays unverified and the owner sees your reason. Publication is unaffected.',
                  confirm: 'Confirm rejection',
                },
                REVOKED: {
                  title: 'Revoke business verification?',
                  body: 'The verified badge is removed from the public profile immediately. Publication is unaffected, and the reason is recorded in the history.',
                  confirm: 'Confirm revocation',
                },
              }}
            >
              <input type="hidden" name="version" value={row.version} />
              <Panel title="Submitted evidence" id="evidence-title">
                <ul className="grid gap-3 text-sm">
                  {row.evidence.map((item) => (
                    <li
                      key={item.id}
                      className="grid content-start gap-2 rounded-xl border border-(--ds-line) p-3 break-words"
                    >
                      <Link
                        href={`/verifications/${row.id}/evidence/${item.id}`}
                        className="inline-flex min-h-11 items-center font-semibold text-(--ds-forest-800) underline underline-offset-4"
                        prefetch={false}
                      >
                        {item.originalFileName}
                      </Link>
                      <div className="flex flex-wrap items-center gap-2 text-(--ds-text-2)">
                        <span>
                          {item.kind === 'BUSINESS_IDENTITY'
                            ? 'Business identity'
                            : 'Representative authority'}
                        </span>
                        <StatusChip
                          status={item.scanStatus}
                          label={`Scan ${item.scanStatus.toLowerCase().replaceAll('_', ' ')}`}
                        />
                        <span className="tabular-nums">
                          {item.mimeType} · {Math.ceil(item.byteSize / 1024)} KB
                        </span>
                      </div>
                      {pending && row.approvalAvailable && (
                        <label className={decision.confirm}>
                          <input
                            type="checkbox"
                            name="reviewedEvidence"
                            value={item.id}
                          />
                          I reviewed {item.originalFileName} as evidence for
                          this business
                        </label>
                      )}
                    </li>
                  ))}
                </ul>
                <p className={decision.note}>
                  Documents download privately through this review and are never
                  published.
                </p>
              </Panel>
              {pending || row.canRevoke ? (
                <section
                  className={decision.form}
                  aria-labelledby="decision-title"
                >
                  <h2 id="decision-title" className={decision.title}>
                    {pending ? 'Decision' : 'Revocation'}
                  </h2>
                  {pending && !row.approvalAvailable && (
                    <p className={decision.note}>
                      Approval is unavailable until eligibility and
                      private-document safety checks pass.
                    </p>
                  )}
                  {!pending && row.canRevoke && (
                    <p className={decision.note}>
                      This business is verified. Revoke only if the evidence no
                      longer supports verification.
                    </p>
                  )}
                  <label className={decision.field}>
                    Reason for corrections, rejection or revocation
                    <textarea
                      name="reason"
                      rows={3}
                      maxLength={2000}
                      className={decision.control}
                    />
                  </label>
                  <label className={decision.confirm}>
                    <input
                      type="checkbox"
                      name="confirm"
                      value="yes"
                      required
                    />{' '}
                    I confirm the selected decision
                  </label>
                  <div className={decision.actions}>
                    {pending && (
                      <>
                        <button
                          name="decision"
                          value="APPROVED"
                          disabled={!row.approvalAvailable}
                          className={decision.approve}
                        >
                          Approve verification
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
                      </>
                    )}
                    {row.canRevoke && (
                      <button
                        name="decision"
                        value="REVOKED"
                        className={decision.danger}
                      >
                        Revoke verification
                      </button>
                    )}
                  </div>
                </section>
              ) : null}
            </DecisionForm>
            <Panel title="Verification history" id="history-title">
              <ol className="grid gap-3 text-sm">
                {row.history.map((item) => (
                  <li
                    key={item.id}
                    className="grid gap-1.5 border-l-2 border-(--ds-line-strong) pl-3 break-words"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/verifications/${item.id}`}
                        className="inline-flex min-h-11 items-center font-semibold text-(--ds-forest-800) underline underline-offset-4"
                      >
                        Version {item.version}
                      </Link>
                      <StatusChip
                        status={item.status}
                        label={statuses[item.status]}
                      />
                    </div>
                    <p className="text-(--ds-text-2)">
                      Submitted {item.submittedAt.slice(0, 10)}
                    </p>
                    {item.reviewedAt && (
                      <p className="text-(--ds-text-2)">
                        Reviewed{' '}
                        {item.reviewedAt.slice(0, 16).replace('T', ' ')} UTC ·{' '}
                        {item.reviewerId}
                      </p>
                    )}
                    {item.expiresAt && (
                      <p className="text-(--ds-text-2)">
                        Expiry date {item.expiresAt.slice(0, 10)}
                      </p>
                    )}
                    {item.reason && (
                      <p className="rounded-lg bg-(--ds-canvas) px-3 py-2 whitespace-pre-wrap">
                        {item.reason}
                      </p>
                    )}
                    {item.revokedAt && (
                      <p className="text-(--ds-text-2)">
                        Revoked {item.revokedAt.slice(0, 16).replace('T', ' ')}{' '}
                        UTC · {item.revokedById}
                      </p>
                    )}
                    {item.revocationReason && (
                      <p className="rounded-lg bg-(--ds-copper-100) px-3 py-2 whitespace-pre-wrap text-(--ds-copper-ink)">
                        {item.revocationReason}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </Panel>
          </>
        }
      >
        <Panel title="Submitting owner" id="owner-title">
          <p className="text-sm break-words">
            {row.ownerName} · {row.ownerEmail}
          </p>
          <p className={decision.note}>
            Shown only to administrators for this review.
          </p>
        </Panel>
      </CaseLayout>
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
