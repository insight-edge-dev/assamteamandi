import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import { DecisionForm } from '../../../components/review-client';
import {
  CaseFacts,
  CaseLayout,
  decision,
  DetailHeader,
  humanize,
  Panel,
  QueueDate,
  StatusChip,
} from '../../../components/queue';
import {
  adminApplicationRequest,
  currentAdmin,
} from '../../../lib/admin-session';
import { reviewApplication } from './actions';

const messages: Record<string, string> = {
  evidence:
    'Both private documents must pass safety checks and be reviewed before approval.',
  reason: 'Enter a reason for this decision.',
  conflict: 'This submission has changed. Review the current state.',
  denied: 'You do not have permission to make this decision.',
  invalid: 'The decision could not be recorded.',
};
const label = (value: string) => value.replaceAll('_', ' ').toLowerCase();
const evidenceLabels = {
  MISSING: 'Missing',
  PENDING: 'Awaiting check',
  REJECTED: 'Rejected',
  ACCEPTED: 'Accepted',
} as const;

function Field({
  term,
  children,
  wide = false,
}: {
  term: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-xs font-semibold tracking-wide text-(--ds-text-3) uppercase">
        {term}
      </dt>
      <dd className="mt-1 text-sm break-words whitespace-pre-wrap">
        {children}
      </dd>
    </div>
  );
}

function Chips({ items, empty }: { items: string[]; empty: string }) {
  if (!items.length) return <span className="text-(--ds-text-3)">{empty}</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span
          key={item}
          className="rounded-full bg-(--ds-leaf-100) px-2.5 py-0.5 text-xs font-semibold text-(--ds-forest-800)"
        >
          {item}
        </span>
      ))}
    </span>
  );
}

