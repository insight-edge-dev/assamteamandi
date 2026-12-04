'use client';

import '@fontsource-variable/fraunces/opsz.css';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowSquareOut,
  Check,
  CheckCircle,
  PencilSimple,
  Plus,
} from '@phosphor-icons/react/ssr';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../../lib/account-api';
import { Alert } from '../ds/form';
import { Glyph, type GlyphName } from '../ds/icons';
import { StatusBadge } from '../ds/status';
import ds from '../ds/ds.module.css';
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

const MEDIA_SLOTS: {
  category: Media['category'];
  label: string;
  hint: string;
}[] = [
  {
    category: 'LOGO',
    label: 'Logo',
    hint: 'Replaces initials on your profile',
  },
  { category: 'COVER', label: 'Cover', hint: 'Header image on your profile' },
  { category: 'GALLERY', label: 'Gallery', hint: 'Garden, factory and leaf' },
  { category: 'BROCHURE', label: 'Brochures', hint: 'PDF catalogs for buyers' },
];

/** The single most relevant status for a media slot, from real records. */
function slotState(items: Media[]) {
  const active = items.filter((item) => item.status !== 'RETIRED');
  if (!active.length) return null;
  for (const status of [
    'CHANGES_REQUESTED',
    'REJECTED',
    'IN_REVIEW',
    'APPROVED',
  ] as const)
    if (active.some((item) => item.status === status)) return status;
  return active[0]!.status;
}

