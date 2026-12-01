import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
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
      <Link
        className="inline-flex min-h-11 items-center text-sm underline"
        href="/applications"
      >
        Back to applications
      </Link>
      <h1 className="font-display text-3xl">{application.publicName}</h1>
      <p className="mt-2">
        Submission {application.version} · {label(application.status)} ·
        Publication {label(application.publicationStatus)}
      </p>
      {error && (
        <p role="alert" className="mt-4 border-l-4 border-clay bg-sage p-4">
          {messages[error] ?? messages.invalid}
        </p>
      )}
      <section className="mt-6 border-t border-forest/20 pt-4">
        <h2 className="font-display text-xl">Submitted profile</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div>
            <dt className="font-semibold">Legal name</dt>
            <dd>{application.legalName}</dd>
          </div>
          <div>
            <dt className="font-semibold">Location</dt>
            <dd>
              {application.city}, {application.region},{' '}
              {application.countryCode}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Owner reference</dt>
            <dd className="break-all">{application.ownerId}</dd>
          </div>
          <div>
            <dt className="font-semibold">Business categories</dt>
            <dd>{application.categories.join(', ')}</dd>
          </div>
          <div>
            <dt className="font-semibold">Tea specializations</dt>
            <dd>
              {[...application.teaTypes, ...application.processingMethods].join(
                ', ',
              )}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Description</dt>
            <dd className="whitespace-pre-wrap break-words">
              {application.description}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Capabilities</dt>
            <dd>{application.capabilities.join(', ') || 'None listed'}</dd>
          </div>
        </dl>
      </section>
      <section className="mt-6 border-t border-forest/20 pt-4">
        <h2 className="font-display text-xl">Contact channels</h2>
        {application.channels.length ? (
          <ul className="mt-2 text-sm">
            {application.channels.map((channel) => (
              <li key={channel.kind}>
                {label(channel.kind)} · {label(channel.status)} ·{' '}
                {channel.isActive ? 'active' : 'inactive'}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm">No channels submitted.</p>
        )}
      </section>
      <form
        action={reviewApplication.bind(null, id)}
        className="mt-6 border-t border-forest/20 pt-4"
      >
        <h2 className="font-display text-xl">Private evidence</h2>
        {!application.reviewAvailable && (
          <p className="mt-2 text-sm">
            Secure retrieval or safety scanning is unavailable. Approval is
            blocked.
          </p>
        )}
        {application.evidence.length === 0 && (
          <p className="mt-2 text-sm">
            No evidence is linked to this submission.
          </p>
        )}
        <ul className="mt-3 space-y-3 text-sm">
          {application.evidence.map((item) => (
            <li key={item.id} className="border-l-2 border-leaf pl-3">
              <p className="break-all font-semibold">{item.originalFileName}</p>
              <p>
                {label(item.kind)} · {label(item.scanStatus)} ·{' '}
                {Math.ceil(item.byteSize / 1024)} KB
              </p>
              {application.reviewAvailable &&
                item.scanStatus === 'ACCEPTED' && (
                  <a
                    className="inline-flex min-h-11 items-center underline"
                    href={`/applications/${id}/evidence/${item.id}`}
                  >
                    Download private document
                  </a>
                )}
              {canApprove && (
                <label className="flex min-h-11 items-center gap-2">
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
        {pending && (
          <div className="mt-6 space-y-3">
            <input type="hidden" name="version" value={application.version} />
            <label className="block text-sm font-semibold">
              Reason for corrections or rejection
              <textarea
                className="mt-1 block w-full max-w-xl border border-forest/30 bg-white p-2"
                name="reason"
                maxLength={2000}
                rows={3}
              />
            </label>
            <div className="flex flex-wrap gap-3 text-sm">
              <button
                className="min-h-11 bg-forest px-4 text-paper disabled:opacity-50"
                name="decision"
                value="APPROVED"
                disabled={!canApprove}
              >
                Approve publication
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
                Reject application
              </button>
            </div>
          </div>
        )}
      </form>
      <section className="mt-6 border-t border-forest/20 pt-4">
        <h2 className="font-display text-xl">Submission history</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {application.history.map((item) => (
            <li key={item.id}>
              <Link href={`/applications/${item.id}`} className="underline">
                Submission {item.version}
              </Link>{' '}
              · {item.submittedAt?.slice(0, 10)} · {label(item.status)}
              {item.reviewedAt && (
                <p>Reviewed {item.reviewedAt.slice(0, 10)}</p>
              )}
              {item.reason && (
                <p className="whitespace-pre-wrap break-words">{item.reason}</p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}
