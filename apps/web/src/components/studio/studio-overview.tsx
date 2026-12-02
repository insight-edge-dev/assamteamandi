'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowSquareOut,
  Check,
  CheckCircle,
  PencilSimple,
} from '@phosphor-icons/react/ssr';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../../lib/account-api';
import { Alert } from '../ds/form';
import { Glyph, type GlyphName } from '../ds/icons';
import { StatusBadge } from '../ds/status';
import ds from '../ds/ds.module.css';
import { ChangesArt, PendingReviewArt, SubmittedArt } from './illustrations';
import styles from './overview.module.css';

type S = components['schemas'];
type Draft = S['OrganizationDraftDto'];
type Tea = S['StudioTeaDto'];
type Media = S['StudioMediaDto'];
type Rate = S['StudioRateDto'];
type Verification = S['StudioVerificationDto'];
type Contact = S['StudioContactDto'];
type Classifications = {
  roleIds: string[];
  teaTypeIds: string[];
  processingMethodIds: string[];
};

type Data = {
  draft: Draft;
  teas: Tea[];
  media: Media[];
  rates: Rate[];
  verification: Verification | null;
  contacts: Contact[];
  classes: Classifications | null;
};

type Task = {
  glyph: GlyphName;
  title: string;
  detail: string;
  href?: string;
  tone: 'todo' | 'wait' | 'fix';
};

const count = <T,>(items: T[], test: (item: T) => boolean) =>
  items.filter(test).length;
const today = () => new Date().toISOString().slice(0, 10);

function tasksFor(id: string, data: Data): Task[] {
  const { draft, teas, media, rates, verification, contacts, classes } = data;
  const base = `/studio/${id}`;
  const tasks: Task[] = [];
  const review = draft.initialReview;
  if (review?.status === 'CHANGES_REQUESTED')
    tasks.push({
      glyph: 'feedback',
      title: 'Address the reviewer’s requested changes',
      detail:
        'Update your profile or evidence, then resubmit from Evidence and verification.',
      href: `${base}/evidence`,
      tone: 'fix',
    });
  if (draft.status === 'DRAFT') {
    if (!draft.description.trim())
      tasks.push({
        glyph: 'profile',
        title: 'Write your company description',
        detail: 'Buyers read this first on your public profile.',
        href: base,
        tone: 'todo',
      });
    if (classes && (!classes.roleIds.length || !classes.teaTypeIds.length))
      tasks.push({
        glyph: 'specializations',
        title: 'Choose your business type and teas',
        detail:
          'Reviewers need at least one business type and one tea specialization.',
        href: `${base}/specializations`,
        tone: 'todo',
      });
    if (review?.status !== 'CHANGES_REQUESTED')
      tasks.push({
        glyph: 'evidence',
        title: 'Upload private evidence and submit for review',
        detail:
          'Your profile stays private until an independent reviewer approves it.',
        href: `${base}/evidence`,
        tone: 'todo',
      });
  }
  if (draft.status === 'IN_REVIEW')
    tasks.push({
      glyph: 'applications',
      title: 'Your application is with an independent reviewer',
      detail: 'No action is needed. You will see the decision here.',
      tone: 'wait',
    });
  if (draft.status === 'APPROVED') {
    if (!teas.length)
      tasks.push({
        glyph: 'teas',
        title: 'Add your first tea',
        detail: 'Each tea is reviewed separately before it is published.',
        href: `${base}/teas`,
        tone: 'todo',
      });
    const teaDrafts = count(teas, (tea) => tea.status === 'DRAFT');
    if (teaDrafts)
      tasks.push({
        glyph: 'teas',
        title: `Submit ${teaDrafts} tea ${teaDrafts === 1 ? 'draft' : 'drafts'} for review`,
        detail: 'Drafts stay private until approved.',
        href: `${base}/teas`,
        tone: 'todo',
      });
    if (
      !media.some(
        (item) => item.category === 'LOGO' && item.status === 'APPROVED',
      )
    )
      tasks.push({
        glyph: 'media',
        title: 'Add your company logo',
        detail: 'An approved logo replaces the initials on your profile.',
        href: `${base}/media`,
        tone: 'todo',
      });
    const mediaFixes = count(
      media,
      (item) =>
        item.status === 'CHANGES_REQUESTED' || item.status === 'REJECTED',
    );
    if (mediaFixes)
      tasks.push({
        glyph: 'media',
        title: `Revise ${mediaFixes} media ${mediaFixes === 1 ? 'item' : 'items'}`,
        detail: 'A reviewer left feedback on these files.',
        href: `${base}/media`,
        tone: 'fix',
      });
    if (!contacts.some((item) => item.status === 'APPROVED' && item.isActive))
      tasks.push({
        glyph: 'contacts',
        title: 'Add a contact method',
        detail: 'Verified buyers can only reach you through approved methods.',
        href: `${base}/contacts`,
        tone: 'todo',
      });
    const latest = verification?.latest?.status;
    if (
      verification?.eligible &&
      (!latest ||
        ['UNVERIFIED', 'EXPIRED', 'REVOKED', 'REJECTED'].includes(latest))
    )
      tasks.push({
        glyph: 'verification',
        title: 'Request business verification',
        detail: 'Optional and separate from publication approval.',
        href: `${base}/evidence`,
        tone: 'todo',
      });
    if (latest === 'CHANGES_REQUESTED')
      tasks.push({
        glyph: 'verification',
        title: 'Update your verification evidence',
        detail: 'The verification reviewer asked for changes.',
        href: `${base}/evidence`,
        tone: 'fix',
      });
    const rateDrafts = count(rates, (rate) => rate.status === 'DRAFT');
    if (rateDrafts)
      tasks.push({
        glyph: 'rates',
        title: `Submit ${rateDrafts} rate ${rateDrafts === 1 ? 'draft' : 'drafts'}`,
        detail: 'Rates are informational and reviewed before they appear.',
        href: `${base}/rates`,
        tone: 'todo',
      });
  }
  return tasks;
}

