'use client';
import Link from 'next/link';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import {
  ArrowRight,
  ArrowSquareOut,
  Buildings,
  CheckCircle,
  Plus,
  X,
} from '@phosphor-icons/react/ssr';
import { Alert } from './ds/form';
import { StatusBadge } from './ds/status';
import ds from './ds/ds.module.css';
import { OnboardingArt } from './studio/illustrations';
import styles from './studio/start.module.css';

type S = components['schemas'];
type Region = S['RegionDto'];
type Term = S['TermDto'];
type Draft = S['OrganizationDraftDto'];
type Media = S['StudioMediaDto'];
type Tea = S['StudioTeaDto'];
type Contact = S['StudioContactDto'];
type Verification = S['StudioVerificationDto'];
type Classifications = { roleIds: string[] };

/** Per-business facts loaded from the owner-scoped Studio APIs. */
type Detail = {
  logoId: string | null;
  teas: number | null;
  liveContacts: number | null;
  verification: Verification | null;
  roleIds: string[];
};

type Step = { title: string; detail: string; href?: string };

const roles = { OWNER: 'Owner', EDITOR: 'Editor' } as const;

function nextStep(draft: Draft, detail: Detail | undefined): Step {
  const base = `/studio/${draft.id}`;
  const review = draft.initialReview;
  switch (draft.status) {
    case 'IN_REVIEW':
      return {
        title: 'Publication review in progress',
        detail: 'Editing is paused until the reviewer decides.',
      };
    case 'REJECTED':
      return {
        title:
          review?.status === 'CHANGES_REQUESTED'
            ? 'Address the reviewer’s requested changes'
            : 'Review the publication decision',
        detail: review?.reason ?? 'Open the overview for the reviewer’s note.',
        href: `${base}/overview`,
      };
    case 'SUSPENDED':
      return {
        title: 'Publication is suspended',
        detail: 'The public profile is hidden while suspended.',
        href: `${base}/overview`,
      };
    case 'ARCHIVED':
      return {
        title: 'This business is archived',
        detail: 'It no longer appears in the marketplace.',
      };
    case 'APPROVED': {
      if (detail && detail.liveContacts === 0)
        return {
          title: 'Add a contact method',
          detail:
            'Verified buyers can reach you only through approved methods.',
          href: `${base}/contacts`,
        };
      const latest = detail?.verification?.latest?.status;
      if (
        detail?.verification?.eligible &&
        (!latest || ['UNVERIFIED', 'EXPIRED', 'REVOKED'].includes(latest))
      )
        return {
          title: 'Request business verification',
          detail: 'Optional, and separate from publication approval.',
          href: `${base}/evidence`,
        };
      return {
        title: 'Keep your catalog current',
        detail: 'Published changes go through review before buyers see them.',
        href: `${base}/teas`,
      };
    }
    default: {
      if (!draft.description.trim())
        return {
          title: 'Complete your company profile',
          detail: 'Add a description buyers will read on your profile.',
          href: base,
        };
      if (detail && detail.roleIds.length === 0)
        return {
          title: 'Choose your specializations',
          detail: 'Business types and teas help buyers find you.',
          href: `${base}/specializations`,
        };
      if (detail && detail.teas === 0)
        return {
          title: 'Add your first tea',
          detail: 'Catalog entries stay private until approved.',
          href: `${base}/teas`,
        };
      return {
        title: 'Submit for publication review',
        detail: 'An administrator reviews the profile before it goes public.',
        href: `${base}/evidence`,
      };
    }
  }
}

async function loadDetail(id: string): Promise<Detail> {
  const base = `/studio/organizations/${id}`;
  const optional = <T,>(promise: Promise<T>, fallback: T) =>
    promise.catch(() => fallback);
  const [media, teas, contacts, verification, classes] = await Promise.all([
    optional(accountRequest<Media[]>(`${base}/media`), null),
    optional(accountRequest<Tea[]>(`${base}/products`), null),
    optional(accountRequest<Contact[]>(`${base}/contacts`), null),
    optional(accountRequest<Verification | null>(`${base}/verification`), null),
    optional(
      accountRequest<Classifications | null>(`${base}/classifications`),
      null,
    ),
  ]);
  const logo = media?.find(
    (item) =>
      item.category === 'LOGO' &&
      item.mimeType.startsWith('image/') &&
      !['REJECTED', 'RETIRED'].includes(item.status),
  );
  return {
    logoId: logo?.id ?? null,
    teas: teas ? teas.filter((tea) => tea.status !== 'ARCHIVED').length : null,
    liveContacts: contacts
      ? contacts.filter((item) => item.status === 'APPROVED' && item.isActive)
          .length
      : null,
    verification,
    roleIds: classes?.roleIds ?? [],
  };
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((word) => /^[A-Za-z]/.test(word))
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('');
}