const TEA_ORDER: Record<string, number> = {
  DRAFT: 1,
  IN_REVIEW: 2,
  APPROVED: 3,
  REJECTED: 4,
  SUSPENDED: 5,
  ARCHIVED: 6,
};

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
      <>
        <h1 className="sr-only">Overview</h1>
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
      </>
    );

  if (!data)
    return (
      <div role="status" aria-busy="true" className={styles.skeletonWrap}>
        <h1 className="sr-only">Overview</h1>
        <span className="sr-only">Loading your business overview…</span>
        <div className={styles.skeletonHead}>
          <i className={ds.skeleton} />
          <span>
            <i className={ds.skeleton} />
            <i className={ds.skeleton} />
          </span>
        </div>
        <div className={styles.skeletonBody}>
          <span>
            <i className={ds.skeleton} />
            <i className={ds.skeleton} />
            <i className={ds.skeleton} />
          </span>
          <i className={ds.skeleton} />
        </div>
      </div>
    );

  const { draft, teas, media, rates, verification, contacts } = data;
  const base = `/studio/${id}`;
  const approved = draft.status === 'APPROVED';
  const tasks = tasksFor(id, data);
  const feedback = feedbackFor(data);
  const latest = verification?.latest?.status ?? 'UNVERIFIED';
  const isFix = (status: string) =>
    status === 'CHANGES_REQUESTED' || status === 'REJECTED';
  const teaNeedsYou = (tea: Tea) =>
    tea.status === 'DRAFT' ||
    (tea.reviewStatus ? isFix(tea.reviewStatus) : false);
  const workspace = [
    {
      glyph: 'teas' as GlyphName,
      label: 'Tea catalog',
      href: `${base}/teas`,
      total: teas.length,
      live: count(teas, (tea) => tea.status === 'APPROVED'),
      review: count(teas, (tea) => tea.status === 'IN_REVIEW'),
      action: count(teas, teaNeedsYou),
    },
    {
      glyph: 'media' as GlyphName,
      label: 'Media and brochures',
      href: `${base}/media`,
      total: media.length,
      live: count(media, (item) => item.status === 'APPROVED'),
      review: count(media, (item) => item.status === 'IN_REVIEW'),
      action: count(media, (item) => isFix(item.status)),
    },
    {
      glyph: 'rates' as GlyphName,
      label: 'Wholesale rates',
      href: `${base}/rates`,
      total: rates.length,
      live: count(
        rates,
        (rate) => rate.status === 'APPROVED' && rate.validUntil >= today(),
      ),
      review: count(rates, (rate) => rate.status === 'IN_REVIEW'),
      action: count(
        rates,
        (rate) => rate.status === 'DRAFT' || isFix(rate.status),
      ),
    },
    {
      glyph: 'contacts' as GlyphName,
      label: 'Contact methods',
      href: `${base}/contacts`,
      total: contacts.length,
      live: count(
        contacts,
        (item) => item.status === 'APPROVED' && item.isActive,
      ),
      review: count(contacts, (item) => item.pendingStatus === 'IN_REVIEW'),
      action: count(
        contacts,
        (item) =>
          item.pendingStatus === 'DRAFT' ||
          item.pendingStatus === 'CHANGES_REQUESTED',
      ),
    },
  ];
  const catalog = workspace[0]!;
  const liveContacts = workspace[3]!.live;
  const logo = media.find(
    (item) =>
      item.category === 'LOGO' &&
      item.status === 'APPROVED' &&
      item.mimeType.startsWith('image/'),
  );
  const initials = draft.publicName
    .split(/\s+/)
    .filter((word) => /^[A-Za-z]/.test(word))
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('');
  const attention = tasks.filter((task) => task.tone !== 'wait').length;
  // Teas needing the owner first, then drafts, review, live.
  const teaRows = [...teas]
    .sort(
      (a, b) =>
        Number(teaNeedsYou(b) && b.status !== 'DRAFT') -
          Number(teaNeedsYou(a) && a.status !== 'DRAFT') ||
        (TEA_ORDER[a.status] ?? 9) - (TEA_ORDER[b.status] ?? 9),
    )
    .slice(0, 6);
  const draftTeas = count(teas, (tea) => tea.status === 'DRAFT');
  const segments = [
    { key: 'live', label: 'Live', n: catalog.live },
    { key: 'review', label: 'In review', n: catalog.review },
    { key: 'draft', label: 'Draft', n: draftTeas },
    {
      key: 'other',
      label: 'Other',
      n: teas.length - catalog.live - catalog.review - draftTeas,
    },
  ].filter((segment) => segment.n > 0);
  const quick = [
    {
      glyph: 'teas' as GlyphName,
      label: approved ? 'Add a tea' : 'Tea catalog',
      href: `${base}/teas`,
    },
    {
      glyph: 'media' as GlyphName,
      label: 'Upload media',
      href: `${base}/media`,
    },
    {
      glyph: 'rates' as GlyphName,
      label: 'Wholesale rates',
      href: `${base}/rates`,
    },
    {
      glyph: 'contacts' as GlyphName,
      label: 'Contact methods',
      href: `${base}/contacts`,
    },
    {
      glyph: 'evidence' as GlyphName,
      label: 'Evidence and verification',
      href: `${base}/evidence`,
    },
  ];

  return (
    <div className={styles.page}>
      <header className={styles.identity}>
        <div className={styles.identityMain}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- owner-only private media route
            <img
              className={styles.logo}
              src={`/api/account/studio/organizations/${id}/media/${logo.id}/content`}
              alt=""
              width={72}
              height={72}
            />
          ) : (
            <span className={styles.mark} aria-hidden="true">
              {initials || 'TM'}
            </span>
          )}
          <div className={styles.identityText}>
            <p className={styles.eyebrow}>Business overview</p>
            <h1 className={styles.companyName}>{draft.publicName}</h1>
            <p className={styles.companyMeta}>
              {[draft.legalName, draft.city].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <div className={styles.identityActions}>
          {approved && (
            <a href={`/companies/${draft.slug}`} className={styles.ghostBtn}>
              <ArrowSquareOut size={16} aria-hidden="true" /> Public profile
            </a>
          )}
          <Link href={base} className={styles.solidBtn}>
            <PencilSimple size={16} aria-hidden="true" /> Edit profile
          </Link>
        </div>
        <dl className={styles.stateStrip}>
          <div>
            <dt>Publication</dt>
            <dd>
              <StatusBadge
                status={draft.status}
                prefix="Publication:"
                label={
                  approved
                    ? 'Publication approved'
                    : draft.status === 'IN_REVIEW'
                      ? 'Publication in review'
                      : draft.status === 'DRAFT'
                        ? 'Private draft'
                        : undefined
                }
              />
            </dd>
          </div>
          <div>
            <dt>Business verification</dt>
            <dd>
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
            </dd>
          </div>
          <div>
            <dt>Buyer contact</dt>
            <dd className={styles.stateText}>
              {liveContacts
                ? `${liveContacts} approved ${liveContacts === 1 ? 'method' : 'methods'}`
                : 'No approved method yet'}
            </dd>
          </div>
        </dl>
        {approved && (catalog.live === 0 || liveContacts === 0) && (
          <p className={styles.readiness}>
            Your profile is public.{' '}
            {catalog.live === 0 && liveContacts === 0
              ? 'Buyers will not see any teas or be able to contact you until a tea and a contact method are approved.'
              : catalog.live === 0
                ? 'Buyers will not see any teas until one is approved.'
                : 'Buyers cannot contact you until a contact method is approved.'}
          </p>
        )}
        <Journey draft={draft} />
      </header>

      <div className={styles.grid}>
        <div className={styles.mainCol}>
          <section className={styles.panel} aria-labelledby="tasks-title">
            <div className={styles.panelHead}>
              <h2 id="tasks-title" className={styles.panelTitle}>
                Next steps
              </h2>
              <span className={styles.panelCount}>
                {attention
                  ? `${attention} ${attention === 1 ? 'action' : 'actions'}`
                  : 'Nothing required'}
              </span>
            </div>
            {tasks.length ? (
              <ol className={styles.tasks}>
                {tasks.map((task, index) => {
                  const body = (
                    <>
                      <span
                        className={styles.taskIndex}
                        data-tone={task.tone}
                        aria-hidden="true"
                      >
                        {task.tone === 'wait' ? (
                          <Glyph name={task.glyph} size="sm" />
                        ) : (
                          index + 1
                        )}
                      </span>
                      <span className={styles.taskText}>
                        <strong>{task.title}</strong>
                        <span>{task.detail}</span>
                      </span>
                      <span className={styles.taskTone} data-tone={task.tone}>
                        {task.tone === 'fix'
                          ? 'Fix'
                          : task.tone === 'wait'
                            ? 'Waiting'
                            : 'To do'}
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
              </ol>
            ) : (
              <p className={styles.allClear}>
                <CheckCircle size={18} weight="fill" aria-hidden="true" />
                Everything is up to date.
              </p>
            )}
          </section>

          <section className={styles.panel} aria-labelledby="catalog-title">
            <div className={styles.panelHead}>
              <h2 id="catalog-title" className={styles.panelTitle}>
                Your teas
              </h2>
              <Link href={`${base}/teas`} className={styles.panelLink}>
                {teas.length ? `Open catalog · ${teas.length}` : 'Open catalog'}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            {teas.length ? (
              <>
                <div className={styles.meter}>
                  <div className={styles.meterBar} aria-hidden="true">
                    {segments.map((segment) => (
                      <span
                        key={segment.key}
                        data-key={segment.key}
                        style={{ flexGrow: segment.n }}
                      />
                    ))}
                  </div>
                  <p className={styles.meterLegend}>
                    {segments.map((segment) => (
                      <span key={segment.key} data-key={segment.key}>
                        {segment.n} {segment.label.toLowerCase()}
                      </span>
                    ))}
                  </p>
                </div>
                <ul className={styles.teaList}>
                  {teaRows.map((tea) => {
                    const fix = tea.reviewStatus && isFix(tea.reviewStatus);
                    return (
                      <li key={tea.id}>
                        <Link href={`${base}/teas`} className={styles.teaRow}>
                          <span className={styles.teaName}>{tea.title}</span>
                          <span className={styles.teaStatus}>
                            <StatusBadge status={tea.status} />
                            {fix && (
                              <StatusBadge
                                status={tea.reviewStatus!}
                                prefix="Latest review:"
                                label={
                                  tea.reviewStatus === 'REJECTED'
                                    ? 'Review rejected'
                                    : 'Changes requested'
                                }
                              />
                            )}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                {teas.length > teaRows.length && (
                  <p className={styles.more}>
                    {teas.length - teaRows.length} more in the catalog
                  </p>
                )}
              </>
            ) : (
              <div className={styles.empty}>
                <span className={styles.emptyIcon} aria-hidden="true">
                  <Glyph name="teas" />
                </span>
                <div>
                  <p className={styles.emptyTitle}>No teas yet</p>
                  <p>
                    {approved
                      ? 'Add your first tea with its grade, processing and packaging. Each tea is reviewed before buyers see it.'
                      : 'You can prepare teas now. They are reviewed and published only after your business profile is approved.'}
                  </p>
                </div>
                <Link href={`${base}/teas`} className={styles.solidBtnSmall}>
                  <Plus size={14} aria-hidden="true" /> Add a tea
                </Link>
              </div>
            )}
          </section>

          <section className={styles.panel} aria-labelledby="media-title">
            <div className={styles.panelHead}>
              <h2 id="media-title" className={styles.panelTitle}>
                Media
              </h2>
              <Link href={`${base}/media`} className={styles.panelLink}>
                Manage media
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <ul className={styles.slots}>
              {MEDIA_SLOTS.map((slot) => {
                const items = media.filter(
                  (item) => item.category === slot.category,
                );
                const state = slotState(items);
                const live = count(items, (item) => item.status === 'APPROVED');
                return (
                  <li key={slot.category} data-state={state ?? 'missing'}>
                    <span className={styles.slotIcon} aria-hidden="true">
                      <Glyph
                        name={
                          slot.category === 'BROCHURE' ? 'brochures' : 'media'
                        }
                        size="sm"
                      />
                    </span>
                    <span className={styles.slotText}>
                      <strong>{slot.label}</strong>
                      <span>
                        {items.length
                          ? `${items.length} ${items.length === 1 ? 'file' : 'files'}${live ? ` · ${live} live` : ''}`
                          : slot.hint}
                      </span>
                    </span>
                    {state ? (
                      <StatusBadge status={state} />
                    ) : (
                      <span className={styles.slotMissing}>Not added</span>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className={styles.panelNote}>
              Each status is the latest review decision on that file.
            </p>
          </section>

          <section className={styles.panel} aria-labelledby="workspace-title">
            <div className={styles.panelHead}>
              <h2 id="workspace-title" className={styles.panelTitle}>
                Workspace
              </h2>
              <span className={styles.panelCount}>Live records</span>
            </div>
            <table className={styles.table}>
              <caption className="sr-only">
                Catalog, media, rates and contact methods by status
              </caption>
              <thead>
                <tr>
                  <th scope="col">Area</th>
                  <th scope="col">Total</th>
                  <th scope="col">Live</th>
                  <th scope="col">In review</th>
                  <th scope="col">Needs you</th>
                  <th scope="col">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {workspace.map((row) => (
                  <tr
                    key={row.label}
                    data-empty={row.total === 0 ? '' : undefined}
                  >
                    <th scope="row">
                      <Link href={row.href} className={styles.area}>
                        <span className={styles.areaIcon}>
                          <Glyph name={row.glyph} size="sm" />
                        </span>
                        {row.label}
                      </Link>
                    </th>
                    {row.total === 0 && (
                      <td className={styles.emptyNote}>None yet</td>
                    )}
                    <td data-label="Total">{row.total}</td>
                    <td
                      data-label="Live"
                      data-tone={row.live ? 'live' : undefined}
                    >
                      {row.live}
                    </td>
                    <td
                      data-label="In review"
                      data-tone={row.review ? 'review' : undefined}
                    >
                      {row.review}
                    </td>
                    <td
                      data-label="Needs you"
                      data-tone={row.action ? 'action' : undefined}
                    >
                      {row.action}
                    </td>
                    <td className={styles.go} aria-hidden="true">
                      <ArrowRight size={16} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        <aside
          className={styles.rail}
          aria-label="Review feedback and shortcuts"
        >
          <section
            className={styles.railBlock}
            aria-labelledby="feedback-title"
          >
            <h2 id="feedback-title" className={styles.railTitle}>
              Review feedback
              {feedback.length > 0 && (
                <span className={styles.railCount}>{feedback.length}</span>
              )}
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
              <p className={styles.railEmpty}>
                {draft.status === 'IN_REVIEW'
                  ? 'Your application is with a reviewer. Their notes will appear here.'
                  : 'No reviewer feedback right now. Notes from reviewers appear here.'}
              </p>
            )}
          </section>

          <section className={styles.railBlock} aria-labelledby="quick-title">
            <h2 id="quick-title" className={styles.railTitle}>
              Quick actions
            </h2>
            <ul className={styles.quick}>
              {quick.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>
                    <Glyph name={item.glyph} size="sm" />
                    {item.label}
                    <ArrowRight
                      size={14}
                      aria-hidden="true"
                      className={styles.quickArrow}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <p className={styles.railNote}>
            Publication approval and business verification are separate
            decisions. Neither implies the other. Clicks on your contact buttons
            are counted as clicks, not as messages or sales.
          </p>
        </aside>
      </div>
    </div>
  );
}
