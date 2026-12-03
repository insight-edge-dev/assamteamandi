'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import { button, focus, input } from './ui';
import { StudioReviewStatus } from './studio-review-status';
import { evidenceCategories, StudioVerification } from './studio-verification';

type Company = components['schemas']['OrganizationDraftDto'];
type Evidence = components['schemas']['StudioEvidenceDto'];
type Submission = components['schemas']['StudioSubmissionDto'];
type Csrf = components['schemas']['CsrfDto'];

export function StudioEvidence({ id }: { id: string }) {
  const [company, setCompany] = useState<Company | null>(null);
  const [assets, setAssets] = useState<Evidence[]>([]);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      accountRequest<Company>(`/studio/organizations/${id}`),
      accountRequest<Evidence[]>(`/studio/organizations/${id}/evidence`),
    ])
      .then(([profile, documents]) => {
        if (active) {
          setCompany(profile);
          setAssets(documents);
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
              : 'Private evidence could not be loaded.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function upload(event: FormEvent<HTMLFormElement>, kind: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get('file');
    if (
      !(file instanceof File) ||
      file.size < 1 ||
      file.size > 10 * 1024 * 1024
    ) {
      setError('Choose a PDF, JPEG or PNG document up to 10 MB.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const csrf = await accountRequest<Csrf>('/auth/csrf');
      const body = new FormData();
      body.set('kind', kind);
      body.set('file', file);
      const response = await fetch(
        `/api/account/studio/organizations/${id}/evidence`,
        {
          method: 'POST',
          headers: { 'x-csrf-token': csrf.csrfToken },
          body,
          credentials: 'same-origin',
          cache: 'no-store',
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new AccountError(
          typeof data.error_code === 'string' ? data.error_code : 'UNKNOWN',
          response.status,
        );
      setAssets((current) => [data as Evidence, ...current]);
      form.reset();
      setNotice(
        'Document stored privately. Safety and business review are still required.',
      );
    } catch (reason) {
      setAuthRequired(reason instanceof AccountError && reason.status === 401);
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'The document could not be uploaded.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await accountRequest<Submission>(
        `/studio/organizations/${id}/submit`,
        'POST',
        {},
      );
      setCompany((current) =>
        current
          ? {
              ...current,
              status: result.organizationStatus,
              ...(result.organizationStatus === 'IN_REVIEW' && {
                initialReview: { status: 'IN_REVIEW', reason: null },
              }),
            }
          : current,
      );
      setNotice(
        result.organizationStatus === 'APPROVED'
          ? 'Proposed changes are under review. Your approved profile remains live.'
          : 'Your business is submitted for review and remains private.',
      );
    } catch (reason) {
      setAuthRequired(reason instanceof AccountError && reason.status === 401);
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'The business could not be submitted.',
      );
    } finally {
      setBusy(false);
    }
  }

  const editable =
    company?.role === 'OWNER' &&
    ['DRAFT', 'REJECTED', 'APPROVED'].includes(company.status);
  return (
    <div className="grid gap-5">
      {!company && !error && (
        <p role="status" className="mt-6">
          Loading private evidence…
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
      {company && (
        <>
          {company.initialReview && (
            <StudioReviewStatus review={company.initialReview} />
          )}
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-(--ds-line) pb-5">
            <div className="grid gap-1">
              <p className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-(--ds-forest-700)">
                Business
              </p>
              <h2 className="font-display text-2xl font-semibold">
                {company.publicName}
              </h2>
            </div>
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-(--ds-text-3)">
              Publication status
              <span
                className={`rounded-full px-2.5 py-1 text-[0.6875rem] font-bold tracking-wider ${company.status === 'APPROVED' ? 'bg-(--ds-mint-100) text-(--ds-mint-ink)' : company.status === 'IN_REVIEW' ? 'bg-(--ds-amber-100) text-(--ds-amber-ink)' : 'bg-(--ds-fill) text-(--ds-text-2)'}`}
              >
                {company.status.replaceAll('_', ' ')}
              </span>
            </p>
            <p className="w-full max-w-2xl text-sm text-(--ds-text-2)">
              Accepted file formats: PDF, JPEG or PNG, up to 10 MB each.
              Documents are kept private and are never published with your
              company profile.
            </p>
          </div>
          <p className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-(--ds-forest-700)">
            Step 1 · Private documents
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            {evidenceCategories.map(([kind, label]) => (
              <section
                key={kind}
                className="grid content-start gap-4 rounded-2xl border border-(--ds-line) bg-white p-5 sm:p-6"
              >
                <h3 className="font-display text-lg font-semibold">{label}</h3>
                {assets.filter((asset) => asset.kind === kind).length ? (
                  <ul className="space-y-2 text-sm">
                    {assets
                      .filter((asset) => asset.kind === kind)
                      .map((asset) => (
                        <li
                          key={asset.id}
                          className="rounded-xl border-l-4 border-(--ds-leaf-500) bg-(--ds-canvas) px-3 py-2"
                        >
                          <span className="block break-all font-semibold">
                            {asset.originalFileName}
                          </span>
                          <span>
                            {asset.scanStatus.toLowerCase()} safety review ·{' '}
                            {Math.ceil(asset.byteSize / 1024)} KB
                          </span>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-dashed border-(--ds-line-strong) px-3 py-4 text-sm text-(--ds-text-2)">
                    No document uploaded yet.
                  </p>
                )}
                {editable && (
                  <form
                    className="space-y-3"
                    onSubmit={(event) => void upload(event, kind)}
                  >
                    <label className="block text-sm font-semibold">
                      Choose {label.toLowerCase()}
                      <input
                        className={`${input} mt-2 py-2`}
                        type="file"
                        name="file"
                        accept="application/pdf,image/jpeg,image/png"
                        required
                      />
                    </label>
                    <button className={button} disabled={busy}>
                      {busy ? 'Uploading…' : 'Upload privately'}
                    </button>
                  </form>
                )}
              </section>
            ))}
          </div>
          {company.role === 'OWNER' && (
            <section className="grid content-start gap-4 rounded-2xl border border-(--ds-line) bg-white p-5 sm:p-6">
              <p className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-(--ds-forest-700)">
                Step 2 · Optional business verification
              </p>
              <StudioVerification id={id} assets={assets} />
            </section>
          )}
          {editable ? (
            <div className="grid content-start gap-4 rounded-2xl border border-(--ds-line) bg-white p-5 sm:p-6 border-(--ds-forest-800)">
              <p className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-(--ds-forest-700)">
                Step 3 · Publication review
              </p>
              <h3 className="font-display text-xl font-semibold">
                Submit for review
              </h3>
              <p className="max-w-2xl text-sm text-(--ds-text-2)">
                Both document categories, a complete company description,
                business category and tea specialization are required.
                Submission never grants a verification badge.
              </p>
              <button
                type="button"
                className={`${button} justify-self-start`}
                disabled={busy}
                onClick={() => void submit()}
              >
                {busy
                  ? 'Submitting…'
                  : company.status === 'APPROVED'
                    ? 'Submit proposed changes'
                    : 'Submit company for review'}
              </button>
            </div>
          ) : (
            <p className="border-t border-forest/25 pt-6 text-sm">
              Only the owner can upload evidence and submit editable changes.
              Review decisions are made separately by an administrator.
            </p>
          )}
        </>
      )}
    </div>
  );
}