function feedbackFor(data: Data) {
  const items: { source: string; status: string; text: string }[] = [];
  const review = data.draft.initialReview;
  if (review?.reason && review.status !== 'IN_REVIEW')
    items.push({
      source: 'Publication review',
      status: review.status,
      text: review.reason,
    });
  const latest = data.verification?.latest;
  if (latest?.reason)
    items.push({
      source: 'Business verification',
      status: latest.status,
      text: latest.reason,
    });
  for (const item of data.media)
    if (
      item.reviewReason &&
      (item.status === 'CHANGES_REQUESTED' || item.status === 'REJECTED')
    )
      items.push({
        source: `Media · ${item.originalFileName}`,
        status: item.status,
        text: item.reviewReason,
      });
  for (const tea of data.teas)
    if (
      tea.reviewReason &&
      (tea.reviewStatus === 'CHANGES_REQUESTED' ||
        tea.reviewStatus === 'REJECTED')
    )
      items.push({
        source: `Tea · ${tea.title}`,
        status: tea.reviewStatus,
        text: tea.reviewReason,
      });
  for (const rate of data.rates)
    if (
      rate.reviewerReason &&
      (rate.status === 'CHANGES_REQUESTED' || rate.status === 'REJECTED')
    )
      items.push({
        source: 'Wholesale rate',
        status: rate.status,
        text: rate.reviewerReason,
      });
  return items;
}

