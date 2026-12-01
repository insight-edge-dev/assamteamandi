'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import type { Taxonomy } from '../lib/api';
import { button, focus } from './ui';

type Draft = components['schemas']['OrganizationDraftDto'];
type Selection = components['schemas']['StudioClassificationsDto'];
export function StudioSpecializations({
  id,
  taxonomy,
}: {
  id: string;
  taxonomy: Taxonomy | null;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      accountRequest<Draft>(`/studio/organizations/${id}`),
      accountRequest<Selection>(`/studio/organizations/${id}/classifications`),
    ])
      .then(([company, values]) => {
        if (active) {
          setDraft(company);
          setSelection(values);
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
              : 'Specializations could not be loaded.',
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
    setBusy(true);
    setError('');
    setNotice('');
    setAuthRequired(false);
    try {
      const next = await accountRequest<Selection>(
        `/studio/organizations/${id}/classifications`,
        'PUT',
        {
          roleIds: values.getAll('roles').map(String),
          teaTypeIds: values.getAll('teaTypes').map(String),
          processingMethodIds: values.getAll('methods').map(String),
        },
      );
      setSelection(next);
      setNotice('Business and tea specializations saved privately.');
    } catch (reason) {
      setAuthRequired(reason instanceof AccountError && reason.status === 401);
      setError(
        reason instanceof AccountError
          ? reason.message
          : 'Could not save your specializations.',
      );
    } finally {
      setBusy(false);
    }
  }
  const groups = taxonomy && [
    {
      heading: 'Business categories',
      key: 'roles',
      items: taxonomy.roles,
      selected: selection?.roleIds ?? [],
      hint: 'Choose up to eight roles.',
    },
    {
      heading: 'Tea specializations',
      key: 'teaTypes',
      items: taxonomy.teaTypes,
      selected: selection?.teaTypeIds ?? [],
      hint: 'Choose up to sixteen tea types.',
    },
    {
      heading: 'Processing methods',
      key: 'methods',
      items: taxonomy.processingMethods,
      selected: selection?.processingMethodIds ?? [],
      hint: 'Choose up to sixteen methods.',
    },
  ];
  return (
    <div className="mt-8 max-w-4xl border-t border-forest/25 pt-7">
      <Link
        href={`/studio/${id}`}
        className={`text-sm underline underline-offset-4 ${focus}`}
      >
        Back to company profile
      </Link>
      {!draft && !error && (
        <p role="status" className="mt-6">
          Loading private specializations…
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
      {draft && !taxonomy && (
        <p role="status" className="mt-6">
          Marketplace classifications are unavailable. Saving is paused.
        </p>
      )}
      {draft && selection && groups && (
        <>
          <h2 className="mt-8 font-display text-2xl">{draft.publicName}</h2>
          {['DRAFT', 'REJECTED'].includes(draft.status) ? (
            <form onSubmit={save} className="mt-7 space-y-9">
              {groups.map((group) => (
                <fieldset
                  key={group.key}
                  className="border-t border-forest/20 pt-5"
                >
                  <legend className="font-display text-xl">
                    {group.heading}
                  </legend>
                  <p className="mt-1 text-sm">{group.hint}</p>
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
                          defaultChecked={group.selected.includes(item.id)}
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
                {busy ? 'Saving…' : 'Save specializations'}
              </button>
            </form>
          ) : (
            <p className="mt-6 text-sm">
              These details are locked in the current publication state.
            </p>
          )}
        </>
      )}
    </div>
  );
}
