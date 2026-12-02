'use client';
import { CatalogEmptyArt } from './studio/illustrations';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import type { Taxonomy } from '../lib/api';
import {
  Archive,
  ImagesSquare,
  MagnifyingGlass,
  PaperPlaneTilt,
  PencilSimple,
  Plus,
} from '@phosphor-icons/react/ssr';
import { Alert } from './ds/form';
import ds from './ds/ds.module.css';
import styles from './studio/catalog.module.css';

type Tea = components['schemas']['StudioTeaDto'];
type Draft = components['schemas']['OrganizationDraftDto'];
type Media = components['schemas']['StudioMediaDto'];
type Filter = 'all' | 'draft' | 'review' | 'live' | 'archived';

function filterOf(tea: Tea): Exclude<Filter, 'all'> {
  if (tea.status === 'ARCHIVED' || tea.status === 'SUSPENDED')
    return 'archived';
  if (tea.status === 'IN_REVIEW' || tea.reviewStatus === 'IN_REVIEW')
    return 'review';
  if (tea.status === 'APPROVED') return 'live';
  return 'draft';
}

function toneFor(label: string) {
  if (/requested|Archive changes/.test(label)) return 'changes';
  if (/Submitted|Archive requested/.test(label)) return 'pending';
  if (label === 'Approved') return 'approved';
  if (/Rejected/.test(label)) return 'blocked';
  if (/Archived|Suspended|Withdrawn/.test(label)) return 'inactive';
  return 'draft';
}

const reviewLabels = {
  DRAFT: 'Draft',
  IN_REVIEW: 'Submitted for review',
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Rejected',
  ARCHIVED: 'Archived',
  SUSPENDED: 'Suspended',
  WITHDRAWN: 'Withdrawn',
};

function statusLabel(tea: Tea) {
  if (tea.status === 'ARCHIVED') return reviewLabels.ARCHIVED;
  if (tea.reviewAction === 'ARCHIVE') {
    if (tea.reviewStatus === 'IN_REVIEW') return 'Archive requested';
    if (tea.reviewStatus === 'CHANGES_REQUESTED')
      return 'Archive changes requested';
    if (tea.reviewStatus === 'REJECTED') return 'Archive request rejected';
  }
  return reviewLabels[tea.reviewStatus ?? tea.status];
}

const specificationNames = [
  'Format',
  'Packaging',
  'Availability',
  'Leaf style',
  'Storage',
] as const;

function specificationValue(tea: Tea | null, name: string) {
  const value = tea?.specifications?.[name];
  return typeof value === 'string' && value.length <= 500 ? value : '';
}