function Journey({ draft }: { draft: Draft }) {
  const reviewed =
    ['APPROVED', 'REJECTED'].includes(draft.status) ||
    draft.initialReview?.status === 'CHANGES_REQUESTED';
  const steps = [
    { label: 'Profile drafted', done: true },
    {
      label: 'Submitted for review',
      done: draft.status !== 'DRAFT' || Boolean(draft.initialReview),
    },
    { label: 'Independent review', done: reviewed },
    { label: 'Published', done: draft.status === 'APPROVED' },
  ];
  const current = steps.findIndex((step) => !step.done);
  return (
    <ol className={styles.journey} aria-label="Publication progress">
      {steps.map((step, index) => (
        <li
          key={step.label}
          data-state={
            step.done ? 'done' : index === current ? 'current' : 'todo'
          }
        >
          <span aria-hidden="true">
            {step.done ? <Check size={12} weight="bold" /> : index + 1}
          </span>
          {step.label}
          <span className="sr-only">
            {step.done ? ' (complete)' : index === current ? ' (current)' : ''}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Tile({
  glyph,
  label,
  value,
  note,
  href,
}: {
  glyph: GlyphName;
  label: string;
  value: number;
  note: string;
  href: string;
}) {
  return (
    <Link href={href} className={styles.tile}>
      <span className={styles.tileIcon}>
        <Glyph name={glyph} />
      </span>
      <span className={styles.tileLabel}>{label}</span>
      <strong className={styles.tileValue}>{value}</strong>
      <span className={styles.tileNote}>{note}</span>
      <ArrowRight size={16} aria-hidden="true" className={styles.tileArrow} />
    </Link>
  );
}

export function StudioOverview({ id }: { id: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [problem, setProblem] = useState<{
    title: string;
    body: string;
    signIn: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const base = `/studio/organizations/${id}`;
    const optional = <T,>(promise: Promise<T>, fallback: T) =>
      promise.catch(() => fallback);
    accountRequest<Draft>(base)
      .then(async (draft) => {
        const [teas, media, rates, verification, contacts, classes] =
          await Promise.all([
            optional(accountRequest<Tea[]>(`${base}/products`), []),
            optional(accountRequest<Media[]>(`${base}/media`), []),
            optional(accountRequest<Rate[]>(`${base}/rates`), []),
            optional(
              accountRequest<Verification | null>(`${base}/verification`),
              null,
            ),
            optional(accountRequest<Contact[]>(`${base}/contacts`), []),
            optional(
              accountRequest<Classifications | null>(`${base}/classifications`),
              null,
            ),
          ]);
        if (active)
          setData({
            draft,
            teas,
            media,
            rates,
            verification,
            contacts,
            classes,
          });
      })
      .catch((reason) => {
        if (!active) return;
        const signIn = reason instanceof AccountError && reason.status === 401;
        setProblem({
          signIn,
          title: signIn
            ? 'Sign in to open Studio'
            : 'This business is unavailable',
          body:
            reason instanceof AccountError
              ? reason.message
              : 'The business could not be loaded. Please try again shortly.',
        });
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (problem)
    return (
      <Alert
        tone="error"
        title={problem.title}
        actions={
          problem.signIn ? (
            <Link href="/login">Sign in</Link>
          ) : (
            <Link href="/studio">Your businesses</Link>
          )
        }
      >
        {problem.body}
      </Alert>
    );

  if (!data)
    return (
      <div role="status" aria-busy="true" className={styles.skeletonWrap}>
        <span className="sr-only">Loading your business overview…</span>
        <i
          className={ds.skeleton}
          style={{ height: '9rem', borderRadius: '1.25rem' }}
        />
        <div className={styles.tiles} aria-hidden="true">
          {[0, 1, 2, 3].map((n) => (
            <i
              key={n}
              className={ds.skeleton}
              style={{ height: '7.5rem', borderRadius: '1rem' }}
            />
          ))}
        </div>
      </div>
    );

  const { draft, teas, media, rates, verification, contacts } = data;
  const base = `/studio/${id}`;
  const tasks = tasksFor(id, data);
  const feedback = feedbackFor(data);
  const latest = verification?.latest?.status ?? 'UNVERIFIED';
  const published = count(teas, (tea) => tea.status === 'APPROVED');
  const teaPending = count(teas, (tea) => tea.status === 'IN_REVIEW');
  const mediaLive = count(media, (item) => item.status === 'APPROVED');
  const mediaPending = count(media, (item) => item.status === 'IN_REVIEW');
  const current = count(
    rates,
    (rate) => rate.status === 'APPROVED' && rate.validUntil >= today(),
  );
  const ratePending = count(rates, (rate) => rate.status === 'IN_REVIEW');
  const liveContacts = count(
    contacts,
    (item) => item.status === 'APPROVED' && item.isActive,
  );
  const initials = draft.publicName
    .split(/\s+/)
    .filter((word) => /^[A-Za-z]/.test(word))
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('');

  return (
    <div className={`${styles.overview} ds-rise`}>
      <section className={styles.hero} aria-labelledby="business-name">
        <div className={styles.identity}>
          <span className={styles.mark} aria-hidden="true">
            {initials || 'TM'}
          </span>
          <div className={styles.identityText}>
            <h2 id="business-name">{draft.publicName}</h2>
            <p>
              {draft.legalName} · {draft.city}
            </p>
            <div className={styles.badges}>
              <StatusBadge
                status={draft.status}
                prefix="Publication:"
                label={
                  draft.status === 'APPROVED'
                    ? 'Publication approved'
                    : draft.status === 'IN_REVIEW'
                      ? 'Publication in review'
                      : draft.status === 'DRAFT'
                        ? 'Private draft'
                        : undefined
                }
              />
              <StatusBadge
                status={latest}
                prefix="Business verification:"
                label={
                  latest === 'IN_REVIEW'
                    ? 'Verification in review'
                    : latest === 'CHANGES_REQUESTED'
                      ? 'Verification changes requested'
                      : undefined
                }
              />
            </div>
          </div>
        </div>
        <div className={styles.heroActions}>
          {draft.status === 'APPROVED' && (
            <a
              href={`/companies/${draft.slug}`}
              className={`${ds.btn} ${ds.secondary}`}
            >
              <ArrowSquareOut size={16} aria-hidden="true" /> Public profile
            </a>
          )}
          <Link href={base} className={`${ds.btn} ${ds.primary}`}>
            <PencilSimple size={16} aria-hidden="true" /> Edit profile
          </Link>
        </div>
        <Journey draft={draft} />
      </section>

      <div className={styles.tiles}>
        <Tile
          glyph="teas"
          label="Teas"
          value={teas.length}
          note={`${published} published · ${teaPending} in review`}
          href={`${base}/teas`}
        />
        <Tile
          glyph="media"
          label="Media"
          value={media.length}
          note={`${mediaLive} approved · ${mediaPending} in review`}
          href={`${base}/media`}
        />
        <Tile
          glyph="rates"
          label="Wholesale rates"
          value={rates.length}
          note={`${current} current · ${ratePending} in review`}
          href={`${base}/rates`}
        />
        <Tile
          glyph="contacts"
          label="Contact methods"
          value={liveContacts}
          note={liveContacts === 1 ? 'approved method' : 'approved methods'}
          href={`${base}/contacts`}
        />
      </div>

      <div className={styles.columns}>
        <section className={styles.panel} aria-labelledby="tasks-title">
          <h2 id="tasks-title" className={styles.panelTitle}>
            Next steps
          </h2>
          {tasks.length ? (
            <ul className={styles.tasks}>
              {tasks.map((task) => {
                const body = (
                  <>
                    <span className={styles.taskIcon} data-tone={task.tone}>
                      <Glyph name={task.glyph} size="sm" />
                    </span>
                    <span className={styles.taskText}>
                      <strong>{task.title}</strong>
                      <span>{task.detail}</span>
                    </span>
                    {task.href && (
                      <ArrowRight
                        size={16}
                        aria-hidden="true"
                        className={styles.taskArrow}
                      />
                    )}
                  </>
                );
                return (
                  <li key={task.title}>
                    {task.href ? (
                      <Link href={task.href} className={styles.task}>
                        {body}
                      </Link>
                    ) : (
                      <div className={styles.task}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className={styles.empty}>
              <SubmittedArt className={styles.art} />
              <p>
                <CheckCircle size={16} weight="fill" aria-hidden="true" />{' '}
                Everything is up to date.
              </p>
            </div>
          )}
        </section>

        <section className={styles.panel} aria-labelledby="feedback-title">
          <h2 id="feedback-title" className={styles.panelTitle}>
            Review feedback
          </h2>
          {feedback.length ? (
            <ul className={styles.feedback}>
              {feedback.map((item, index) => (
                <li key={`${item.source}-${index}`}>
                  <div className={styles.feedbackHead}>
                    <span>{item.source}</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p>{item.text}</p>
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.empty}>
              {draft.status === 'IN_REVIEW' ? (
                <PendingReviewArt className={styles.art} />
              ) : (
                <ChangesArt className={styles.art} />
              )}
              <p>
                No reviewer feedback right now. Notes from reviewers appear
                here.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
