'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import {
  EnvelopeSimple,
  Globe,
  LockSimple,
  PaperPlaneTilt,
  PencilSimple,
  Phone,
  Plus,
  WhatsappLogo,
} from '@phosphor-icons/react/ssr';
import { Alert } from './ds/form';
import ds from './ds/ds.module.css';
import styles from './studio/contacts.module.css';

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
const icons = {
  WHATSAPP: WhatsappLogo,
  PHONE: Phone,
  EMAIL: EnvelopeSimple,
  WEBSITE: Globe,
};
const descriptions: Record<Kind, string> = {
  WHATSAPP: 'Verified buyers open a chat with a prefilled sourcing message.',
  PHONE: 'A direct line for verified buyers to call your sales desk.',
  EMAIL: 'Enquiries arrive in your own inbox; no message passes through us.',
  WEBSITE: 'Send buyers to your own catalog or company site.',
};
const hints: Record<Kind, string> = {
  WHATSAPP:
    'International format with country code, for example +91 followed by the number.',
  PHONE: 'International format with country code.',
  EMAIL: 'A business address your team monitors.',
  WEBSITE: 'A full https:// address.',
};

export function StudioContacts({ id }: { id: string }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Kind | null>(null);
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
      setOpen(null);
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
  /**
   * Owner switch for one approved channel (S82). Off hides it from buyers at
   * once without review; on restores the approved destination. Clicks
   * already recorded are kept.
   */
  async function setAvailability(kind: Kind, enabled: boolean) {
    setBusy(true);
    setError('');
    setAuthRequired(false);
    setNotice('');
    try {
      const channel = await accountRequest<Channel>(
        `/studio/organizations/${id}/contacts/${kind}/availability`,
        'PUT',
        { enabled },
      );
      setChannels((items) => [
        ...items.filter((item) => item.kind !== kind),
        channel,
      ]);
      setNotice(
        enabled
          ? `${labels[kind]} is available to buyers again.`
          : `${labels[kind]} is switched off. Buyers no longer see it; earlier contact clicks are kept.`,
      );
    } catch (reason) {
      setAuthRequired(reason instanceof AccountError && reason.status === 401);
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'The contact setting could not be changed.',
      );
    } finally {
      setBusy(false);
    }
  }
  const owner = draft?.role === 'OWNER';
  const editable =
    draft?.role === 'OWNER' &&
    ['DRAFT', 'REJECTED', 'APPROVED'].includes(draft.status);
  return (
    <div className={styles.contacts}>
      {!draft && !error && (
        <p role="status" className={styles.muted}>
          Loading private contact settings…
        </p>
      )}
      {error && (
        <Alert
          tone="error"
          title={
            authRequired
              ? 'Sign in to manage contact methods'
              : 'That did not go through'
          }
          actions={
            authRequired ? <Link href="/login">Sign in</Link> : undefined
          }
        >
          {error}
        </Alert>
      )}
      {notice && <Alert tone="success" title={notice} />}
      {draft && (
        <>
          <div className={styles.intro}>
            <LockSimple size={18} aria-hidden="true" />
            <p>
              <strong>{draft.publicName} channels.</strong> Saved destinations
              are never displayed here. Buyers reach you only through approved
              channels, after their own verification.
              {draft.status === 'APPROVED' &&
                ' For your published company, the current destination stays live while a replacement awaits review.'}
            </p>
          </div>
          <ul className={styles.grid}>
            {kinds.map((kind) => {
              const channel = channels.find((item) => item.kind === kind);
              const Icon = icons[kind];
              const live = Boolean(
                channel?.isActive && channel.status === 'APPROVED',
              );
              const locked = channel?.pendingStatus === 'IN_REVIEW';
              const isOpen = open === kind;
              return (
                <li
                  key={kind}
                  className={styles.card}
                  data-open={isOpen ? '' : undefined}
                >
                  <div className={styles.cardHead}>
                    <span
                      className={styles.icon}
                      data-live={live ? '' : undefined}
                      aria-hidden="true"
                    >
                      <Icon size={20} />
                    </span>
                    <div className={styles.cardText}>
                      <h3>{labels[kind]}</h3>
                      <p>{descriptions[kind]}</p>
                    </div>
                  </div>
                  <div className={styles.states}>
                    <span
                      className={styles.state}
                      data-tone={live ? 'live' : channel ? 'private' : 'none'}
                    >
                      {channel
                        ? live
                          ? 'Available to buyers'
                          : channel.status === 'APPROVED'
                            ? 'Switched off · hidden from buyers'
                            : `${channel.status} · private`
                        : 'Not set'}
                    </span>
                    {channel?.pendingStatus &&
                      channel.pendingStatus !== 'CHANGES_REQUESTED' && (
                        <span className={styles.state} data-tone="pending">
                          Replacement{' '}
                          {channel.pendingStatus
                            .toLowerCase()
                            .replaceAll('_', ' ')}
                        </span>
                      )}
                  </div>
                  {channel?.reviewStatus && (
                    <div
                      className={styles.review}
                      data-tone={channel.reviewStatus}
                    >
                      <p className={styles.reviewTitle}>
                        {channel.reviewStatus === 'APPROVED'
                          ? 'Replacement approved'
                          : channel.reviewStatus === 'REJECTED'
                            ? 'Replacement rejected'
                            : 'Changes requested'}
                      </p>
                      {channel.reviewReason && <p>{channel.reviewReason}</p>}
                    </div>
                  )}
                  {editable && !locked && !isOpen && (
                    <button
                      type="button"
                      className={styles.toggle}
                      aria-expanded={false}
                      onClick={() => setOpen(kind)}
                    >
                      {channel ? (
                        <PencilSimple size={16} aria-hidden="true" />
                      ) : (
                        <Plus size={16} aria-hidden="true" />
                      )}
                      {channel
                        ? `Update ${labels[kind]}`
                        : `Add ${labels[kind]}`}
                    </button>
                  )}
                  {owner && channel?.status === 'APPROVED' && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={live}
                      disabled={busy}
                      className={styles.toggle}
                      onClick={() => void setAvailability(kind, !live)}
                    >
                      {live
                        ? `Switch off ${labels[kind]} for buyers`
                        : `Switch ${labels[kind]} back on`}
                    </button>
                  )}
                  {locked && (
                    <p className={styles.muted}>
                      Locked while the replacement is in review.
                    </p>
                  )}
                  {editable && !locked && isOpen && (
                    <form
                      onSubmit={(event) => void save(event, kind)}
                      className={styles.form}
                    >
                      <label className={styles.field}>
                        {channel
                          ? `Replace ${labels[kind]} destination`
                          : `${labels[kind]} destination`}
                        <input
                          className={ds.input}
                          name="destination"
                          type={
                            kind === 'EMAIL'
                              ? 'email'
                              : kind === 'WEBSITE'
                                ? 'url'
                                : 'tel'
                          }
                          inputMode={
                            kind === 'EMAIL'
                              ? 'email'
                              : kind === 'WEBSITE'
                                ? 'url'
                                : 'tel'
                          }
                          autoComplete="off"
                          required
                          maxLength={1000}
                          autoFocus
                          placeholder={
                            kind === 'WEBSITE'
                              ? 'https://example.com'
                              : kind === 'EMAIL'
                                ? 'contact@example.com'
                                : '+911234567890'
                          }
                          aria-describedby={`${kind}-hint`}
                        />
                      </label>
                      <p id={`${kind}-hint`} className={styles.hint}>
                        {hints[kind]} Saved privately; never shown back here.
                      </p>
                      <div className={styles.formActions}>
                        <button
                          type="button"
                          className={`${ds.btn} ${ds.ghost}`}
                          onClick={() => setOpen(null)}
                        >
                          Cancel
                        </button>
                        <button
                          className={`${ds.btn} ${ds.primary}`}
                          disabled={busy}
                        >
                          {busy
                            ? 'Saving…'
                            : channel
                              ? 'Replace privately'
                              : 'Save privately'}
                        </button>
                      </div>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
          {draft.status === 'APPROVED' &&
            channels.some((channel) => channel.pendingStatus === 'DRAFT') && (
              <Link
                href={`/studio/${id}/evidence`}
                className={`${ds.btn} ${ds.secondary} ${styles.submitLink}`}
              >
                <PaperPlaneTilt size={16} aria-hidden="true" />
                Submit saved replacements for review
              </Link>
            )}
          {!editable && (
            <Alert tone="info" title="Contact settings are read-only">
              Only the organization owner can change contact settings in an
              editable publication state.
            </Alert>
          )}
        </>
      )}
    </div>
  );
}
