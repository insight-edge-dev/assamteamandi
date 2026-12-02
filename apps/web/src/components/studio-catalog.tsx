'use client';
import { CatalogEmptyArt } from './studio/illustrations';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import type { Taxonomy } from '../lib/api';
import {
  Archive,
  CheckCircle,
  Eye,
  ImagesSquare,
  Leaf,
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
/** Current (possibly unsaved) editor inputs, used only for the private preview. */
type PreviewValues = {
  title: string;
  description: string;
  teaTypeId: string;
  originId: string;
  gradeId: string;
  processingMethodId: string;
};
const emptyPreview: PreviewValues = {
  title: '',
  description: '',
  teaTypeId: '',
  originId: '',
  gradeId: '',
  processingMethodId: '',
};
function readPreview(form: HTMLFormElement): PreviewValues {
  const values = new FormData(form);
  const text = (key: keyof PreviewValues) => String(values.get(key) ?? '');
  return {
    title: text('title'),
    description: text('description'),
    teaTypeId: text('teaTypeId'),
    originId: text('originId'),
    gradeId: text('gradeId'),
    processingMethodId: text('processingMethodId'),
  };
}
function tintFor(typeName: string | null) {
  const name = typeName?.toLowerCase() ?? '';
  if (name.includes('green')) return 'green';
  if (name.includes('white')) return 'white';
  if (name.includes('oolong')) return 'oolong';
  if (name) return 'black';
  return 'none';
}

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
  const [preview, setPreview] = useState<PreviewValues>(emptyPreview);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    // The form is keyed by the selected tea; read its fresh defaults once mounted.
    if (formRef.current) setPreview(readPreview(formRef.current));
  }, [selected, draft]);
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
      setPreview(readPreview(form));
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
              ref={formRef}
              onSubmit={save}
              onInput={(event) => {
                setDirty(true);
                setPreview(readPreview(event.currentTarget));
              }}
              onChange={(event) => setPreview(readPreview(event.currentTarget))}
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
              <nav className={styles.sectionNav} aria-label="Editor sections">
                {[
                  [
                    'tea-identity',
                    'Identity',
                    preview.title.trim().length >= 2,
                  ],
                  [
                    'tea-classification',
                    'Classification',
                    Boolean(preview.teaTypeId && preview.originId),
                  ],
                  ['tea-specifications', 'Specifications', null],
                ].map(([href, label, done]) => (
                  <a
                    key={String(href)}
                    href={`#${href}`}
                    className={styles.sectionLink}
                  >
                    {done ? (
                      <CheckCircle
                        size={16}
                        weight="fill"
                        className={styles.sectionDone}
                        aria-hidden="true"
                      />
                    ) : (
                      <span className={styles.sectionDot} aria-hidden="true" />
                    )}
                    {String(label)}
                    {done !== null && (
                      <span className="sr-only">
                        {done
                          ? ' (required fields complete)'
                          : ' (required fields to complete)'}
                      </span>
                    )}
                  </a>
                ))}
              </nav>
              <div className={styles.editorBody}>
                <div className={styles.editorFields}>
                  <fieldset id="tea-identity" className={styles.section}>
                    <legend>Identity</legend>
                    <p className={styles.sectionHelp}>
                      The name and description buyers read on the tea page.
                    </p>
                    <label className={styles.field}>
                      <span className={styles.labelRow}>
                        Tea name
                        <span className={styles.req} aria-hidden="true">
                          Required
                        </span>
                      </span>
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
                  <fieldset id="tea-classification" className={styles.section}>
                    <legend>Classification</legend>
                    <p className={styles.sectionHelp}>
                      Used for marketplace filters. Type and origin are
                      required.
                    </p>
                    <div className={styles.grid}>
                      <label className={styles.field}>
                        <span className={styles.labelRow}>
                          Tea type
                          <span className={styles.req} aria-hidden="true">
                            Required
                          </span>
                        </span>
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
                        <span className={styles.labelRow}>
                          Origin
                          <span className={styles.req} aria-hidden="true">
                            Required
                          </span>
                        </span>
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
                  <fieldset id="tea-specifications" className={styles.section}>
                    <legend>Specifications (optional)</legend>
                    <p className={styles.sectionHelp}>
                      Add only what you can stand behind. Leave anything unknown
                      blank.
                    </p>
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
                </div>
                <TeaPreview
                  values={preview}
                  company={draft.publicName}
                  typeName={names(taxonomy?.teaTypes, preview.teaTypeId)}
                  origin={names(taxonomy?.regions, preview.originId)}
                  grade={names(taxonomy?.grades, preview.gradeId)}
                  processing={names(
                    taxonomy?.processingMethods,
                    preview.processingMethodId,
                  )}
                  photo={
                    selected
                      ? media.find(
                          (item) =>
                            item.category === 'PRODUCT' &&
                            item.productId === selected.id &&
                            item.mimeType.startsWith('image/') &&
                            !['REJECTED', 'RETIRED'].includes(item.status),
                        )
                      : undefined
                  }
                  orgId={id}
                />
              </div>
              <div className={styles.editorFoot}>
                <span
                  className={styles.unsaved}
                  data-state={dirty ? 'dirty' : 'clean'}
                  aria-live="polite"
                >
                  {dirty
                    ? 'Unsaved changes'
                    : selected
                      ? 'No unsaved changes'
                      : 'Nothing saved yet'}
                </span>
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

/**
 * Private, local-only preview of the marketplace tea card built from the
 * editor's current inputs. Nothing here is fetched from or sent to a public
 * route; the photo, when present, uses the owner-only Studio media route.
 */
function TeaPreview({
  values,
  company,
  typeName,
  origin,
  grade,
  processing,
  photo,
  orgId,
}: {
  values: PreviewValues;
  company: string;
  typeName: string | null;
  origin: string | null;
  grade: string | null;
  processing: string | null;
  photo: Media | undefined;
  orgId: string;
}) {
  const title = values.title.trim();
  const description = values.description.trim();
  return (
    <aside className={styles.preview} aria-labelledby="tea-preview-title">
      <div className={styles.previewHead}>
        <Eye size={16} aria-hidden="true" />
        <h3 id="tea-preview-title">Card preview</h3>
        <span className={styles.previewBadge}>Private</span>
      </div>
      <article
        className={styles.previewCard}
        aria-label="Preview of how this tea card could appear after approval"
      >
        <div className={styles.previewArt} data-tint={tintFor(typeName)}>
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- owner-only private media route
            <img
              src={`/api/account/studio/organizations/${orgId}/media/${photo.id}/content`}
              alt=""
            />
          ) : (
            <Leaf size={40} weight="duotone" aria-hidden="true" />
          )}
        </div>
        <div className={styles.previewBody}>
          <p className={styles.previewEyebrow}>
            {[typeName ?? 'Tea type', grade].filter(Boolean).join(' · ')}
          </p>
          <p
            className={styles.previewTitle}
            data-empty={title ? undefined : ''}
          >
            {title || 'Untitled tea'}
          </p>
          <p className={styles.previewCompany}>{company}</p>
          <p
            className={styles.previewText}
            data-empty={description ? undefined : ''}
          >
            {description || 'Your description will appear here.'}
          </p>
          {(origin || processing) && (
            <ul className={styles.previewChips} aria-label="Classification">
              {origin && <li>{origin}</li>}
              {processing && <li>{processing}</li>}
            </ul>
          )}
        </div>
      </article>
      <p className={styles.previewNote}>
        Built from your unsaved inputs on this device. Buyers see the card only
        after approval{photo ? '' : ', with photos from approved media'}.
      </p>
    </aside>
  );
}
