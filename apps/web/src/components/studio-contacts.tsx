'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import { button, focus, input } from './ui';

type Channel = components['schemas']['StudioContactDto'];
type Draft = components['schemas']['OrganizationDraftDto'];
const kinds = ['WHATSAPP', 'PHONE', 'EMAIL', 'WEBSITE'] as const;
type Kind = (typeof kinds)[number];
const labels: Record<Kind, string> = {
  WHATSAPP: 'WhatsApp',
  PHONE: 'Phone',
  EMAIL: 'Email',
  WEBSITE: 'Website',
};
export function StudioContacts({ id }: { id: string }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      accountRequest<Draft>(`/studio/organizations/${id}`),
      accountRequest<Channel[]>(`/studio/organizations/${id}/contacts`),
    ])
      .then(([company, saved]) => {
        if (active) {
          setDraft(company);
          setChannels(saved);
        }
      })
      .catch((reason) => {
        if (active) {
          setAuthRequired(
            reason instanceof AccountError && reason.status === 401,
          );
          setError(
            reason instanceof AccountError
              ? reason.message
              : 'Contact settings could not be loaded.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [id]);
  async function save(event: FormEvent<HTMLFormElement>, kind: Kind) {
    event.preventDefault();
    const form = event.currentTarget;
    const destination = String(new FormData(form).get('destination') ?? '');
    setBusy(true);
    setError('');
    setAuthRequired(false);
    setNotice('');
    try {
      const channel = await accountRequest<Channel>(
        `/studio/organizations/${id}/contacts/${kind}`,
        'PUT',
        { destination },
      );
      setChannels((items) => [
        ...items.filter((item) => item.kind !== kind),
        channel,
      ]);
      form.reset();
      setNotice(
        draft?.status === 'APPROVED'
          ? `${labels[kind]} replacement saved privately. The approved destination remains available until this change is reviewed.`
          : `${labels[kind]} saved as a private draft. It remains unavailable to buyers until review.`,
      );
    } catch (reason) {
      setAuthRequired(reason instanceof AccountError && reason.status === 401);
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'The contact setting could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  }
  const editable =
    draft?.role === 'OWNER' &&
    ['DRAFT', 'REJECTED', 'APPROVED'].includes(draft.status);
  return (
    <div className="mt-8 border-t border-forest/25 pt-7">
      <Link
        href={`/studio/${id}`}
        className={`text-sm underline underline-offset-4 ${focus}`}
      >
        Back to company profile
      </Link>
      {!draft && !error && (
        <p role="status" className="mt-6">
          Loading private contact settings…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-6 border-l-4 border-clay bg-sage p-4 text-sm"
        >
          {error}{' '}
          {authRequired && (
            <Link href="/login" className={`underline ${focus}`}>
              Sign in
            </Link>
          )}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mt-6 border-l-4 border-leaf bg-sage p-4 text-sm"
        >
          {notice}
        </p>
      )}
      {draft && (
        <div className="mt-8">
          <h2 className="font-display text-2xl">{draft.publicName} channels</h2>
          <p className="mt-3 max-w-2xl text-sm">
            Saved destinations are never displayed here. To change one, enter
            the replacement below. For an approved company, the current
            destination remains available while the replacement awaits review.
          </p>
          <div className="mt-7 grid gap-8 md:grid-cols-2">
            {kinds.map((kind) => {
              const channel = channels.find((item) => item.kind === kind);
              return (
                <section key={kind} className="border-t border-forest/25 pt-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h3 className="font-display text-xl">{labels[kind]}</h3>
                    <span className="text-xs font-semibold uppercase tracking-wide">
                      {channel
                        ? channel.isActive && channel.status === 'APPROVED'
                          ? 'Available to buyers'
                          : `${channel.status} · private`
                        : 'Not set'}
                    </span>
                  </div>
                  {channel?.pendingStatus &&
                    channel.pendingStatus !== 'CHANGES_REQUESTED' && (
                      <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-clay">
                        Replacement{' '}
                        {channel.pendingStatus
                          .toLowerCase()
                          .replaceAll('_', ' ')}
                      </p>
                    )}
                  {channel?.reviewStatus && (
                    <div className="mt-3 text-sm">
                      <p className="font-semibold">
                        {channel.reviewStatus === 'APPROVED'
                          ? 'Replacement approved'
                          : channel.reviewStatus === 'REJECTED'
                            ? 'Replacement rejected'
                            : 'Changes requested'}
                      </p>
                      {channel.reviewReason && (
                        <p className="whitespace-pre-wrap break-words">
                          {channel.reviewReason}
                        </p>
                      )}
                    </div>
                  )}
                  {editable && channel?.pendingStatus !== 'IN_REVIEW' && (
                    <form
                      onSubmit={(event) => void save(event, kind)}
                      className="mt-5 space-y-3"
                    >
                      <label className="block text-sm font-semibold">
                        {channel
                          ? `Replace ${labels[kind]} destination`
                          : `${labels[kind]} destination`}
                        <input
                          className={`${input} mt-2`}
                          name="destination"
                          type={
                            kind === 'EMAIL'
                              ? 'email'
                              : kind === 'WEBSITE'
                                ? 'url'
                                : 'tel'
                          }
                          autoComplete="off"
                          required
                          maxLength={1000}
                          placeholder={
                            kind === 'WEBSITE'
                              ? 'https://example.com'
                              : kind === 'EMAIL'
                                ? 'contact@example.com'
                                : '+911234567890'
                          }
                        />
                      </label>
                      <button
                        className={`${button} disabled:opacity-60`}
                        disabled={busy}
                      >
                        {busy
                          ? 'Saving…'
                          : channel
                            ? 'Replace privately'
                            : 'Save privately'}
                      </button>
                    </form>
                  )}
                </section>
              );
            })}
          </div>
          {draft.status === 'APPROVED' &&
            channels.some((channel) => channel.pendingStatus === 'DRAFT') && (
              <Link
                href={`/studio/${id}/evidence`}
                className={`mt-6 inline-flex min-h-11 items-center underline ${focus}`}
              >
                Submit saved replacements for review
              </Link>
            )}
          {!editable && (
            <p className="mt-6 text-sm">
              Only the organization owner can change contact settings in an
              editable publication state.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