export function StudioCatalog({
  id,
  taxonomy,
}: {
  id: string;
  taxonomy: Taxonomy | null;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [products, setProducts] = useState<Tea[]>([]);
  const [selected, setSelected] = useState<Tea | null>(null);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [media, setMedia] = useState<Media[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [dirty, setDirty] = useState(false);
  const [descriptionLength, setDescriptionLength] = useState(0);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    let active = true;
    // Photos are optional context; the catalog works without them.
    accountRequest<Media[]>(`/studio/organizations/${id}/media`)
      .then((items) => active && setMedia(items))
      .catch(() => {});
    Promise.all([
      accountRequest<Draft>(`/studio/organizations/${id}`),
      accountRequest<Tea[]>(`/studio/organizations/${id}/products`),
    ])
      .then(([company, teas]) => {
        if (active) {
          setDraft(company);
          setProducts(teas);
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
              : 'The catalog could not be loaded.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [id]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError('');
    setAuthRequired(false);
    setNotice('');
    try {
      const changedSpecifications = specificationNames.some(
        (name) => values[`spec-${name}`] !== specificationValue(selected, name),
      );
      const body = {
        title: values.title,
        description: values.description,
        teaTypeId: values.teaTypeId,
        originId: values.originId,
        ...(values.gradeId ? { gradeId: values.gradeId } : {}),
        ...(values.processingMethodId
          ? { processingMethodId: values.processingMethodId }
          : {}),
        ...(changedSpecifications && {
          specifications: Object.fromEntries(
            specificationNames.map((name) => [name, values[`spec-${name}`]]),
          ),
        }),
      };
      const tea = await accountRequest<Tea>(
        selected
          ? `/studio/organizations/${id}/products/${selected.id}`
          : `/studio/organizations/${id}/products`,
        selected ? 'PATCH' : 'POST',
        body,
      );
      setProducts((items) =>
        selected
          ? items.map((item) => (item.id === tea.id ? tea : item))
          : [tea, ...items],
      );
      setSelected(null);
      form.reset();
      setDirty(false);
      setDescriptionLength(0);
      setNotice('Tea draft saved.');
    } catch (reason) {
      setAuthRequired(reason instanceof AccountError && reason.status === 401);
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'The tea draft could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  }
  async function requestReview(tea: Tea, archive: boolean) {
    if (
      archive &&
      !window.confirm(
        tea.status === 'APPROVED'
          ? `Request archive for ${tea.title}? The listing stays public while the request is reviewed. Any unsubmitted edit draft will be withdrawn.`
          : `Archive the private draft for ${tea.title}?`,
      )
    )
      return;
    setBusy(true);
    setError('');
    setAuthRequired(false);
    setNotice('');
    try {
      const updated = await accountRequest<Tea>(
        `/studio/organizations/${id}/products/${tea.id}${archive ? '' : '/submit'}`,
        archive ? 'DELETE' : 'POST',
      );
      setProducts((items) =>
        items.map((item) => (item.id === updated.id ? updated : item)),
      );
      if (selected?.id === tea.id) setSelected(null);
      setNotice(
        !archive
          ? 'Tea submitted for review.'
          : updated.status === 'ARCHIVED'
            ? 'Tea product archived.'
            : 'Archive requested. The approved listing remains live.',
      );
    } catch (reason) {
      setAuthRequired(reason instanceof AccountError && reason.status === 401);
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'The product request could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  }
  const approvedCompany = draft?.status === 'APPROVED';
  const editable =
    draft && ['DRAFT', 'REJECTED', 'APPROVED'].includes(draft.status);
  const names = (
    list: { id: string; name: string }[] | undefined,
    value: unknown,
  ) =>
    (typeof value === 'string' &&
      list?.find((item) => item.id === value)?.name) ||
    null;
  const counts = {
    all: products.length,
    draft: products.filter((tea) => filterOf(tea) === 'draft').length,
    review: products.filter((tea) => filterOf(tea) === 'review').length,
    live: products.filter((tea) => filterOf(tea) === 'live').length,
    archived: products.filter((tea) => filterOf(tea) === 'archived').length,
  };
  const visible = products.filter(
    (tea) =>
      (filter === 'all' || filterOf(tea) === filter) &&
      (!query.trim() ||
        tea.title.toLowerCase().includes(query.trim().toLowerCase())),
  );
  function edit(tea: Tea | null) {
    if (dirty && !window.confirm('Discard your unsaved changes to this tea?'))
      return;
    setDirty(false);
    setSelected(tea);
    setDescriptionLength(tea?.description.length ?? 0);
    requestAnimationFrame(() =>
      document.getElementById('tea-editor')?.scrollIntoView({ block: 'start' }),
    );
  }
  return (
    <div className={styles.catalog}>
      {!draft && !error && (
        <div role="status" className={styles.loading}>
          <span className="sr-only">Loading private catalog…</span>
          {[0, 1, 2].map((n) => (
            <i key={n} className={styles.skeletonRow} aria-hidden="true" />
          ))}
        </div>
      )}
      {error && (
        <Alert
          tone="error"
          title={
            authRequired
              ? 'Sign in to manage your catalog'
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
        <div className={styles.layout}>
          <section className={styles.listPanel} aria-labelledby="catalog-title">
            <div className={styles.listHead}>
              <div>
                <h2 id="catalog-title" className={styles.panelTitle}>
                  {draft.publicName} teas
                </h2>
                <p className={styles.panelNote}>
                  {products.length} {products.length === 1 ? 'tea' : 'teas'} ·
                  each is reviewed separately before publication
                </p>
              </div>
              {editable && (
                <button
                  type="button"
                  className={`${ds.btn} ${ds.secondary}`}
                  onClick={() => edit(null)}
                >
                  <Plus size={16} aria-hidden="true" /> New tea
                </button>
              )}
            </div>
            {products.length > 0 && (
              <div className={styles.tools}>
                <label className={styles.search}>
                  <MagnifyingGlass size={18} aria-hidden="true" />
                  <span className="sr-only">Search teas by name</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search teas"
                  />
                </label>
                <div
                  className={styles.filters}
                  role="group"
                  aria-label="Filter by status"
                >
                  {(
                    [
                      ['all', 'All'],
                      ['draft', 'Drafts'],
                      ['review', 'In review'],
                      ['live', 'Published'],
                      ['archived', 'Archived'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={filter === value}
                      onClick={() => setFilter(value)}
                      className={styles.filter}
                    >
                      {label} <span>{counts[value]}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {products.length === 0 && (
              <div className={styles.empty}>
                <CatalogEmptyArt className={styles.emptyArt} />
                <p>
                  No teas yet. Add your first product draft with its type and
                  origin.
                </p>
              </div>
            )}
            {products.length > 0 && visible.length === 0 && (
              <p className={styles.noMatch} role="status">
                No teas match this filter.
              </p>
            )}
            {visible.length > 0 && (
              <div className={styles.columns} aria-hidden="true">
                <span>Tea</span>
                <span>Classification</span>
                <span>Status</span>
                <span>Actions</span>
              </div>
            )}
            <ul className={styles.rows}>
              {visible.map((tea) => {
                const published = tea.status === 'APPROVED';
                const privateDraft =
                  tea.status === 'DRAFT' || tea.status === 'REJECTED';
                const reviewing =
                  tea.status === 'IN_REVIEW' ||
                  tea.reviewStatus === 'IN_REVIEW';
                const canEdit =
                  editable &&
                  !reviewing &&
                  (privateDraft || (approvedCompany && published));
                const canSubmit =
                  approvedCompany &&
                  canEdit &&
                  (privateDraft || tea.reviewStatus === 'DRAFT');
                const label = statusLabel(tea);
                const type = names(taxonomy?.teaTypes, tea.teaTypeId);
                const grade = names(taxonomy?.grades, tea.gradeId);
                const processing = names(
                  taxonomy?.processingMethods,
                  tea.processingMethodId,
                );
                const origin = names(taxonomy?.regions, tea.originId);
                const photos = media.filter(
                  (item) =>
                    item.productId === tea.id &&
                    item.category === 'PRODUCT' &&
                    item.status !== 'RETIRED',
                );
                return (
                  <li
                    key={tea.id}
                    className={styles.row}
                    data-selected={selected?.id === tea.id ? '' : undefined}
                  >
                    <div className={styles.identity}>
                      <span
                        className={styles.thumb}
                        data-family={type?.toLowerCase().split(' ')[0]}
                        aria-hidden="true"
                      >
                        {grade ?? (type ? type[0] : 'T')}
                      </span>
                      <div className={styles.identityText}>
                        <h3>{tea.title}</h3>
                        <p>{tea.description || 'Description not added yet.'}</p>
                        <Link
                          href={`/studio/${id}/media`}
                          className={styles.photos}
                        >
                          <ImagesSquare size={14} aria-hidden="true" />
                          {photos.length
                            ? `${photos.length} product ${photos.length === 1 ? 'photo' : 'photos'}`
                            : 'Add product photos'}
                        </Link>
                      </div>
                    </div>
                    <dl className={styles.classes}>
                      <div>
                        <dt>Type</dt>
                        <dd>{type ?? '—'}</dd>
                      </div>
                      <div>
                        <dt>Grade</dt>
                        <dd>{grade ?? 'Not specified'}</dd>
                      </div>
                      <div>
                        <dt>Processing</dt>
                        <dd>{processing ?? 'Not specified'}</dd>
                      </div>
                      <div>
                        <dt>Origin</dt>
                        <dd>{origin ?? '—'}</dd>
                      </div>
                    </dl>
                    <div className={styles.status}>
                      <span className={styles.badge} data-tone={toneFor(label)}>
                        {label}
                      </span>
                      {published && label !== 'Approved' && (
                        <p className={styles.statusNote}>
                          The approved listing remains live.
                        </p>
                      )}
                      {tea.reviewReason && (
                        <p className={styles.reason}>
                          Review reason: {tea.reviewReason}
                        </p>
                      )}
                    </div>
                    <div className={styles.actions}>
                      {canEdit && (
                        <button
                          type="button"
                          className={styles.action}
                          onClick={() => edit(tea)}
                          disabled={busy}
                        >
                          <PencilSimple size={16} aria-hidden="true" />
                          {published ? 'Edit listing' : 'Edit draft'}
                        </button>
                      )}
                      {canSubmit && (
                        <button
                          type="button"
                          className={`${styles.action} ${styles.primaryAction}`}
                          onClick={() => void requestReview(tea, false)}
                          disabled={busy}
                        >
                          <PaperPlaneTilt size={16} aria-hidden="true" />
                          Submit for review
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          className={styles.action}
                          onClick={() => void requestReview(tea, true)}
                          disabled={busy}
                        >
                          <Archive size={16} aria-hidden="true" />
                          {published ? 'Request archive' : 'Archive draft'}
                        </button>
                      )}
                      {!canEdit && !canSubmit && (
                        <span className={styles.locked}>
                          {reviewing
                            ? 'Locked while in review'
                            : 'No actions available'}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {editable && (
            <form
              id="tea-editor"
              key={selected?.id ?? 'new'}
              onSubmit={save}
              onInput={() => setDirty(true)}
              className={styles.editor}
              aria-labelledby="editor-title"
            >
              <div className={styles.editorHead}>
                <span className={styles.editorIcon} aria-hidden="true">
                  {selected ? <PencilSimple size={18} /> : <Plus size={18} />}
                </span>
                <div>
                  <h2 id="editor-title" className={styles.panelTitle}>
                    {selected ? 'Edit tea draft' : 'Add a tea draft'}
                  </h2>
                  <p className={styles.panelNote}>
                    {selected
                      ? selected.status === 'APPROVED'
                        ? 'Edits are saved as a private draft; the approved listing stays live until review.'
                        : 'Saved changes stay private until you submit them for review.'
                      : 'New teas are private drafts until submitted and approved.'}
                  </p>
                </div>
              </div>
              {!taxonomy && (
                <Alert
                  tone="warning"
                  title="Tea classifications are unavailable. Saving is paused."
                />
              )}
              <fieldset className={styles.section}>
                <legend>Identity</legend>
                <label className={styles.field}>
                  Tea name
                  <input
                    className={ds.input}
                    name="title"
                    defaultValue={selected?.title ?? ''}
                    required
                    minLength={2}
                    maxLength={180}
                  />
                </label>
                <label className={styles.field}>
                  Description
                  <textarea
                    className={`${ds.input} ${styles.textarea}`}
                    name="description"
                    defaultValue={selected?.description ?? ''}
                    maxLength={6000}
                    onInput={(event) =>
                      setDescriptionLength(event.currentTarget.value.length)
                    }
                    aria-describedby="description-count"
                  />
                </label>
                <span id="description-count" className={styles.count}>
                  {descriptionLength} / 6000 characters
                </span>
              </fieldset>
              <fieldset className={styles.section}>
                <legend>Classification</legend>
                <div className={styles.grid}>
                  <label className={styles.field}>
                    Tea type
                    <select
                      className={ds.input}
                      name="teaTypeId"
                      defaultValue={selected?.teaTypeId ?? ''}
                      required
                    >
                      <option value="" disabled>
                        Choose a type
                      </option>
                      {taxonomy?.teaTypes.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={styles.field}>
                    Origin
                    <select
                      className={ds.input}
                      name="originId"
                      defaultValue={selected?.originId ?? ''}
                      required
                    >
                      <option value="" disabled>
                        Choose an origin
                      </option>
                      {taxonomy?.regions.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={styles.field}>
                    Grade (optional)
                    <select
                      className={ds.input}
                      name="gradeId"
                      defaultValue={
                        typeof selected?.gradeId === 'string'
                          ? selected.gradeId
                          : ''
                      }
                    >
                      <option value="">Not specified</option>
                      {taxonomy?.grades.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={styles.field}>
                    Processing method (optional)
                    <select
                      className={ds.input}
                      name="processingMethodId"
                      defaultValue={
                        typeof selected?.processingMethodId === 'string'
                          ? selected.processingMethodId
                          : ''
                      }
                    >
                      <option value="">Not specified</option>
                      {taxonomy?.processingMethods.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </fieldset>
              <fieldset className={styles.section}>
                <legend>Specifications (optional)</legend>
                <div className={styles.grid}>
                  {specificationNames.map((name) => (
                    <label key={name} className={styles.field}>
                      {name}
                      <input
                        className={ds.input}
                        name={`spec-${name}`}
                        defaultValue={specificationValue(selected, name)}
                        maxLength={500}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className={styles.editorFoot}>
                {dirty && (
                  <span className={styles.unsaved}>Unsaved changes</span>
                )}
                {selected && (
                  <button
                    type="button"
                    onClick={() => edit(null)}
                    className={`${ds.btn} ${ds.ghost}`}
                  >
                    Cancel edit
                  </button>
                )}
                <button
                  className={`${ds.btn} ${ds.primary}`}
                  disabled={busy || !taxonomy}
                >
                  {busy ? 'Saving…' : 'Save tea draft'}
                </button>
              </div>
            </form>
          )}
          {!editable && (
            <Alert tone="info" title="New drafts are unavailable">
              New drafts are unavailable while the company profile is in its
              current publication state.
            </Alert>
          )}
        </div>
      )}
    </div>
  );
}
