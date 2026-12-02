'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import { ArrowRight, Plus } from '@phosphor-icons/react/ssr';
import { Alert } from './ds/form';
import { StatusBadge } from './ds/status';
import ds from './ds/ds.module.css';
import { OnboardingArt } from './studio/illustrations';
import styles from './studio/start.module.css';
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
  const roles = { OWNER: 'Owner', EDITOR: 'Editor' } as const;
  return (
    <div className={styles.layout}>
      <section className={styles.list} aria-labelledby="businesses-title">
        <h2 id="businesses-title" className={styles.sectionTitle}>
          Your businesses
        </h2>
        {!ready && !error && (
          <p className={styles.note} role="status">
            Checking account access…
          </p>
        )}
        {error && (
          <Alert
            tone="error"
            title={
              authRequired
                ? 'Sign in to use Manufacturer Studio'
                : 'Studio is unavailable'
            }
            actions={
              authRequired ? <Link href="/login">Sign in</Link> : undefined
            }
          >
            {error}
          </Alert>
        )}
        {ready && drafts.length === 0 && (
          <div className={styles.empty}>
            <OnboardingArt className={styles.art} />
            <p>
              No business drafts yet. Your first draft stays private until you
              submit it for review.
            </p>
          </div>
        )}
        {ready && regions.length === 0 && (
          <p role="status" className={styles.note}>
            Region choices are temporarily unavailable. Draft creation will be
            ready when the marketplace API responds.
          </p>
        )}
        <ul className={styles.cards}>
          {drafts.map((draft) => (
            <li key={draft.id}>
              <article className={styles.card}>
                <span className={styles.mark} aria-hidden="true">
                  {draft.publicName
                    .split(/\s+/)
                    .filter((word) => /^[A-Za-z]/.test(word))
                    .slice(0, 2)
                    .map((word) => word[0]!.toUpperCase())
                    .join('')}
                </span>
                <div className={styles.cardText}>
                  <h3>
                    <Link
                      href={`/studio/${draft.id}/overview`}
                      className={styles.stretch}
                    >
                      {draft.publicName}
                    </Link>
                  </h3>
                  <p>
                    {draft.city} · {roles[draft.role]}
                  </p>
                </div>
                <StatusBadge status={draft.status} prefix="Publication:" />
                <ArrowRight
                  size={18}
                  aria-hidden="true"
                  className={styles.arrow}
                />
              </article>
            </li>
          ))}
        </ul>
      </section>
      <form onSubmit={submit} className={styles.form}>
        <div className={styles.formHead}>
          <span className={styles.formIcon} aria-hidden="true">
            <Plus size={18} />
          </span>
          <div>
            <h2 className={styles.sectionTitle}>Start a company draft</h2>
            <p className={styles.note}>
              Ownership comes from your verified account and this explicit
              creation step.
            </p>
          </div>
        </div>
        <label className={styles.field} htmlFor="publicName">
          Public business name
          <input
            className={ds.input}
            id="publicName"
            name="publicName"
            required
            minLength={2}
            maxLength={180}
          />
        </label>
        <label className={styles.field} htmlFor="legalName">
          Registered legal name
          <input
            className={ds.input}
            id="legalName"
            name="legalName"
            required
            minLength={2}
            maxLength={220}
          />
        </label>
        <label className={styles.field} htmlFor="city">
          City
          <input
            className={ds.input}
            id="city"
            name="city"
            required
            minLength={2}
            maxLength={120}
          />
        </label>
        <label className={styles.field} htmlFor="regionId">
          Region
          <select
            className={ds.input}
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
          className={`${ds.btn} ${ds.primary} ${styles.submit}`}
          disabled={!ready || busy || regions.length === 0}
        >
          {busy ? 'Saving…' : 'Create private draft'}
        </button>
      </form>
    </div>
  );
}
