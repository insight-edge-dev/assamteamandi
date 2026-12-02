'use client';
import { CatalogEmptyArt } from './studio/illustrations';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import type { Taxonomy } from '../lib/api';
import { button, focus, input } from './ui';

type Tea = components['schemas']['StudioTeaDto'];
type Draft = components['schemas']['OrganizationDraftDto'];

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
  useEffect(() => {
    let active = true;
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
  return (
    <div className="grid gap-6">
      {!draft && !error && (
        <p role="status" className="mt-6">
          Loading private catalog…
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
      {notice && (
        <p
          role="status"
          className="mt-6 border-l-4 border-leaf bg-sage p-4 text-sm"
        >
          {notice}
        </p>
      )}
      {draft && (
        <div className="mt-8 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.8fr)]">
          <div>
            <h2 className="font-display text-2xl">{draft.publicName} teas</h2>
            {products.length === 0 && (
              <div className="mt-4 grid justify-items-center gap-2 rounded-2xl border border-dashed border-(--ds-line-strong) bg-(--ds-canvas) px-4 py-6 text-center text-sm text-(--ds-text-2)">
                <CatalogEmptyArt className="h-auto w-36" />
                <p>
                  No teas yet. Add your first product draft with its type and
                  origin.
                </p>
              </div>
            )}
            <div className="mt-4 divide-y divide-forest/20 border-t border-forest/20">
              {products.map((tea) => {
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
                return (
                  <article key={tea.id} className="py-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <h3 className="font-display text-xl">{tea.title}</h3>
                      <span className="text-xs font-semibold uppercase tracking-wide">
                        {statusLabel(tea)}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm">
                      {tea.description || 'Description not added yet.'}
                    </p>
                    {published && statusLabel(tea) !== 'Approved' && (
                      <p className="mt-2 text-sm">
                        The approved listing remains live.
                      </p>
                    )}
                    {tea.reviewReason && (
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                        Review reason: {tea.reviewReason}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-5 text-sm">
                      {canEdit && (
                        <button
                          type="button"
                          className={`underline underline-offset-4 ${focus}`}
                          onClick={() => setSelected(tea)}
                          disabled={busy}
                        >
                          {published ? 'Edit listing' : 'Edit draft'}
                        </button>
                      )}
                      {canSubmit && (
                        <button
                          type="button"
                          className={`min-h-11 underline underline-offset-4 ${focus}`}
                          onClick={() => void requestReview(tea, false)}
                          disabled={busy}
                        >
                          Submit for review
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          className={`underline underline-offset-4 ${focus}`}
                          onClick={() => void requestReview(tea, true)}
                          disabled={busy}
                        >
                          {published ? 'Request archive' : 'Archive draft'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
          {editable && (
            <form
              key={selected?.id ?? 'new'}
              onSubmit={save}
              className="space-y-5 border-t border-forest/25 pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0"
            >
              <h2 className="font-display text-2xl">
                {selected ? 'Edit tea draft' : 'Add a tea draft'}
              </h2>
              {!taxonomy && (
                <p role="status" className="text-sm">
                  Tea classifications are unavailable. Saving is paused.
                </p>
              )}
              <label className="block text-sm font-semibold">
                Tea name
                <input
                  className={`${input} mt-2`}
                  name="title"
                  defaultValue={selected?.title ?? ''}
                  required
                  minLength={2}
                  maxLength={180}
                />
              </label>
              <label className="block text-sm font-semibold">
                Description
                <textarea
                  className={`${input} mt-2 min-h-32`}
                  name="description"
                  defaultValue={selected?.description ?? ''}
                  maxLength={6000}
                />
              </label>
              <label className="block text-sm font-semibold">
                Tea type
                <select
                  className={`${input} mt-2`}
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
              <label className="block text-sm font-semibold">
                Origin
                <select
                  className={`${input} mt-2`}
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
              <label className="block text-sm font-semibold">
                Grade (optional)
                <select
                  className={`${input} mt-2`}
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
              <label className="block text-sm font-semibold">
                Processing method (optional)
                <select
                  className={`${input} mt-2`}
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
              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold">
                  Specifications (optional)
                </legend>
                {specificationNames.map((name) => (
                  <label key={name} className="block text-sm">
                    {name}
                    <input
                      className={`${input} mt-1`}
                      name={`spec-${name}`}
                      defaultValue={specificationValue(selected, name)}
                      maxLength={500}
                    />
                  </label>
                ))}
              </fieldset>
              <button
                className={`${button} disabled:opacity-60`}
                disabled={busy || !taxonomy}
              >
                {busy ? 'Saving…' : 'Save tea draft'}
              </button>
              {selected && (
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className={`ml-4 text-sm underline underline-offset-4 ${focus}`}
                >
                  Cancel edit
                </button>
              )}
            </form>
          )}
          {!editable && (
            <p className="text-sm">
              New drafts are unavailable while the company profile is in its
              current publication state.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
