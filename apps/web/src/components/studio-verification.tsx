'use client';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import { button, input } from './ui';

type Verification = components['schemas']['StudioVerificationDto'];
type Evidence = components['schemas']['StudioEvidenceDto'];
const labels = {
  IN_REVIEW: 'Verification pending',
  VERIFIED: 'Business verified',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Verification rejected',
  EXPIRED: 'Verification expired',
  REVOKED: 'Verification revoked',
  UNVERIFIED: 'Business not verified',
};
export const evidenceCategories = [
  ['BUSINESS_IDENTITY', 'Business identity document'],
  ['REPRESENTATIVE_AUTHORITY', 'Proof you may represent the business'],
] as const;

export function StudioVerification({
  id,
  assets,
}: {
  id: string;
  assets: Evidence[];
}) {
  const path = `/studio/organizations/${id}/verification`;
  const [state, setState] = useState<Verification | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    accountRequest<Verification>(path)
      .then((result) => {
        if (active) setState(result);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof AccountError
              ? reason.message
              : 'Verification status is unavailable.',
          );
      });
    return () => {
      active = false;
    };
  }, [path]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      setState(
        await accountRequest<Verification>(path, 'POST', {
          evidenceIds: evidenceCategories.map(([kind]) => fields.get(kind)),
        }),
      );
    } catch (reason) {
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'Verification could not be requested.',
      );
    } finally {
      setBusy(false);
    }
  }
  const latest = state?.latest;
  const canSubmit =
    state?.eligible &&
    latest?.status !== 'IN_REVIEW' &&
    latest?.status !== 'VERIFIED';
  return (
    <section
      aria-labelledby="business-verification"
      className="border-t border-forest/25 py-6"
    >
      <h3 className="font-display text-xl" id="business-verification">
        Business verification
      </h3>
      {error && (
        <p role="alert" className="mt-2 text-sm">
          {error}
        </p>
      )}
      {!state && !error && (
        <p role="status" className="mt-2 text-sm">
          Loading verification…
        </p>
      )}
      {state && (
        <>
          <p role="status" className="mt-2 font-semibold">
            {labels[latest?.status ?? 'UNVERIFIED']}
          </p>
          {!state.eligible && (
            <p className="mt-2 text-sm">
              Your business must be published before you can request
              verification or display a badge.
            </p>
          )}
          {latest && (
            <div className="mt-3 space-y-2 text-sm">
              <p>
                Submitted{' '}
                <time dateTime={latest.submittedAt}>
                  {latest.submittedAt.slice(0, 10)}
                </time>
              </p>
              {latest.reviewedAt && (
                <p>
                  Reviewed{' '}
                  <time dateTime={latest.reviewedAt}>
                    {latest.reviewedAt.slice(0, 10)}
                  </time>
                </p>
              )}
              {latest.expiresAt && latest.status !== 'REVOKED' && (
                <p>
                  Expiry date{' '}
                  <time dateTime={latest.expiresAt}>
                    {latest.expiresAt.slice(0, 10)}
                  </time>
                  . Submit a new request after expiry.
                </p>
              )}
              {latest.revokedAt && (
                <p>
                  Revoked{' '}
                  <time dateTime={latest.revokedAt}>
                    {latest.revokedAt.slice(0, 10)}
                  </time>
                </p>
              )}
              {(latest.revocationReason ?? latest.reason) && (
                <p className="whitespace-pre-wrap break-words">
                  {latest.revocationReason ?? latest.reason}
                </p>
              )}
              <ul
                aria-label="Submitted verification documents"
                className="space-y-1"
              >
                {state.evidence.map((asset) => (
                  <li key={asset.id} className="break-all">
                    {asset.originalFileName} · {asset.mimeType} ·{' '}
                    {Math.ceil(asset.byteSize / 1024)} KB ·{' '}
                    {asset.scanStatus.toLowerCase()} safety status
                  </li>
                ))}
              </ul>
            </div>
          )}
          {canSubmit && (
            <form
              onSubmit={(event) => void submit(event)}
              className="mt-4 max-w-lg space-y-3"
            >
              <p className="text-sm">
                Select one private document in each category. Upload
                replacements above if you need to correct a submission.
              </p>
              {evidenceCategories.map(([kind, label]) => (
                <div key={kind}>
                  <label
                    htmlFor={`verification-${kind}`}
                    className="block text-sm font-semibold"
                  >
                    {label}
                  </label>
                  <select
                    id={`verification-${kind}`}
                    name={kind}
                    className={`${input} mt-1`}
                    defaultValue=""
                    required
                  >
                    <option value="" disabled>
                      Choose an uploaded document
                    </option>
                    {assets
                      .filter(
                        (asset) =>
                          asset.kind === kind &&
                          asset.scanStatus !== 'REJECTED',
                      )
                      .map((asset) => (
                        <option key={asset.id} value={asset.id}>
                          {asset.originalFileName} (
                          {asset.scanStatus.toLowerCase()})
                        </option>
                      ))}
                  </select>
                </div>
              ))}
              <button className={button} disabled={busy}>
                {latest ? 'Submit verification again' : 'Request verification'}
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
