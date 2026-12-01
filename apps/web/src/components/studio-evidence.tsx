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
    <div className="mt-8 max-w-4xl border-t border-forest/25 pt-7">
      <Link
        href={`/studio/${id}`}
        className={`text-sm underline underline-offset-4 ${focus}`}
      >
        Back to company profile
      </Link>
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
          <div className="mt-8 border-b border-forest/20 pb-5">
            <h2 className="font-display text-2xl">{company.publicName}</h2>
            <p className="mt-2 text-sm font-semibold uppercase tracking-wide">
              {company.status.replaceAll('_', ' ')}
            </p>
            <p className="mt-3 max-w-2xl text-sm">
              Accepted file formats: PDF, JPEG or PNG, up to 10 MB each.
              Documents are kept private and are never published with your
              company profile.
            </p>
          </div>
          <div className="grid gap-8 py-7 md:grid-cols-2">
            {evidenceCategories.map(([kind, label]) => (
              <section key={kind} className="border-t border-forest/25 pt-5">
                <h3 className="font-display text-xl">{label}</h3>
                {assets.filter((asset) => asset.kind === kind).length ? (
                  <ul className="mt-4 space-y-3 text-sm">
                    {assets
                      .filter((asset) => asset.kind === kind)
                      .map((asset) => (
                        <li
                          key={asset.id}
                          className="border-l-2 border-leaf pl-3"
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
                  <p className="mt-4 text-sm">No document uploaded yet.</p>
                )}
                {editable && (
                  <form
                    className="mt-5 space-y-3"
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
            <StudioVerification id={id} assets={assets} />
          )}
          {editable ? (
            <div className="border-t border-forest/25 pt-6">
              <h3 className="font-display text-xl">Submit for review</h3>
              <p className="mt-2 max-w-2xl text-sm">
                Both document categories, a complete company description,
                business category and tea specialization are required.
                Submission never grants a verification badge.
              </p>
              <button
                type="button"
                className={`${button} mt-5`}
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
