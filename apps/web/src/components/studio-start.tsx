'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import { button, focus, input } from './ui';
type Region = components['schemas']['RegionDto'];
type Draft = components['schemas']['OrganizationDraftDto'];
export function StudioStart({ regions }: { regions: Region[] }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    accountRequest<Draft[]>('/studio/organizations')
      .then((owned) => {
        if (active) {
          setDrafts(owned);
          setReady(true);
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
              : 'Studio is unavailable.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    setAuthRequired(false);
    try {
      const values = Object.fromEntries(new FormData(form));
      const draft = await accountRequest<Draft>(
        '/studio/organizations',
        'POST',
        { ...values, countryCode: 'IN' },
      );
      setDrafts((items) => [draft, ...items]);
      form.reset();
    } catch (reason) {
      setAuthRequired(reason instanceof AccountError && reason.status === 401);
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'Could not save the draft.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-10 grid gap-10 border-t border-forest/25 pt-8 lg:grid-cols-2 lg:gap-20">
      <div>
        <h2 className="font-display text-2xl">Your businesses</h2>
        {!ready && (
          <p className="mt-4 text-sm" role="status">
            Checking account access…
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 border-l-4 border-clay bg-sage p-4 text-sm"
          >
            {error}{' '}
            {authRequired && (
              <Link className={`underline ${focus}`} href="/login">
                Sign in
              </Link>
            )}
          </p>
        )}
        {ready && drafts.length === 0 && (
          <p className="mt-4">
            No business drafts yet. Your first draft stays private until you
            submit it for review.
          </p>
        )}
        {ready && regions.length === 0 && (
          <p role="status" className="mt-4 text-sm">
            Region choices are temporarily unavailable. Draft creation will be
            ready when the marketplace API responds.
          </p>
        )}
        {drafts.map((draft) => (
          <article
            key={draft.id}
            className="mt-5 border-t border-forest/20 py-4"
          >
            <h3 className="font-display text-xl">
              <Link
                className={`underline-offset-4 hover:underline ${focus}`}
                href={`/studio/${draft.id}`}
              >
                {draft.publicName}
              </Link>
            </h3>
            <p className="text-sm">
              {draft.city} · {draft.status} · {draft.role}
            </p>
          </article>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-5">
        <h2 className="font-display text-2xl">Start a company draft</h2>
        <p className="text-sm">
          Ownership comes from your verified account and this explicit creation
          step.
        </p>
        <label className="block text-sm font-semibold" htmlFor="publicName">
          Public business name
          <input
            className={`${input} mt-2`}
            id="publicName"
            name="publicName"
            required
            minLength={2}
            maxLength={180}
          />
        </label>
        <label className="block text-sm font-semibold" htmlFor="legalName">
          Registered legal name
          <input
            className={`${input} mt-2`}
            id="legalName"
            name="legalName"
            required
            minLength={2}
            maxLength={220}
          />
        </label>
        <label className="block text-sm font-semibold" htmlFor="city">
          City
          <input
            className={`${input} mt-2`}
            id="city"
            name="city"
            required
            minLength={2}
            maxLength={120}
          />
        </label>
        <label className="block text-sm font-semibold" htmlFor="regionId">
          Region
          <select
            className={`${input} mt-2`}
            id="regionId"
            name="regionId"
            required
            defaultValue=""
          >
            <option value="" disabled>
              Choose a region
            </option>
            {regions.map((region) => (
              <option key={region.id} value={region.id}>
                {region.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className={`${button} w-full disabled:opacity-60`}
          disabled={!ready || busy || regions.length === 0}
        >
          {busy ? 'Saving…' : 'Create private draft'}
        </button>
      </form>
    </div>
  );
}