type Field = 'publicName' | 'legalName' | 'city' | 'regionId';
const fieldLabels: Record<Field, string> = {
  publicName: 'Public business name',
  legalName: 'Registered legal name',
  city: 'City',
  regionId: 'Region',
};

function validate(values: Record<Field, string>) {
  const errors: Partial<Record<Field, string>> = {};
  for (const key of ['publicName', 'legalName', 'city'] as const) {
    const value = values[key].trim();
    if (!value) errors[key] = `Enter the ${fieldLabels[key].toLowerCase()}.`;
    else if (value.length < 2)
      errors[key] = `${fieldLabels[key]} needs at least 2 characters.`;
  }
  if (!values.regionId) errors.regionId = 'Choose the region you operate in.';
  return errors;
}

export function StudioStart({
  regions,
  businessRoles = [],
}: {
  regions: Region[];
  businessRoles?: Term[];
}) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const [error, setError] = useState('');
  const [phoneRequired, setPhoneRequired] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    let active = true;
    accountRequest<Draft[]>('/studio/organizations')
      .then((owned) => {
        if (!active) return;
        setDrafts(owned);
        setReady(true);
        for (const draft of owned)
          void loadDetail(draft.id).then((detail) => {
            if (active)
              setDetails((current) => ({ ...current, [draft.id]: detail }));
          });
      })
      .catch((reason) => {
        if (!active) return;
        setAuthRequired(
          reason instanceof AccountError && reason.status === 401,
        );
        setPhoneRequired(
          reason instanceof AccountError &&
            reason.code === 'PHONE_VERIFICATION_REQUIRED',
        );
        setError(
          reason instanceof AccountError
            ? reason.message
            : 'Studio is unavailable.',
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (creating)
      formRef.current
        ?.querySelector<HTMLInputElement>('input')
        ?.focus({ preventScroll: false });
  }, [creating]);

  function closeForm() {
    returnFocus.current = true;
    setCreating(false);
    setErrors({});
  }

  // Return focus only after the Add business button has re-mounted.
  useEffect(() => {
    if (!creating && returnFocus.current) {
      returnFocus.current = false;
      addRef.current?.focus();
    }
  }, [creating]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const values = {
      publicName: String(data.get('publicName') ?? ''),
      legalName: String(data.get('legalName') ?? ''),
      city: String(data.get('city') ?? ''),
      regionId: String(data.get('regionId') ?? ''),
    };
    const found = validate(values);
    setErrors(found);
    const first = (Object.keys(fieldLabels) as Field[]).find(
      (key) => found[key],
    );
    if (first) {
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setBusy(true);
    setError('');
    setAuthRequired(false);
    try {
      const draft = await accountRequest<Draft>(
        '/studio/organizations',
        'POST',
        {
          publicName: values.publicName.trim(),
          legalName: values.legalName.trim(),
          city: values.city.trim(),
          regionId: values.regionId,
          countryCode: 'IN',
        },
      );
      setDrafts((items) => [draft, ...items]);
      setDetails((current) => ({
        ...current,
        [draft.id]: {
          logoId: null,
          teas: 0,
          liveContacts: 0,
          verification: null,
          roleIds: [],
        },
      }));
      form.reset();
      setCreating(false);
      setCreated(draft.id);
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

  const regionName = (id: string) =>
    regions.find((region) => region.id === id)?.name;
  const roleName = (id: string) =>
    businessRoles.find((role) => role.id === id)?.name;
  const canCreate = ready && regions.length > 0;
  const createdDraft = drafts.find((draft) => draft.id === created);

  const fieldProps = (name: Field) => ({
    id: name,
    name,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
    onInput: () =>
      errors[name] &&
      setErrors((current) => ({ ...current, [name]: undefined })),
  });
  const fieldError = (name: Field) =>
    errors[name] ? (
      <span id={`${name}-error`} className={styles.fieldError}>
        {errors[name]}
      </span>
    ) : null;

  const createForm = (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      className={styles.form}
      aria-labelledby="create-title"
    >
      <div className={styles.formHead}>
        <span className={styles.formIcon} aria-hidden="true">
          <Buildings size={20} />
        </span>
        <div>
          <h2 id="create-title" className={styles.sectionTitle}>
            Start a company draft
          </h2>
          <p className={styles.note}>
            Ownership comes from your verified account and this explicit
            creation step. Nothing is published yet.
          </p>
        </div>
        {drafts.length > 0 && (
          <button
            type="button"
            className={styles.close}
            onClick={closeForm}
            aria-label="Close the new business form"
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {Object.values(errors).some(Boolean) && (
        <p role="alert" className={styles.formAlert}>
          Check the highlighted fields.
        </p>
      )}
      <fieldset className={styles.group}>
        <legend>Business identity</legend>
        <label className={styles.field} htmlFor="publicName">
          Public business name
          <span className={styles.help}>The name buyers will see.</span>
          <input
            className={ds.input}
            maxLength={180}
            autoComplete="organization"
            {...fieldProps('publicName')}
          />
          {fieldError('publicName')}
        </label>
        <label className={styles.field} htmlFor="legalName">
          Registered legal name
          <span className={styles.help}>
            Kept for review; checked against your evidence.
          </span>
          <input
            className={ds.input}
            maxLength={220}
            {...fieldProps('legalName')}
          />
          {fieldError('legalName')}
        </label>
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Location</legend>
        <label className={styles.field} htmlFor="city">
          City
          <input
            className={ds.input}
            maxLength={120}
            autoComplete="address-level2"
            {...fieldProps('city')}
          />
          {fieldError('city')}
        </label>
        <label className={styles.field} htmlFor="regionId">
          Region
          <select
            className={ds.input}
            defaultValue=""
            {...fieldProps('regionId')}
            onChange={() =>
              errors.regionId &&
              setErrors((current) => ({ ...current, regionId: undefined }))
            }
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
          {fieldError('regionId')}
        </label>
      </fieldset>
      <div className={styles.formActions}>
        {drafts.length > 0 && (
          <button
            type="button"
            className={`${ds.btn} ${ds.ghost}`}
            onClick={closeForm}
          >
            Cancel
          </button>
        )}
        <button
          className={`${ds.btn} ${ds.primary}`}
          disabled={!canCreate || busy}
        >
          {busy ? 'Saving…' : 'Create private draft'}
        </button>
      </div>
    </form>
  );

  return (
    <div className={styles.layout}>
      {!ready && !error && (
        <div className={styles.skeleton} role="status" aria-live="polite">
          <span className="sr-only">Checking account access…</span>
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </div>
      )}
      {error && (
        <Alert
          tone={phoneRequired || authRequired ? 'info' : 'error'}
          title={
            authRequired
              ? 'Sign in to use Manufacturer Studio'
              : phoneRequired
                ? 'Studio opens after phone confirmation'
                : 'Studio is unavailable'
          }
          actions={
            authRequired ? (
              <Link href="/login">Sign in</Link>
            ) : phoneRequired ? (
              <Link href="/account">See your account status</Link>
            ) : undefined
          }
        >
          {phoneRequired
            ? 'A business can be listed only by an account with a confirmed phone. Your account page shows whether that step is open.'
            : authRequired
              ? 'Studio is for tea businesses with a confirmed account. Business profiles are prepared here in private and published only after review.'
              : error}
        </Alert>
      )}
      {ready && regions.length === 0 && (
        <p role="status" className={styles.note}>
          Region choices are temporarily unavailable. Draft creation will be
          ready when the marketplace API responds.
        </p>
      )}
      {createdDraft && (
        <Alert
          tone="success"
          title={`${createdDraft.publicName} draft created`}
        >
          It is private until you submit it for review. Open it to complete the
          profile.
        </Alert>
      )}

      {ready && drafts.length === 0 && (
        <section className={styles.onboard} aria-labelledby="onboard-title">
          <div className={styles.onboardIntro}>
            <OnboardingArt className={styles.art} />
            <div>
              <h2 id="onboard-title" className={styles.onboardTitle}>
                List your first tea business
              </h2>
              <p className={styles.note}>
                Create a private draft, complete it at your own pace, then
                submit it. Nothing is public until an administrator approves it.
              </p>
            </div>
          </div>
          <ol className={styles.steps}>
            <li>
              <strong>Create a private draft</strong>
              <span>Name, legal name and location. Only you can see it.</span>
            </li>
            <li>
              <strong>Complete your profile</strong>
              <span>
                Description, specializations, teas, media and contact methods.
              </span>
            </li>
            <li>
              <strong>Submit for publication review</strong>
              <span>
                Approval publishes the profile. Business verification is a
                separate, optional review.
              </span>
            </li>
          </ol>
          {!creating && (
            <button
              type="button"
              ref={addRef}
              className={`${ds.btn} ${ds.primary} ${styles.onboardCta}`}
              onClick={() => setCreating(true)}
              disabled={!canCreate}
              aria-expanded={false}
            >
              <Plus size={18} aria-hidden="true" />
              Create business
            </button>
          )}
        </section>
      )}

      {drafts.length > 0 && (
        <section aria-labelledby="businesses-title" className={styles.list}>
          <div className={styles.listHead}>
            <div>
              <h2 id="businesses-title" className={styles.sectionTitle}>
                Businesses
              </h2>
              <p className={styles.note}>
                {drafts.length}{' '}
                {drafts.length === 1 ? 'business' : 'businesses'} linked to your
                account.
              </p>
            </div>
            {!creating && (
              <button
                type="button"
                ref={addRef}
                className={`${ds.btn} ${ds.secondary}`}
                onClick={() => {
                  setCreated(null);
                  setCreating(true);
                }}
                disabled={!canCreate}
                aria-expanded={false}
              >
                <Plus size={16} aria-hidden="true" />
                Add business
              </button>
            )}
          </div>
          <ul className={styles.cards}>
            {drafts.map((draft) => {
              const detail = details[draft.id];
              const step = nextStep(draft, detail);
              const region = regionName(draft.regionId);
              const types = (detail?.roleIds ?? [])
                .map(roleName)
                .filter((name): name is string => Boolean(name));
              const verification =
                detail?.verification?.latest?.status ?? 'UNVERIFIED';
              return (
                <li key={draft.id}>
                  <article
                    className={styles.card}
                    data-new={created === draft.id ? '' : undefined}
                  >
                    <div className={styles.identity}>
                      {detail?.logoId ? (
                        // eslint-disable-next-line @next/next/no-img-element -- private owner-only media route
                        <img
                          className={styles.logo}
                          src={`/api/account/studio/organizations/${draft.id}/media/${detail.logoId}/content`}
                          alt=""
                          width={56}
                          height={56}
                        />
                      ) : (
                        <span
                          className={styles.mark}
                          aria-hidden="true"
                          title="No logo uploaded yet"
                        >
                          {initials(draft.publicName)}
                        </span>
                      )}
                      <div className={styles.cardText}>
                        <h3>
                          <Link
                            href={`/studio/${draft.id}/overview`}
                            className={styles.nameLink}
                          >
                            {draft.publicName}
                          </Link>
                        </h3>
                        <p>
                          {[draft.city, region].filter(Boolean).join(', ')} ·{' '}
                          {roles[draft.role]}
                        </p>
                        {types.length > 0 ? (
                          <ul
                            className={styles.types}
                            aria-label="Business types"
                          >
                            {types.map((type) => (
                              <li key={type}>{type}</li>
                            ))}
                          </ul>
                        ) : (
                          detail && (
                            <p className={styles.faint}>
                              Business type not chosen yet
                            </p>
                          )
                        )}
                      </div>
                    </div>
                    <dl className={styles.facts}>
                      <Fact label="Publication">
                        <StatusBadge
                          status={draft.status}
                          prefix="Publication:"
                        />
                      </Fact>
                      <Fact label="Business verification">
                        {detail ? (
                          <StatusBadge
                            status={verification}
                            prefix="Business verification:"
                          />
                        ) : (
                          <span className={styles.faint}>Checking…</span>
                        )}
                      </Fact>
                      <Fact label="Teas">{detail?.teas ?? '—'}</Fact>
                      <Fact label="Live contact methods">
                        {detail?.liveContacts ?? '—'}
                      </Fact>
                    </dl>
                    <div className={styles.next}>
                      <p className={styles.nextLabel}>Next step</p>
                      <p className={styles.nextTitle}>
                        {step.href ? (
                          <Link href={step.href}>{step.title}</Link>
                        ) : (
                          step.title
                        )}
                      </p>
                      <p className={styles.nextDetail}>{step.detail}</p>
                    </div>
                    <div className={styles.actions}>
                      <Link
                        href={`/studio/${draft.id}/overview`}
                        className={`${ds.btn} ${ds.primary}`}
                        aria-label={`Manage ${draft.publicName}`}
                      >
                        Manage business
                        <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                      {draft.status === 'APPROVED' && (
                        <Link
                          href={`/companies/${draft.slug}`}
                          className={styles.publicLink}
                        >
                          <ArrowSquareOut size={16} aria-hidden="true" />
                          View public profile
                        </Link>
                      )}
                      {created === draft.id && (
                        <span className={styles.newBadge}>
                          <CheckCircle
                            size={14}
                            weight="fill"
                            aria-hidden="true"
                          />
                          Just created
                        </span>
                      )}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {creating && createForm}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.fact}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
