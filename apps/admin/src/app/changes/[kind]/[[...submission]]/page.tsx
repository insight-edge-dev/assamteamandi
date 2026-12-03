import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../../components/admin-shell';
import { DecisionForm } from '../../../../components/review-client';
import {
  CaseFacts,
  CaseLayout,
  DetailHeader,
  Panel,
  QueueDate,
  QueueEmpty,
  QueueHeader,
  QueuePager,
  QueueTable,
  QueueTabs,
  ReviewHistory,
  StatusChip,
  decision,
  humanize,
} from '../../../../components/queue';
import {
  adminApplicationRequest,
  currentAdmin,
} from '../../../../lib/admin-session';
import { reviewChange } from './actions';

type Kind = 'revisions' | 'contacts';
type Detail = components['schemas']['ChangeDetailDto'];
type Queue = components['schemas']['ChangeQueueDto'];
const messages: Record<string, string> = {
  confirmation: 'Confirm the decision before submitting it.',
  EVIDENCE_NOT_READY:
    'Required private evidence must be safely reviewed before approval.',
  EVIDENCE_UNAVAILABLE: 'Private evidence is unavailable.',
  REVIEW_REASON_REQUIRED: 'Enter a reason for this decision.',
  CHANGE_CONFLICT: 'This submission changed. Review the current state.',
  CHANGE_NOT_APPROVABLE:
    'The submitted values or company are no longer eligible for approval.',
  REVIEW_CONFLICT_OF_INTEREST:
    'You cannot decide a change for your own company.',
};
const link = 'inline-flex min-h-11 items-center underline underline-offset-4';
const panelClass =
  'mt-4 grid gap-3 rounded-2xl border border-(--ds-line) bg-white p-4 sm:p-5';
const channelLabel = (channel: string | null) =>
  channel ? humanize(channel).replace('Whatsapp', 'WhatsApp') : null;

function ReviewQueue({ kind, queue }: { kind: Kind; queue: Queue }) {
  return (
    <>
      <QueueHeader
        title={
          kind === 'revisions'
            ? 'Pending profile revisions'
            : 'Pending contact proposals'
        }
        description={
          kind === 'revisions'
            ? 'Changes proposed to approved company profiles. The approved profile stays live until a decision.'
            : 'Replacement contact destinations. Destinations stay masked; the current channel stays live until a decision.'
        }
        total={queue.total}
        totalLabel="pending"
      />
      <QueueTabs
        label="Change queues"
        tabs={[
          {
            href: '/changes/revisions',
            label: 'Profile revisions',
            current: kind === 'revisions',
          },
          {
            href: '/changes/contacts',
            label: 'Contact proposals',
            current: kind === 'contacts',
          },
        ]}
      />
      {queue.items.length ? (
        <QueueTable
          caption={
            kind === 'revisions'
              ? 'Pending profile revisions'
              : 'Pending contact proposals'
          }
          firstColumn="Company"
          columns={[
            kind === 'revisions' ? 'Change' : 'Channel',
            'Status',
            'Submitted',
          ]}
          rows={queue.items.map((item) => ({
            key: item.id,
            href: `/changes/${kind}/${item.id}`,
            title: item.company,
            cells: [
              channelLabel(item.channel) ?? 'Profile revision',
              <StatusChip key="status" status={item.status} />,
              <QueueDate key="date" value={item.submittedAt} />,
            ],
          }))}
        />
      ) : (
        <QueueEmpty
          title="No changes are awaiting review."
          detail={
            kind === 'revisions'
              ? 'Profile revisions appear here when an approved company submits them.'
              : 'Contact proposals appear here when an approved company submits a replacement.'
          }
        />
      )}
      <QueuePager
        label="Review pages"
        page={queue.page}
        total={queue.total}
        href={(page) => `?page=${page}`}
        noun="pending"
      />
    </>
  );
}

