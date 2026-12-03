'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import type { Taxonomy } from '../lib/api';
import { button, focus, input } from './ui';

type Draft = components['schemas']['OrganizationDraftDto'];
type Selection = components['schemas']['StudioClassificationsDto'];
type Revision = components['schemas']['OrganizationRevisionDto'];
export function StudioRevision({
  id,
  taxonomy,
}: {
  id: string;
  taxonomy: Taxonomy | null;
}) {
  const [company, setCompany] = useState<Draft | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [revision, setRevision] = useState<Revision | null>(null);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      accountRequest<Draft>(`/studio/organizations/${id}`),
      accountRequest<Selection>(`/studio/organizations/${id}/classifications`),
      accountRequest<{ revision: Revision | null }>(
        `/studio/organizations/${id}/revision`,
      ),
    ])
      .then(([organization, terms, pending]) => {
        if (active) {
          setCompany(organization);
          setSelection(terms);
          setRevision(pending.revision);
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
              : 'The proposed profile could not be loaded.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [id]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const regionId = String(values.get('regionId') ?? '');
    const region = taxonomy?.regions.find((item) => item.id === regionId);
    if (!region) {
      setError('Choose an available region.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    setAuthRequired(false);
    try {
      const next = await accountRequest<Revision>(
        `/studio/organizations/${id}/revision`,
        'PUT',
        {
          publicName: values.get('publicName'),
          legalName: values.get('legalName'),
          city: values.get('city'),
          description: values.get('description'),
          capabilities: String(values.get('capabilities') ?? '')
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
          regionId,
          countryCode: region.countryCode,
          roleIds: values.getAll('roles').map(String),
          teaTypeIds: values.getAll('teaTypes').map(String),
          processingMethodIds: values.getAll('methods').map(String),
        },
      );
      setRevision(next);
      setNotice(
        'Proposed changes saved privately. Your approved profile remains live.',
      );
    } catch (reason) {
      setAuthRequired(reason instanceof AccountError && reason.status === 401);
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'The proposed changes could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  }
  const initial = revision ?? company;
  const selectedRoles = revision?.roleIds ?? selection?.roleIds ?? [];
  const selectedTeaTypes = revision?.teaTypeIds ?? selection?.teaTypeIds ?? [];
  const selectedMethods =
    revision?.processingMethodIds ?? selection?.processingMethodIds ?? [];
  const groups = taxonomy && [
    {
      title: 'Business categories',
      key: 'roles',
      items: taxonomy.roles,
      values: selectedRoles,
    },
    {
      title: 'Tea specializations',
      key: 'teaTypes',
      items: taxonomy.teaTypes,
      values: selectedTeaTypes,
    },
    {
      title: 'Processing methods',
      key: 'methods',
      items: taxonomy.processingMethods,
      values: selectedMethods,
    },
  ];
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
      <div className="grid min-w-0 gap-2">
        {!company && !error && (
          <p role="status" className="mt-6">
            Loading private proposal…
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-6 border-l-4 border-clay bg-sage p-4 text-sm"
          >
            {error}
            {authRequired && (
              <>
                {' '}
                <Link href="/login" className={`underline ${focus}`}>
                  Sign in
                </Link>
              </>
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
        {company && company.status !== 'APPROVED' && (
          <p className="mt-6 text-sm">
            This separate revision editor opens after the company profile has
            been approved.
          </p>
        )}
        {company?.status === 'APPROVED' && revision?.status === 'IN_REVIEW' && (
          <p className="mt-6 border-l-4 border-leaf bg-sage p-4 text-sm">
            Version {revision.version} is under review. Your approved profile
            remains live.
          </p>
        )}
        {revision &&
          ['CHANGES_REQUESTED', 'REJECTED', 'APPROVED'].includes(
            revision.status,
          ) && (
            <div className="mt-6 border-l-4 border-leaf bg-sage p-4 text-sm">
              <p className="font-semibold">
                {revision.status === 'APPROVED'
                  ? 'Revision approved'
                  : revision.status === 'REJECTED'
                    ? 'Revision rejected'
                    : 'Changes requested'}
              </p>
              {revision.reviewReason && (
                <p className="mt-2 whitespace-pre-wrap break-words">
                  {revision.reviewReason}
                </p>
              )}
              {revision.status === 'CHANGES_REQUESTED' && (
                <p className="mt-2">
                  Save your corrections before submitting the new version.
                </p>
              )}
            </div>
          )}
        {revision?.status === 'DRAFT' && (
          <Link
            href={`/studio/${id}/evidence`}
            className={`mt-5 inline-flex min-h-11 items-center underline ${focus}`}
          >
            Submit the saved revision for review
          </Link>
        )}
        {company?.status === 'APPROVED' && !taxonomy && (
          <p role="status" className="mt-6 text-sm">
            Marketplace classifications are unavailable. Saving is paused.
          </p>
        )}
        {company?.status === 'APPROVED' &&
          initial &&
          selection &&
          groups &&
          revision?.status !== 'IN_REVIEW' && (
            <form
              key={revision?.id ?? 'new'}
              onSubmit={save}
              className="mt-8 space-y-7"
            >
              <div className="border-b border-forest/25 pb-5">
                <h2 className="font-display text-2xl">{company.publicName}</h2>
                <p className="mt-2 text-sm">
                  {revision
                    ? `Proposed version ${revision.version} · ${revision.status}`
                    : 'Start a private proposed version.'}
                </p>
                {typeof revision?.reviewReason === 'string' &&
                  revision.reviewReason && (
                    <p className="mt-3 border-l-4 border-clay bg-sage p-3 text-sm">
                      Reviewer feedback: {revision.reviewReason}
                    </p>
                  )}
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block text-sm font-semibold">
                  Public business name
                  <input
                    className={`${input} mt-2`}
                    name="publicName"
                    defaultValue={initial.publicName}
                    required
                    minLength={2}
                    maxLength={180}
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Registered legal name
                  <input
                    className={`${input} mt-2`}
                    name="legalName"
                    defaultValue={initial.legalName}
                    required
                    minLength={2}
                    maxLength={220}
                  />
                </label>
                <label className="block text-sm font-semibold">
                  City
                  <input
                    className={`${input} mt-2`}
                    name="city"
                    defaultValue={initial.city}
                    required
                    minLength={2}
                    maxLength={120}
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Region
                  <select
                    className={`${input} mt-2`}
                    name="regionId"
                    defaultValue={initial.regionId}
                    required
                  >
                    {taxonomy.regions.map((region) => (
                      <option key={region.id} value={region.id}>
                        {region.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block text-sm font-semibold">
                Company description
                <textarea
                  className={`${input} mt-2 min-h-36`}
                  name="description"
                  defaultValue={initial.description}
                  maxLength={6000}
                />
              </label>
              <label className="block text-sm font-semibold">
                Capabilities, separated by commas
                <input
                  className={`${input} mt-2`}
                  name="capabilities"
                  defaultValue={initial.capabilities.join(', ')}
                />
              </label>
              {groups.map((group) => (
                <fieldset
                  key={group.key}
                  className="border-t border-forest/20 pt-5"
                >
                  <legend className="font-display text-xl">
                    {group.title}
                  </legend>
                  <div className="mt-4 grid gap-x-8 gap-y-1 sm:grid-cols-2">
                    {group.items.map((item) => (
                      <label
                        key={item.id}
                        className="flex min-h-11 items-center gap-3 py-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          name={group.key}
                          value={item.id}
                          defaultChecked={group.values.includes(item.id)}
                          className={`size-5 accent-forest ${focus}`}
                        />
                        <span>{item.name}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <button
                className={`${button} disabled:opacity-60`}
                disabled={busy}
              >
                {busy ? 'Saving…' : 'Save proposed changes'}
              </button>
            </form>
          )}
      </div>
      {company?.status === 'APPROVED' && (
        <aside
          aria-labelledby="live-title"
          className="grid gap-4 rounded-2xl border border-(--ds-line) bg-white p-5 xl:sticky xl:top-24"
        >
          <div className="grid gap-1">
            <p className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-(--ds-mint-ink)">
              Currently live
            </p>
            <h2 id="live-title" className="font-display text-lg font-semibold">
              Approved profile
            </h2>
            <p className="text-xs text-(--ds-text-3)">
              Buyers see these values until a revision is approved.
            </p>
          </div>
          <dl className="grid gap-3 text-sm">
            {[
              ['Public name', company.publicName],
              ['Legal name', company.legalName],
              ['City', company.city],
              ['Description', company.description || 'Not provided'],
              [
                'Capabilities',
                company.capabilities.join(', ') || 'Not provided',
              ],
            ].map(([term, value]) => (
              <div
                key={term}
                className="grid gap-0.5 border-t border-(--ds-line) pt-2"
              >
                <dt className="text-xs font-semibold text-(--ds-text-3)">
                  {term}
                </dt>
                <dd className="line-clamp-4 break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <ol className="grid gap-2 border-t border-(--ds-line) pt-3 text-xs text-(--ds-text-2)">
            <li>1. Save your proposed version privately.</li>
            <li>2. Submit it for review from Evidence and verification.</li>
            <li>3. An administrator approves or asks for changes.</li>
          </ol>
        </aside>
      )}
    </div>
  );
}
