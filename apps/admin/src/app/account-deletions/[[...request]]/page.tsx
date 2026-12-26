import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import {
  CaseFacts,
  CaseLayout,
  decision as form,
  DetailHeader,
  Panel,
  QueueDate,
  QueueEmpty,
  QueueHeader,
  QueuePager,
  QueueTable,
  QueueTabs,
  StatusChip,
} from '../../../components/queue';
import {
  adminApplicationRequest,
  currentAdmin,
} from '../../../lib/admin-session';
import { SubmitButton } from '../../companies/[[...company]]/submit-button';
import { assignDeletion, decideDeletion } from './actions';

type DeletionPage = components['schemas']['AccountDeletionPageDto'];
type Deletion = components['schemas']['AccountDeletionDetailDto'];
type Status = Deletion['status'];

/** Chip tone comes from the shared map's key; the label is this queue's own. */
const statusView: Record<Status, { chip: string; label: string }> = {
  REQUESTED: { chip: 'PENDING', label: 'Deletion requested' },
  UNDER_REVIEW: { chip: 'IN_REVIEW', label: 'Under review' },
  APPROVED_PENDING_PROCESSING: {
    chip: 'CHANGES_REQUESTED',
    label: 'Approved, pending processing',
  },
  REJECTED: { chip: 'REJECTED', label: 'Rejected' },
  CANCELLED: { chip: 'WITHDRAWN', label: 'Cancelled' },
  COMPLETED: { chip: 'ARCHIVED', label: 'Completed' },
};
const filters = [
  ['open', 'Open'],
  ['REJECTED', 'Rejected'],
  ['CANCELLED', 'Cancelled'],
] as const;
const actionLabels: Record<string, string> = {
  REQUESTED: 'Deletion requested',
  ASSIGNED: 'Review assigned',
  APPROVED: 'Approved, pending processing',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
};
const decisionCopy = {
  approve: {
    title: 'Approve deletion',
    confirm:
      'Confirm approval. The account stays closed; nothing is erased until the retention policy is approved.',
  },
  reject: {
    title: 'Reject request',
    confirm: 'Confirm rejection. The account reopens and its holder is told.',
  },
  cancel: {
    title: 'Cancel request',
    confirm:
      'Confirm cancellation on the account holder’s behalf. The account reopens.',
  },
} as const;
const handlingLabels = {
  blocks: 'Blocks approval',
  retain: 'Kept (business and audit record)',
  'erase-later': 'Personal data for final processing',
} as const;
const errors: Record<string, string> = {
  CONFIRMATION_REQUIRED: 'Confirm this action before saving.',
  ACCOUNT_DELETION_REASON: 'Enter a reason.',
  ACCOUNT_DELETION_CONFLICT:
    'The request changed. Review its current state before trying again.',
  ACCOUNT_DELETION_BLOCKED:
    'Resolve the business membership or administrator access before approving.',
  ACCOUNT_DELETION_NOT_FOUND: 'The request is unavailable.',
};

function Chip({ status }: { status: Status }) {
  return (
    <StatusChip
      status={statusView[status].chip}
      label={statusView[status].label}
    />
  );
}

function DeletionList({
  data,
  filter,
}: {
  data: DeletionPage;
  filter: string;
}) {
  const pageLink = (page: number) =>
    `/account-deletions?${new URLSearchParams({ status: filter, page: String(page) })}`;
  return (
    <>
      <QueueHeader
        eyebrow="Accounts"
        title="Account deletions"
        description="Buyer requests to delete an account. Review records a decision only: approval keeps the account closed, and nothing is erased until the owner approves a retention policy."
        total={data.total}
        totalLabel={filter === 'open' ? 'open' : 'requests'}
      />
      <QueueTabs
        label="Request status"
        tabs={filters.map(([value, label]) => ({
          href: `/account-deletions?status=${value}`,
          label,
          current: filter === value,
        }))}
      />
      {data.items.length ? (
        <QueueTable
          caption="Account deletion requests"
          firstColumn="Account"
          columns={['Status', 'Requested', 'Reviewer']}
          rows={data.items.map((item) => ({
            key: item.id,
            href: `/account-deletions/${item.id}`,
            title: item.accountName,
            subtitle: item.accountEmail,
            cells: [
              <Chip key="status" status={item.status} />,
              <QueueDate key="requested" value={item.requestedAt} />,
              item.assignedAdminName ?? 'Unassigned',
            ],
          }))}
        />
      ) : (
        <QueueEmpty title="No account deletion requests in this view." />
      )}
      <QueuePager
        label="Request pages"
        page={data.page}
        total={data.total}
        href={pageLink}
        previousLabel="Previous"
        nextLabel="Next"
        noun="requests"
      />
    </>
  );
}

