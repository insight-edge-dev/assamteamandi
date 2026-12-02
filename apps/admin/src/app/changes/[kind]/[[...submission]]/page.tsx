import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../../components/admin-shell';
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
const words = (value: string) => value.toLowerCase().replaceAll('_', ' ');
const link = 'inline-flex min-h-11 items-center underline underline-offset-4';

function ReviewQueue({ kind, queue }: { kind: Kind; queue: Queue }) {
  return (
    <>
      <h1 className="font-display text-3xl">
        {kind === 'revisions'
          ? 'Pending profile revisions'
          : 'Pending contact proposals'}
      </h1>
      <nav
        aria-label="Change queues"
        className="my-5 flex flex-wrap gap-5 text-sm"
      >
        <Link
          aria-current={kind === 'revisions' ? 'page' : undefined}
          className={link}
          href="/changes/revisions"
        >
          Profile revisions
        </Link>
        <Link
          aria-current={kind === 'contacts' ? 'page' : undefined}
          className={link}
          href="/changes/contacts"
        >
          Contact proposals
        </Link>
      </nav>
      {queue.items.length ? (
        <ul className="divide-y divide-forest/20 border-y border-forest/20">
          {queue.items.map((item) => (
            <li className="py-3 text-sm" key={item.id}>
              <Link
                className={`${link} font-semibold`}
                href={`/changes/${kind}/${item.id}`}
              >
                {item.company}
              </Link>
              <p>
                {item.channel ?? `Version ${item.version}`} ·{' '}
                {item.submittedAt?.slice(0, 10)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p>No changes are awaiting review.</p>
      )}
      <nav
        aria-label="Review pages"
        className="mt-5 flex flex-wrap items-center gap-5 text-sm"
      >
        {queue.page > 1 && (
          <Link className={link} href={`?page=${queue.page - 1}`}>
            Previous page
          </Link>
        )}
        <p>
          Page {queue.page} · {queue.total} pending
        </p>
        {queue.page * 20 < queue.total && queue.page < 10_000 && (
          <Link className={link} href={`?page=${queue.page + 1}`}>
            Next page
          </Link>
        )}
      </nav>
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
  return (
    <>
      <Link className={`${link} text-sm`} href={`/changes/${kind}`}>
        Back to the queue
      </Link>
      <h1 className="font-display text-3xl">{item.company}</h1>
      <p className="mt-2">
        {item.channel ?? `Profile revision ${item.version}`} ·{' '}
        {words(item.status)}
      </p>
      {error && (
        <p role="alert" className="mt-4 border-l-4 border-clay bg-sage p-4">
          {Object.hasOwn(messages, error)
            ? messages[error]
            : 'The decision could not be recorded.'}
        </p>
      )}
      <section className="mt-6" aria-labelledby="comparison-title">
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
      <form
        action={reviewChange.bind(null, kind, item.id)}
        className="mt-6 space-y-4"
      >
        {item.evidence.length > 0 && (
          <section>
            <h2 className="font-display text-xl">Private evidence</h2>
            <ul className="mt-2 space-y-3 text-sm">
              {item.evidence.map((asset) => (
                <li key={asset.id}>
                  {words(asset.kind)} · {words(asset.scanStatus)}
                  {item.approvalAvailable && (
                    <div className="flex flex-wrap items-center gap-4">
                      <a
                        className={link}
                        href={`/changes/revisions/${item.id}/evidence/${asset.id}`}
                      >
                        Download private document
                      </a>
                      {pending && (
                        <label>
                          <input
                            type="checkbox"
                            name="reviewedEvidenceIds"
                            value={asset.id}
                          />{' '}
                          I reviewed this document
                        </label>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {pending && (
          <>
            {!item.approvalAvailable && (
              <p className="text-sm">
                Approval is blocked until evidence and eligibility checks pass.
              </p>
            )}
            <input type="hidden" name="version" value={item.version} />
            <label className="block text-sm font-semibold">
              Reason for corrections or rejection
              <textarea
                className="mt-1 block w-full max-w-xl border border-forest/30 bg-white p-2"
                name="reason"
                maxLength={2000}
                rows={3}
              />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="confirm" value="yes" required /> I
              confirm the selected decision
            </label>
            <div className="flex flex-wrap gap-3 text-sm">
              <button
                className="min-h-11 bg-forest px-4 text-paper disabled:opacity-50"
                name="decision"
                value="APPROVED"
                disabled={!item.approvalAvailable}
              >
                Approve change
              </button>
              <button
                className="min-h-11 border border-forest px-4"
                name="decision"
                value="CHANGES_REQUESTED"
              >
                Request corrections
              </button>
              <button
                className="min-h-11 border border-forest px-4"
                name="decision"
                value="REJECTED"
              >
                Reject change
              </button>
            </div>
          </>
        )}
      </form>
      <section className="mt-6 border-t border-forest/20 pt-4">
        <h2 className="font-display text-xl">Review history</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {item.history.map((entry) => (
            <li key={entry.id}>
              <Link className="underline" href={`/changes/${kind}/${entry.id}`}>
                {entry.submittedAt?.slice(0, 10)} · {words(entry.status)}
              </Link>
              {entry.reason && (
                <p className="whitespace-pre-wrap break-words">
                  {entry.reason}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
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
