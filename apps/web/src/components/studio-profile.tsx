'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import { button, focus, input } from './ui';
import { StudioReviewStatus } from './studio-review-status';

type Draft = components['schemas']['OrganizationDraftDto'];
export function StudioProfile({ id }: { id: string }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    accountRequest<Draft>(`/studio/organizations/${id}`)
      .then((value) => {
        if (active) setDraft(value);
      })
      .catch((reason) => {
        if (active) {
          setAuthRequired(
            reason instanceof AccountError && reason.status === 401,
          );
          setError(
            reason instanceof AccountError
              ? reason.message
              : 'The profile could not be loaded.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [id]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    setError('');
    setAuthRequired(false);
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget));
      const next = await accountRequest<Draft>(
        `/studio/organizations/${id}`,
        'PATCH',
        {
          publicName: values.publicName,
          legalName: values.legalName,
          city: values.city,
          description: values.description,
          capabilities: String(values.capabilities ?? '')
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
        },
      );
      setDraft(next);
      setSaved(true);
    } catch (reason) {
      setAuthRequired(reason instanceof AccountError && reason.status === 401);
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'The draft could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-8 max-w-3xl border-t border-forest/25 pt-7">
      <Link
        href="/studio"
        className={`text-sm underline underline-offset-4 ${focus}`}
      >
        Back to your businesses
      </Link>
      {!draft && !error && (
        <p role="status" className="mt-6">
          Loading private draft…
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
      {draft && (
        <>
          {draft.status === 'SUSPENDED' && (
            <p
              role="status"
              className="mt-5 border-l-4 border-clay bg-sage p-4 text-sm"
            >
              <strong>Company suspended.</strong> Your company is currently
              hidden from the marketplace and supplier enquiries are
              unavailable.
            </p>
          )}
          {draft.initialReview && draft.status !== 'SUSPENDED' && (
            <StudioReviewStatus review={draft.initialReview} />
          )}
          <Link
            href={`/studio/${id}/teas`}
            className={`mt-6 inline-block text-sm font-semibold underline underline-offset-4 ${focus}`}
          >
            Manage tea catalog
          </Link>
          {draft.role === 'OWNER' && (
            <Link
              href={`/studio/${id}/rates`}
              className={`ml-6 mt-6 inline-block text-sm font-semibold underline underline-offset-4 ${focus}`}
            >
              Manage wholesale rates
            </Link>
          )}
          <Link
            href={`/studio/${id}/contacts`}
            className={`ml-6 mt-6 inline-block text-sm font-semibold underline underline-offset-4 ${focus}`}
          >
            Contact settings
          </Link>
          <Link
            href={`/studio/${id}/specializations`}
            className={`ml-6 mt-6 inline-block text-sm font-semibold underline underline-offset-4 ${focus}`}
          >
            Business and tea specializations
          </Link>
          <Link
            href={`/studio/${id}/evidence`}
            className={`ml-6 mt-6 inline-block text-sm font-semibold underline underline-offset-4 ${focus}`}
          >
            Evidence and publication
          </Link>
          <Link
            href={`/studio/${id}/media`}
            className={`ml-6 mt-6 inline-block text-sm font-semibold underline underline-offset-4 ${focus}`}
          >
            Media and brochures
          </Link>
          {draft.status === 'APPROVED' && (
            <Link
              href={`/studio/${id}/revision`}
              className={`ml-6 mt-6 inline-block text-sm font-semibold underline underline-offset-4 ${focus}`}
            >
              Propose profile changes
            </Link>
          )}
          <div className="mt-8 flex flex-wrap items-baseline justify-between gap-3 border-b border-forest/25 pb-4">
            <h2 className="font-display text-2xl">{draft.publicName}</h2>
            <span className="text-sm font-semibold">
              {draft.status} · {draft.role}
            </span>
          </div>
          {['DRAFT', 'REJECTED'].includes(draft.status) ? (
            <form key={draft.id} onSubmit={save} className="mt-6 grid gap-5">
              <label className="text-sm font-semibold">
                Public business name
                <input
                  className={`${input} mt-2`}
                  name="publicName"
                  defaultValue={draft.publicName}
                  required
                  minLength={2}
                  maxLength={180}
                />
              </label>
              <label className="text-sm font-semibold">
                Registered legal name
                <input
                  className={`${input} mt-2`}
                  name="legalName"
                  defaultValue={draft.legalName}
                  required
                  minLength={2}
                  maxLength={220}
                />
              </label>
              <label className="text-sm font-semibold">
                City
                <input
                  className={`${input} mt-2`}
                  name="city"
                  defaultValue={draft.city}
                  required
                  minLength={2}
                  maxLength={120}
                />
              </label>
              <p className="text-sm">
                Country: {draft.countryCode}. Region was selected when this
                draft was created.
              </p>
              <label className="text-sm font-semibold">
                Company description
                <textarea
                  className={`${input} mt-2 min-h-36`}
                  name="description"
                  defaultValue={draft.description}
                  maxLength={6000}
                />
              </label>
              <label className="text-sm font-semibold">
                Capabilities, separated by commas
                <input
                  className={`${input} mt-2`}
                  name="capabilities"
                  defaultValue={draft.capabilities.join(', ')}
                  aria-describedby="capability-help"
                />
              </label>
              <p id="capability-help" className="-mt-3 text-xs">
                List up to 12 specific capabilities, such as orthodox processing
                or bulk packing.
              </p>
              <button
                className={`${button} w-fit disabled:opacity-60`}
                disabled={busy}
              >
                {busy ? 'Saving…' : 'Save private draft'}
              </button>
              {saved && (
                <p role="status" className="text-sm">
                  Draft saved.
                </p>
              )}
            </form>
          ) : (
            <p className="mt-6">
              Editing is unavailable while this profile is in its current
              publication state.
            </p>
          )}
        </>
      )}
    </div>
  );
}