function DeletionDetail({
  request,
  error,
}: {
  request: Deletion;
  error?: string;
}) {
  return (
    <>
      <DetailHeader
        backHref="/account-deletions"
        backLabel="Back to account deletions"
        eyebrow="Account deletion request"
        title={request.accountName}
        facts={[
          { label: 'Email', value: request.accountEmail },
          { label: 'Status', value: <Chip status={request.status} /> },
          {
            label: 'Requested',
            value: <QueueDate value={request.requestedAt} />,
          },
        ]}
      />
      {error && (
        <p role="alert" className={form.alert}>
          {Object.hasOwn(errors, error)
            ? errors[error]
            : 'The action could not be recorded.'}
        </p>
      )}
      <CaseLayout
        rail={
          <>
            <CaseFacts
              title="Review"
              facts={[
                {
                  label: 'Reviewer',
                  value: request.assignedAdminName ?? 'Unassigned',
                },
                {
                  label: 'Account access',
                  value:
                    request.accountStatus === 'ACTIVE'
                      ? 'Open'
                      : 'Closed while the request is open',
                },
                {
                  label: 'Final processing',
                  value: request.processingAvailable
                    ? 'Available'
                    : 'Waiting for the owner’s retention policy',
                },
              ]}
            />
            {request.canAssign && (
              <form
                className={form.form}
                action={assignDeletion.bind(null, request.id)}
              >
                <h2 className={form.title}>
                  {request.assignedAdminId
                    ? 'Take over this review'
                    : 'Start review'}
                </h2>
                <p className="text-sm text-(--ds-text-2)">
                  Assigns the request to you. Only the assigned reviewer can
                  record a decision.
                </p>
                <input type="hidden" name="version" value={request.version} />
                <div className={form.actions}>
                  <SubmitButton
                    label={
                      request.assignedAdminId
                        ? 'Take over review'
                        : 'Start review'
                    }
                  />
                </div>
              </form>
            )}
            {request.allowedDecisions.map((choice) => (
              <form
                key={choice}
                className={form.form}
                action={decideDeletion.bind(null, request.id, choice)}
              >
                <h2 className={form.title}>{decisionCopy[choice].title}</h2>
                <input type="hidden" name="version" value={request.version} />
                <label className={form.field}>
                  Reason (kept in the review history, not shown to the account
                  holder)
                  <textarea
                    name="reason"
                    className={form.control}
                    rows={3}
                    required
                    maxLength={2000}
                  />
                </label>
                <label className={form.confirm}>
                  <input type="checkbox" name="confirm" value="yes" required />
                  {decisionCopy[choice].confirm}
                </label>
                <div className={form.actions}>
                  <SubmitButton label={decisionCopy[choice].title} />
                </div>
              </form>
            ))}
          </>
        }
      >
        <Panel title="What the account holds" id="impact-title">
          {request.blockers.length > 0 && (
            <p role="note" className={form.alert}>
              Approval is blocked until the business membership or administrator
              access below is resolved. Nothing may be orphaned.
            </p>
          )}
          <ul className="grid gap-2 text-sm">
            {request.impact.map((line) => (
              <li
                key={line.key}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-(--ds-line) pb-2 break-words"
              >
                <span>{line.label}</span>
                <span className="text-(--ds-text-2)">
                  <strong className="text-(--ds-text-1)">{line.count}</strong> ·{' '}
                  {handlingLabels[line.handling]}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-(--ds-text-2)">
            Approval does not delete anything. Business and audit records are
            kept with their actor; personal data waits for final processing
            under the retention policy the owner has yet to approve.
          </p>
        </Panel>
        <Panel title="Review history" id="history-title">
          <ol className="grid gap-3">
            {request.history.map((event) => (
              <li
                className="grid gap-1 border-l-2 border-(--ds-line-strong) pl-3 text-sm break-words"
                key={event.id}
              >
                <p className="font-semibold">
                  {actionLabels[event.action] ?? event.action}
                </p>
                <p className="text-(--ds-text-2)">
                  <time dateTime={event.createdAt}>
                    {new Date(event.createdAt).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                      timeZone: 'Asia/Kolkata',
                    })}{' '}
                    IST
                  </time>{' '}
                  ·{' '}
                  {event.byAccountHolder
                    ? 'Account holder'
                    : `Administrator ${event.actorName}`}
                </p>
                {event.reason && (
                  <p className="rounded-lg bg-(--ds-canvas) px-3 py-2 whitespace-pre-wrap">
                    {event.reason}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </Panel>
      </CaseLayout>
    </>
  );
}

export default async function AccountDeletions({
  params,
  searchParams,
}: {
  params: Promise<{ request?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { request = [] } = await params;
  const [id] = request;
  if (request.length > 1 || (id && !/^[0-9a-f-]{36}$/i.test(id))) notFound();
  const admin = await currentAdmin();
  if (!admin) redirect('/login');
  const query = await searchParams;
  const filter = filters.some(([value]) => value === query.status)
    ? (query.status as string)
    : 'open';
  const requested = Number(query.page ?? 1);
  const page =
    Number.isInteger(requested) && requested > 0 && requested <= 10000
      ? requested
      : 1;
  const response = await adminApplicationRequest(
    id
      ? `account-deletions/${id}`
      : `account-deletions?${new URLSearchParams({ status: filter, page: String(page) })}`,
  );
  if (response.status === 404) notFound();
  if (response.status === 403) redirect('/unauthorized');
  if (!response.ok) throw new Error('Account deletion review is unavailable.');
  return (
    <AdminShell admin={admin} section="account-deletions">
      {id ? (
        <DeletionDetail
          request={(await response.json()) as Deletion}
          error={typeof query.error === 'string' ? query.error : undefined}
        />
      ) : (
        <DeletionList
          data={(await response.json()) as DeletionPage}
          filter={filter}
        />
      )}
    </AdminShell>
  );
}