export default async function Application({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const admin = await currentAdmin();
  if (!admin) redirect('/login');
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const response = await adminApplicationRequest(`applications/${id}`);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('The application is unavailable.');
  const application =
    (await response.json()) as components['schemas']['ApplicationDetailDto'];
  const error = (await searchParams).error;
  const pending = application.status === 'IN_REVIEW';
  const canApprove =
    pending &&
    application.reviewAvailable &&
    application.evidenceStatus === 'ACCEPTED';
  return (
    <AdminShell admin={admin} section="applications">
      <DetailHeader
        backHref="/applications"
        backLabel="Back to applications"
        eyebrow={`Manufacturer application · Submission ${application.version}`}
        title={application.publicName}
        status={application.status}
      />
      {error && (
        <p role="alert" className={decision.alert}>
          {messages[error] ?? messages.invalid}
        </p>
      )}
      <CaseLayout
        rail={
          <>
            <CaseFacts
              title="Case"
              facts={[
                {
                  label: 'Location',
                  value: [
                    application.city,
                    application.region,
                    application.countryCode,
                  ]
                    .filter(Boolean)
                    .join(', '),
                },
                {
                  label: 'Submitted',
                  value: <QueueDate value={application.submittedAt} />,
                },
                {
                  label: 'Publication',
                  value: humanize(application.publicationStatus),
                },
                {
                  label: 'Evidence',
                  value: evidenceLabels[application.evidenceStatus],
                },
              ]}
            />
            <DecisionForm
              action={reviewApplication.bind(null, id)}
              destructive={{
                REJECTED: {
                  title: 'Reject this application?',
                  body: 'The company stays unpublished and the owner sees your reason. This does not affect business verification.',
                  confirm: 'Confirm rejection',
                },
              }}
            >
              <Panel title="Private evidence" id="evidence-title">
                {!application.reviewAvailable && (
                  <p className={decision.alert}>
                    Secure retrieval or safety scanning is unavailable. Approval
                    is blocked.
                  </p>
                )}
                {application.evidence.length === 0 && (
                  <p className="text-sm text-(--ds-text-2)">
                    No evidence is linked to this submission.
                  </p>
                )}
                <ul className="grid gap-3 text-sm">
                  {application.evidence.map((item) => (
                    <li
                      key={item.id}
                      className="grid content-start gap-2 rounded-xl border border-(--ds-line) p-3"
                    >
                      <p className="font-semibold break-all">
                        {item.originalFileName}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-(--ds-text-2)">
                        <span>{humanize(item.kind)}</span>
                        <StatusChip
                          status={item.scanStatus}
                          label={`Scan ${label(item.scanStatus)}`}
                        />
                        <span>{Math.ceil(item.byteSize / 1024)} KB</span>
                      </div>
                      {application.reviewAvailable &&
                        item.scanStatus === 'ACCEPTED' && (
                          <a
                            className="inline-flex min-h-11 items-center font-semibold text-(--ds-forest-800) underline underline-offset-4"
                            href={`/applications/${id}/evidence/${item.id}`}
                          >
                            Download private document
                          </a>
                        )}
                      {canApprove && (
                        <label className={decision.confirm}>
                          <input
                            type="checkbox"
                            name="reviewedEvidenceIds"
                            value={item.id}
                          />{' '}
                          I reviewed this {label(item.kind)} document
                        </label>
                      )}
                    </li>
                  ))}
                </ul>
              </Panel>
              {pending ? (
                <section
                  className={decision.form}
                  aria-labelledby="decision-title"
                >
                  <h2 id="decision-title" className={decision.title}>
                    Decision
                  </h2>
                  <p className={decision.note}>
                    Approval publishes the profile. It does not verify the
                    business; verification is a separate review.
                  </p>
                  <input
                    type="hidden"
                    name="version"
                    value={application.version}
                  />
                  <label className={decision.field}>
                    Reason for corrections or rejection
                    <textarea
                      className={decision.control}
                      name="reason"
                      maxLength={2000}
                      rows={3}
                    />
                  </label>
                  <div className={decision.actions}>
                    <button
                      className={decision.approve}
                      name="decision"
                      value="APPROVED"
                      disabled={!canApprove}
                    >
                      Approve publication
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
                      Reject application
                    </button>
                  </div>
                </section>
              ) : null}
            </DecisionForm>
            <Panel title="Submission history" id="history-title">
              <ol className="grid gap-3 text-sm">
                {application.history.map((item) => (
                  <li
                    key={item.id}
                    className="grid gap-1.5 border-l-2 border-(--ds-line-strong) pl-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/applications/${item.id}`}
                        className="inline-flex min-h-11 items-center font-semibold text-(--ds-forest-800) underline underline-offset-4"
                      >
                        Submission {item.version}
                      </Link>
                      <StatusChip status={item.status} />
                      <span className="text-(--ds-text-3)">
                        Submitted{' '}
                        {item.submittedAt?.slice(0, 10) ?? 'not recorded'}
                      </span>
                    </div>
                    {item.reviewedAt && (
                      <p className="text-(--ds-text-2)">
                        Reviewed {item.reviewedAt.slice(0, 10)}
                      </p>
                    )}
                    {item.reason && (
                      <p className="rounded-lg bg-(--ds-canvas) px-3 py-2 break-words whitespace-pre-wrap">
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
        <Panel title="Submitted profile" id="profile-title">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Field term="Legal name">{application.legalName}</Field>
            <Field term="Owner reference">
              <span className="font-mono text-xs break-all text-(--ds-text-2)">
                {application.ownerId}
              </span>
            </Field>
            <Field term="Business categories">
              <Chips items={application.categories} empty="None chosen" />
            </Field>
            <Field term="Tea specializations">
              <Chips
                items={[
                  ...application.teaTypes,
                  ...application.processingMethods,
                ]}
                empty="None chosen"
              />
            </Field>
            <Field term="Description" wide>
              {application.description || (
                <span className="text-(--ds-text-3)">No description</span>
              )}
            </Field>
            <Field term="Capabilities" wide>
              {application.capabilities.join(', ') || 'None listed'}
            </Field>
          </dl>
        </Panel>
        <Panel title="Contact channels" id="channels-title">
          {application.channels.length ? (
            <ul className="flex flex-wrap gap-2 text-sm">
              {application.channels.map((channel) => (
                <li
                  key={channel.kind}
                  className="flex items-center gap-2 rounded-xl border border-(--ds-line) px-3 py-2"
                >
                  <span className="font-semibold">
                    {humanize(channel.kind).replace('Whatsapp', 'WhatsApp')}
                  </span>
                  <StatusChip status={channel.status} />
                  <span className="text-xs text-(--ds-text-3)">
                    {channel.isActive ? 'active' : 'inactive'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-(--ds-text-2)">No channels submitted.</p>
          )}
          <p className="text-xs text-(--ds-text-3)">
            Destinations are private and never shown in review.
          </p>
        </Panel>
      </CaseLayout>
    </AdminShell>
  );
}
