'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { components } from '@assam/contracts';
import { AccountError, accountRequest } from '../lib/account-api';
import type { Taxonomy } from '../lib/api';
import { button, focus, input } from './ui';

type Rate = components['schemas']['StudioRateDto'];
type Company = components['schemas']['OrganizationDraftDto'];
type Tea = components['schemas']['StudioTeaDto'];
const statuses = {
  DRAFT: 'Draft',
  IN_REVIEW: 'Submitted for review',
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Rejected',
  EXPIRED: 'Expired',
  ARCHIVED: 'Archived',
};
const units = { KG: 'kg', TONNE: 'tonne' };
const field = `${input} mt-1`;

export function StudioRates({
  id,
  taxonomy,
}: {
  id: string;
  taxonomy: Taxonomy | null;
}) {
  const studio = `/studio/organizations/${id}`;
  const path = `${studio}/rates`;
  const [state, setState] = useState<{
    company: Company;
    teas: Tea[];
    rates: Rate[];
  } | null>(null);
  const [selected, setSelected] = useState<Rate | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  const setFailure = useCallback((failure: unknown, fallback: string) => {
    setAuthRequired(failure instanceof AccountError && failure.status === 401);
    setError(failure instanceof AccountError ? failure.message : fallback);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      accountRequest<Company>(studio),
      accountRequest<Tea[]>(`${studio}/products`),
      accountRequest<Rate[]>(path),
    ])
      .then(([company, teas, rates]) => {
        if (active) setState({ company, teas, rates });
      })
      .catch((failure: unknown) => {
        if (active) setFailure(failure, 'Wholesale rates could not be loaded.');
      });
    return () => {
      active = false;
    };
  }, [studio, path, setFailure]);

  function replaceRate(rate: Rate) {
    setState((current) => {
      if (!current) return current;
      const found = current.rates.some((item) => item.id === rate.id);
      return {
        ...current,
        rates: found
          ? current.rates.map((item) => (item.id === rate.id ? rate : item))
          : [rate, ...current.rates],
      };
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const rate = await accountRequest<Rate>(
        selected ? `${path}/${selected.id}` : path,
        selected ? 'PATCH' : 'POST',
        {
          ...Object.fromEntries(values),
          productId: values.get('productId') || null,
          gradeId: values.get('gradeId') || null,
        },
      );
      replaceRate(rate);
      setSelected(null);
      form.reset();
      setNotice('Rate draft saved.');
    } catch (failure) {
      setFailure(failure, 'The rate draft could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function change(
    rate: Rate,
    action: 'submit' | 'withdraw' | 'archive' | 'unpublish',
  ) {
    if (
      action === 'archive' &&
      !window.confirm('Archive this private rate draft?')
    )
      return;
    if (
      action === 'unpublish' &&
      !window.confirm(
        'Withdraw this approved rate from discovery and cancel any open revision?',
      )
    )
      return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await accountRequest<Rate>(
        `${path}/${rate.id}${action === 'archive' ? '' : `/${action}`}`,
        action === 'archive' ? 'DELETE' : 'POST',
        {},
      );
      replaceRate(result);
      if (selected?.id === rate.id) setSelected(null);
      setNotice(
        action === 'submit'
          ? 'Rate submitted for review.'
          : action === 'withdraw'
            ? 'Rate returned to draft.'
            : action === 'unpublish'
              ? 'Approved rate withdrawn.'
              : 'Rate draft archived.',
      );
    } catch (failure) {
      setFailure(failure, 'The rate change could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  const editable =
    state && ['DRAFT', 'REJECTED', 'APPROVED'].includes(state.company.status);
  return (
    <div className="mt-8 border-t border-forest/25 pt-7">
      <Link
        href={`/studio/${id}`}
        className={`text-sm underline underline-offset-4 ${focus}`}
      >
        Back to company profile
      </Link>
      {!state && !error && (
        <p role="status" className="mt-6">
          Loading private rates…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-6 border-l-4 border-clay bg-sage p-4 text-sm"
        >
          {error}{' '}
          {authRequired && (
            <Link href="/login" className="underline">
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
      {state && (
        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.8fr)]">
          <section className="min-w-0">
            <h2 className="break-words font-display text-2xl">
              {state.company.publicName} rates
            </h2>
            {state.rates.length ? (
              <div className="mt-4 divide-y divide-forest/20 border-t border-forest/20">
                {state.rates.map((rate) => {
                  const tea = state.teas.find(
                    (item) => item.id === rate.productId,
                  )?.title;
                  const type = taxonomy?.teaTypes.find(
                    (term) => term.id === rate.teaTypeId,
                  )?.name;
                  const grade = taxonomy?.grades.find(
                    (term) => term.id === rate.gradeId,
                  )?.name;
                  return (
                    <article
                      key={rate.id}
                      className="min-w-0 space-y-2 break-words py-4 text-sm"
                    >
                      <h3 className="font-display text-xl">
                        {tea ?? type ?? 'Tea rate'}
                        {grade && ` · ${grade}`}
                      </h3>
                      <p className="font-semibold">{statuses[rate.status]}</p>
                      {rate.status === 'EXPIRED' && rate.canWithdraw && (
                        <p>Submitted for review</p>
                      )}
                      {rate.reviewerReason && (
                        <p className="whitespace-pre-wrap border-l-2 border-clay pl-3">
                          <strong>Reviewer reason:</strong>{' '}
                          {rate.reviewerReason}
                        </p>
                      )}
                      {rate.currentApproved && (
                        <p className="border-l-2 border-leaf pl-3">
                          <strong>
                            {rate.currentApproved.expired
                              ? 'Expired approved terms'
                              : 'Approved terms'}
                            :
                          </strong>{' '}
                          {rate.currentApproved.priceInrPerKg === null
                            ? 'Request price'
                            : `₹${rate.currentApproved.priceInrPerKg} per kg`}{' '}
                          · MOQ {rate.currentApproved.minimumQuantity}{' '}
                          {units[rate.currentApproved.minimumUnit]} · Valid{' '}
                          {rate.currentApproved.validFrom} through{' '}
                          {rate.currentApproved.validUntil}
                        </p>
                      )}
                      <p>
                        {rate.currentApproved && <strong>Revision: </strong>}
                        {rate.priceInrPerKg === null
                          ? 'Request price'
                          : `₹${rate.priceInrPerKg} per kg`}{' '}
                        · MOQ {rate.minimumQuantity} {units[rate.minimumUnit]}
                      </p>
                      <p>
                        Valid {rate.validFrom} through {rate.validUntil}
                      </p>
                      {rate.lastConfirmedAt && (
                        <p>
                          Last confirmed{' '}
                          {new Date(rate.lastConfirmedAt).toLocaleString(
                            'en-IN',
                            {
                              timeZone: 'Asia/Kolkata',
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            },
                          )}
                        </p>
                      )}
                      {rate.sku && <p>SKU {rate.sku}</p>}
                      {rate.notes && (
                        <p className="whitespace-pre-wrap">{rate.notes}</p>
                      )}
                      {rate.canEdit &&
                        !rate.canSubmit &&
                        rate.status === 'DRAFT' && (
                          <p>
                            Submission requires a published company and any
                            linked tea product.
                          </p>
                        )}
                      <div className="flex flex-wrap gap-x-5">
                        {(rate.canEdit || rate.canRevise) && (
                          <button
                            type="button"
                            onClick={() => setSelected(rate)}
                            disabled={busy}
                            className={`min-h-11 underline ${focus}`}
                          >
                            {rate.canRevise
                              ? rate.status === 'EXPIRED'
                                ? 'Renew rate'
                                : 'Revise rate'
                              : rate.reviewerReason
                                ? 'Edit and resubmit'
                                : 'Edit draft'}
                          </button>
                        )}
                        {rate.canSubmit && (
                          <button
                            type="button"
                            onClick={() => void change(rate, 'submit')}
                            disabled={busy}
                            className={`min-h-11 underline ${focus}`}
                          >
                            Submit for review
                          </button>
                        )}
                        {rate.canWithdraw && (
                          <button
                            type="button"
                            onClick={() => void change(rate, 'withdraw')}
                            disabled={busy}
                            className={`min-h-11 underline ${focus}`}
                          >
                            Withdraw submission
                          </button>
                        )}
                        {rate.canArchive && (
                          <button
                            type="button"
                            onClick={() => void change(rate, 'archive')}
                            disabled={busy}
                            className={`min-h-11 underline ${focus}`}
                          >
                            Archive draft
                          </button>
                        )}
                        {rate.canUnpublish && (
                          <button
                            type="button"
                            onClick={() => void change(rate, 'unpublish')}
                            disabled={busy}
                            className={`min-h-11 underline ${focus}`}
                          >
                            Withdraw approved rate
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 text-sm">No rate drafts yet.</p>
            )}
          </section>
          {editable ? (
            <form
              key={selected?.id ?? 'new'}
              onSubmit={save}
              className="min-w-0 space-y-4 border-t border-forest/25 pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0"
            >
              <h2 className="font-display text-2xl">
                {selected?.canRevise
                  ? 'Draft a rate revision'
                  : selected
                    ? 'Edit rate draft'
                    : 'Add a rate draft'}
              </h2>
              {!taxonomy && (
                <p className="text-sm">
                  Tea classifications are unavailable. Saving is paused.
                </p>
              )}
              <label className="block text-sm font-semibold">
                Tea product (optional)
                <select
                  className={field}
                  name="productId"
                  defaultValue={selected?.productId ?? ''}
                >
                  <option value="">No linked product</option>
                  {state.teas
                    .filter((tea) => tea.status !== 'ARCHIVED')
                    .map((tea) => (
                      <option key={tea.id} value={tea.id}>
                        {tea.title}
                      </option>
                    ))}
                </select>
              </label>
              <label className="block text-sm font-semibold">
                Tea type
                <select
                  className={field}
                  name="teaTypeId"
                  required
                  defaultValue={selected?.teaTypeId ?? ''}
                >
                  <option value="" disabled>
                    Choose a tea type
                  </option>
                  {taxonomy?.teaTypes.map((term) => (
                    <option key={term.id} value={term.id}>
                      {term.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-semibold">
                Grade (optional)
                <select
                  className={field}
                  name="gradeId"
                  defaultValue={selected?.gradeId ?? ''}
                >
                  <option value="">No grade specified</option>
                  {taxonomy?.grades.map((term) => (
                    <option key={term.id} value={term.id}>
                      {term.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-semibold">
                SKU (optional)
                <input
                  className={field}
                  name="sku"
                  defaultValue={selected?.sku ?? ''}
                  maxLength={80}
                />
              </label>
              <label className="block text-sm font-semibold">
                Price (INR per kg, optional)
                <input
                  className={field}
                  name="priceInrPerKg"
                  inputMode="decimal"
                  defaultValue={selected?.priceInrPerKg ?? ''}
                  pattern={'[0-9]{1,10}(\\.[0-9]{1,4})?'}
                />
                <span className="mt-1 block font-normal">
                  Leave blank to show Request price.
                </span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block min-w-0 text-sm font-semibold">
                  Minimum quantity
                  <input
                    className={field}
                    name="minimumQuantity"
                    inputMode="decimal"
                    required
                    defaultValue={selected?.minimumQuantity ?? ''}
                    pattern={'[0-9]{1,11}(\\.[0-9]{1,3})?'}
                  />
                </label>
                <label className="block min-w-0 text-sm font-semibold">
                  Unit
                  <select
                    className={field}
                    name="minimumUnit"
                    defaultValue={selected?.minimumUnit ?? 'KG'}
                  >
                    <option value="KG">Kilograms</option>
                    <option value="TONNE">Tonnes</option>
                  </select>
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block min-w-0 text-sm font-semibold">
                  Valid from
                  <input
                    className={field}
                    type="date"
                    name="validFrom"
                    required
                    defaultValue={selected?.validFrom ?? ''}
                  />
                </label>
                <label className="block min-w-0 text-sm font-semibold">
                  Valid until
                  <input
                    className={field}
                    type="date"
                    name="validUntil"
                    required
                    defaultValue={selected?.validUntil ?? ''}
                  />
                </label>
              </div>
              <label className="block text-sm font-semibold">
                Notes or conditions (optional)
                <textarea
                  className={field}
                  name="notes"
                  rows={3}
                  defaultValue={selected?.notes ?? ''}
                  maxLength={1000}
                />
              </label>
              <button className={button} disabled={busy || !taxonomy}>
                Save rate draft
              </button>
              {selected && (
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className={`ml-4 min-h-11 text-sm underline ${focus}`}
                >
                  Cancel edit
                </button>
              )}
            </form>
          ) : (
            <p className="text-sm">
              Rate drafts cannot be edited while the company is in its current
              publication state.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