function ReviewDetail({
  kind,
  item,
  error,
}: {
  kind: Kind;
  item: Detail;
  error?: string;
}) {
  const pending = item.status === 'IN_REVIEW';
  const channel = channelLabel(item.channel);
  return (
    <>
      <DetailHeader
        backHref={`/changes/${kind}`}
        eyebrow={kind === 'revisions' ? 'Profile revision' : 'Contact proposal'}
        title={item.company}
        status={item.status}
      />
      {error && (
        <p role="alert" className={decision.alert}>
          {Object.hasOwn(messages, error)
            ? messages[error]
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
                  label: 'Change',
                  value: channel
                    ? `${channel} destination`
                    : 'Approved profile revision',
                },
                {
                  label: 'Submitted',
                  value: <QueueDate value={item.submittedAt} />,
                },
                ...(item.reviewedAt
                  ? [
                      {
                        label: 'Reviewed',
                        value: <QueueDate value={item.reviewedAt} />,
                      },
                    ]
                  : []),
                { label: 'Fields changed', value: String(item.changes.length) },
              ]}
            />
            <DecisionForm
              action={reviewChange.bind(null, kind, item.id)}
              destructive={{
                REJECTED: {
                  title: 'Reject this change?',
                  body: 'The proposed values are discarded and the company sees your reason. The approved profile and contact channels stay live.',
                  confirm: 'Confirm rejection',
                },
              }}
            >
              {item.evidence.length > 0 && (
                <Panel title="Private evidence" id="evidence-title">
                  <ul className="grid gap-3 text-sm">
                    {item.evidence.map((asset) => (
                      <li
                        key={asset.id}
                        className="grid gap-2 rounded-xl border border-(--ds-line) p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">
                            {humanize(asset.kind)}
                          </span>
                          <StatusChip status={asset.scanStatus} />
                        </div>
                        {item.approvalAvailable && (
                          <div className="flex flex-wrap items-center gap-4">
                            <a
                              className={link}
                              href={`/changes/revisions/${item.id}/evidence/${asset.id}`}
                            >
                              Download private document
                            </a>
                            {pending && (
                              <label className={decision.confirm}>
                                <input
                                  type="checkbox"
                                  name="reviewedEvidenceIds"
                                  value={asset.id}
                                />
                                I reviewed this document
                              </label>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
              {pending ? (
                <section
                  className={decision.form}
                  aria-labelledby="decision-title"
                >
                  <h2 id="decision-title" className={decision.title}>
                    Decision
                  </h2>
                  {!item.approvalAvailable && (
                    <p className={decision.note}>
                      Approval is blocked until evidence and eligibility checks
                      pass.
                    </p>
                  )}
                  <input type="hidden" name="version" value={item.version} />
                  <label className={decision.field}>
                    Reason for corrections or rejection
                    <textarea
                      className={decision.control}
                      name="reason"
                      maxLength={2000}
                      rows={3}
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
                    <button
                      className={decision.approve}
                      name="decision"
                      value="APPROVED"
                      disabled={!item.approvalAvailable}
                    >
                      Approve change
                    </button>
                    <button
                      className={decision.secondary}
                      name="decision"
                      value="CHANGES_REQUESTED"
                    >
                      Request corrections
                    </button>
                    <button
                      className={decision.danger}
                      name="decision"
                      value="REJECTED"
                    >
                      Reject change
                    </button>
                  </div>
                </section>
              ) : (
                <p className={`${panelClass} text-sm text-(--ds-text-2)`}>
                  A decision is recorded for this submission. See the review
                  history below.
                </p>
              )}
            </DecisionForm>
            <Panel title="Review history" id="history-title">
              <ReviewHistory
                items={item.history}
                hrefFor={(id) => `/changes/${kind}/${id}`}
              />
            </Panel>
          </>
        }
      >
        <section className={panelClass} aria-labelledby="comparison-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="comparison-title" className="font-display text-xl">
              Current and proposed values
            </h2>
            {item.changes.length > 0 && (
              <p className="text-sm text-(--ds-text-2)">
                {item.changes.length}{' '}
                {item.changes.length === 1 ? 'field changes' : 'fields change'};
                unchanged fields are not listed
              </p>
            )}
          </div>
          {item.changes.length === 0 && (
            <p className="mt-2 text-sm">
              The submitted fields match the current profile.
            </p>
          )}
          {item.changes.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-(--ds-line) bg-white">
              <div
                className="hidden grid-cols-[minmax(8rem,0.6fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 border-b border-(--ds-line) bg-(--ds-canvas) px-4 py-2 text-xs font-semibold tracking-wide text-(--ds-text-3) uppercase md:grid"
                aria-hidden="true"
              >
                <span>Field</span>
                <span>Current (approved)</span>
                <span>Proposed</span>
              </div>
              {item.changes.map((change) => (
                <div
                  key={change.field}
                  className="grid gap-2 border-b border-(--ds-line) px-4 py-3 text-sm last:border-b-0 md:grid-cols-[minmax(8rem,0.6fr)_minmax(0,1fr)_minmax(0,1fr)] md:gap-4"
                >
                  <h3 className="font-semibold">{change.field}</h3>
                  <dl className="contents">
                    <div className="rounded-lg px-3 py-2 text-(--ds-text-2) md:bg-transparent md:p-0">
                      <dt className="text-xs font-semibold text-(--ds-text-3) md:sr-only">
                        Current
                      </dt>
                      <dd className="break-words whitespace-pre-wrap">
                        {change.current || 'None'}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-(--ds-mint-500)/40 bg-(--ds-mint-100) px-3 py-2 text-(--ds-mint-ink)">
                      <dt className="text-xs font-semibold md:sr-only">
                        Proposed
                      </dt>
                      <dd className="font-medium break-words whitespace-pre-wrap">
                        {change.proposed || 'None'}
                      </dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>
          )}
        </section>
      </CaseLayout>
    </>
  );
}

export default async function Changes({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string; submission?: string[] }>;
  searchParams: Promise<{ page?: string; error?: string }>;
}) {
  const { kind, submission = [] } = await params;
  const [id] = submission;
  if (
    (kind !== 'revisions' && kind !== 'contacts') ||
    submission.length > 1 ||
    (id && !/^[0-9a-f-]{36}$/i.test(id))
  )
    notFound();
  const admin = await currentAdmin();
  if (!admin) redirect('/login');
  const query = await searchParams;
  const requested = Number(query.page ?? 1);
  const page =
    Number.isInteger(requested) && requested >= 1 && requested <= 10_000
      ? requested
      : 1;
  const response = await adminApplicationRequest(
    id ? `changes/${kind}/${id}` : `changes/${kind}?page=${page}`,
  );
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('The review is unavailable.');
  return (
    <AdminShell admin={admin} section="changes">
      {id ? (
        <ReviewDetail
          kind={kind}
          item={(await response.json()) as Detail}
          error={query.error}
        />
      ) : (
        <ReviewQueue kind={kind} queue={(await response.json()) as Queue} />
      )}
    </AdminShell>
  );
}
