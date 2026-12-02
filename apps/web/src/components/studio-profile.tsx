'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import {
  AddressBook,
  ArrowRight,
  ImagesSquare,
  Leaf,
  LockSimple,
  PencilSimple,
  Tag,
} from '@phosphor-icons/react/ssr';
import { Alert } from './ds/form';
import { StatusBadge } from './ds/status';
import ds from './ds/ds.module.css';
import styles from './studio/profile.module.css';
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
  const editableProfile = draft && ['DRAFT', 'REJECTED'].includes(draft.status);
  const related = [
    {
      href: `/studio/${id}/specializations`,
      title: 'Specializations',
      note: 'Business types, teas and processing',
      Icon: Tag,
    },
    {
      href: `/studio/${id}/teas`,
      title: 'Tea catalog',
      note: 'Products and their review status',
      Icon: Leaf,
    },
    {
      href: `/studio/${id}/media`,
      title: 'Media and brochures',
      note: 'Logo, cover, gallery and PDFs',
      Icon: ImagesSquare,
    },
    {
      href: `/studio/${id}/contacts`,
      title: 'Contact methods',
      note: 'Private destinations for buyers',
      Icon: AddressBook,
    },
  ];
  return (
    <div className={styles.profile}>
      {!draft && !error && (
        <p role="status" className={styles.note}>
          Loading private draft…
        </p>
      )}
      {error && (
        <Alert
          tone="error"
          title={
            authRequired
              ? 'Sign in to manage this business'
              : 'That did not go through'
          }
          actions={
            authRequired ? <Link href="/login">Sign in</Link> : undefined
          }
        >
          {error}
        </Alert>
      )}
      {draft && (
        <>
          {draft.status === 'SUSPENDED' && (
            <Alert tone="warning" title="Company suspended.">
              Your company is currently hidden from the marketplace and supplier
              enquiries are unavailable.
            </Alert>
          )}
          {draft.initialReview && draft.status !== 'SUSPENDED' && (
            <StudioReviewStatus review={draft.initialReview} />
          )}
          <div className={styles.head}>
            <div>
              <h2 className={styles.name}>{draft.publicName}</h2>
              <p className={styles.legal}>
                {draft.legalName} · {draft.city}, {draft.countryCode}
              </p>
            </div>
            <div className={styles.badges}>
              <StatusBadge status={draft.status} prefix="Publication:" />
              <span className={styles.role}>
                {draft.role === 'OWNER' ? 'Owner' : 'Editor'}
              </span>
            </div>
          </div>

          {editableProfile ? (
            <form key={draft.id} onSubmit={save} className={styles.form}>
              <fieldset className={styles.section}>
                <legend>Identity and location</legend>
                <div className={styles.grid}>
                  <label className={styles.field}>
                    Public business name
                    <input
                      className={ds.input}
                      name="publicName"
                      defaultValue={draft.publicName}
                      required
                      minLength={2}
                      maxLength={180}
                    />
                  </label>
                  <label className={styles.field}>
                    Registered legal name
                    <input
                      className={ds.input}
                      name="legalName"
                      defaultValue={draft.legalName}
                      required
                      minLength={2}
                      maxLength={220}
                    />
                  </label>
                  <label className={styles.field}>
                    City
                    <input
                      className={ds.input}
                      name="city"
                      defaultValue={draft.city}
                      required
                      minLength={2}
                      maxLength={120}
                    />
                  </label>
                  <p className={styles.hint}>
                    Country: {draft.countryCode}. Region was selected when this
                    draft was created.
                  </p>
                </div>
              </fieldset>
              <fieldset className={styles.section}>
                <legend>About the business</legend>
                <label className={styles.field}>
                  Company description
                  <textarea
                    className={`${ds.input} ${styles.textarea}`}
                    name="description"
                    defaultValue={draft.description}
                    maxLength={6000}
                  />
                </label>
                <label className={styles.field}>
                  Capabilities, separated by commas
                  <input
                    className={ds.input}
                    name="capabilities"
                    defaultValue={draft.capabilities.join(', ')}
                    aria-describedby="capability-help"
                  />
                </label>
                <p id="capability-help" className={styles.hint}>
                  List up to 12 specific capabilities, such as orthodox
                  processing or bulk packing.
                </p>
              </fieldset>
              <div className={styles.actions}>
                {saved && (
                  <p role="status" className={styles.saved}>
                    Draft saved.
                  </p>
                )}
                <button className={`${ds.btn} ${ds.primary}`} disabled={busy}>
                  {busy ? 'Saving…' : 'Save private draft'}
                </button>
              </div>
            </form>
          ) : (
            <>
              <dl className={styles.sheet}>
                <div>
                  <dt>Public business name</dt>
                  <dd>{draft.publicName}</dd>
                </div>
                <div>
                  <dt>Registered legal name</dt>
                  <dd>{draft.legalName}</dd>
                </div>
                <div>
                  <dt>Location</dt>
                  <dd>
                    {draft.city}, {draft.countryCode}
                  </dd>
                </div>
                <div>
                  <dt>Public profile address</dt>
                  <dd>/companies/{draft.slug}</dd>
                </div>
                <div className={styles.wide}>
                  <dt>Company description</dt>
                  <dd>{draft.description || 'No description saved yet.'}</dd>
                </div>
                <div className={styles.wide}>
                  <dt>Capabilities</dt>
                  <dd>
                    {draft.capabilities.length ? (
                      <ul className={styles.chips}>
                        {draft.capabilities.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      'None listed'
                    )}
                  </dd>
                </div>
              </dl>
              <div className={styles.next}>
                <LockSimple size={18} aria-hidden="true" />
                <p>
                  {draft.status === 'APPROVED'
                    ? 'Your published profile is read-only here. Changes go through a separate review while the current version stays live.'
                    : draft.status === 'IN_REVIEW'
                      ? 'Editing is paused while an independent reviewer checks your application.'
                      : 'Editing is unavailable while this profile is in its current publication state.'}
                </p>
                {draft.status === 'APPROVED' && (
                  <Link
                    href={`/studio/${id}/revision`}
                    className={`${ds.btn} ${ds.primary}`}
                  >
                    <PencilSimple size={16} aria-hidden="true" /> Propose
                    profile changes
                  </Link>
                )}
              </div>
            </>
          )}
          <nav
            aria-label="Related business settings"
            className={styles.related}
          >
            {related.map(({ href, title, note, Icon }) => (
              <Link key={href} href={href} className={styles.card}>
                <Icon size={20} aria-hidden="true" />
                <span>
                  <strong>{title}</strong>
                  <span>{note}</span>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ))}
          </nav>
        </>
      )}
    </div>
  );
}
