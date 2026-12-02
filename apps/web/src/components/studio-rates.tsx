'use client';
import { MagnifyingGlass, Plus } from '@phosphor-icons/react/ssr';
import ds from './ds/ds.module.css';
import { RatesArt } from './studio/illustrations';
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
/** "1 tonne", "2 tonnes"; kilograms stay "kg". */
const unitLabel = (quantity: string, unit: 'KG' | 'TONNE') =>
  unit === 'TONNE' && Number(quantity) !== 1 ? 'tonnes' : units[unit];
const statusTone: Record<string, string> = {
  DRAFT: 'bg-(--ds-fill) text-(--ds-text-2)',
  IN_REVIEW: 'bg-(--ds-amber-100) text-(--ds-amber-ink)',
  APPROVED: 'bg-(--ds-mint-100) text-(--ds-mint-ink)',
  CHANGES_REQUESTED: 'bg-(--ds-copper-100) text-(--ds-copper-ink)',
  REJECTED: 'bg-(--ds-bark-100) text-(--ds-bark-ink)',
  EXPIRED: 'bg-(--ds-stone-100) text-(--ds-stone-ink)',
  ARCHIVED: 'bg-(--ds-stone-100) text-(--ds-stone-ink)',
};
const field = `${input} mt-1`;
const rateGroup =
  'min-w-0 rounded-xl border border-(--ds-line) bg-white p-3.5 sm:p-5';
const rateLegend =
  'flex items-center gap-2 px-1 font-display text-base font-semibold';
const rateStep =
  'grid size-6 place-items-center rounded-full bg-(--ds-mint-100) text-xs font-bold text-(--ds-forest-800)';

type RateFilter = 'all' | 'draft' | 'review' | 'live' | 'closed';
const rateFilters: [RateFilter, string][] = [
  ['all', 'All'],
  ['draft', 'Drafts'],
  ['review', 'In review'],
  ['live', 'Published'],
  ['closed', 'Expired or archived'],
];
function filterFor(status: string): RateFilter {
  if (status === 'IN_REVIEW') return 'review';
  if (status === 'APPROVED') return 'live';
  if (status === 'EXPIRED' || status === 'ARCHIVED' || status === 'REJECTED')
    return 'closed';
  return 'draft';
}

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
  const [rateQuery, setRateQuery] = useState('');
  const [rateFilter, setRateFilter] = useState<RateFilter>('all');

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
  const visibleRates = (state?.rates ?? []).filter((rate) => {
    const tea =
      state?.teas.find((item) => item.id === rate.productId)?.title ?? '';
    const text = (tea + ' ' + (rate.sku ?? '')).toLowerCase();
    return (
      (rateFilter === 'all' || filterFor(rate.status) === rateFilter) &&
      (!rateQuery.trim() || text.includes(rateQuery.trim().toLowerCase()))
    );
  });
  return (
    <div className="grid gap-6">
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
        <div className="grid gap-6">
          <section className="min-w-0">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="break-words font-display text-2xl">
                  {state.company.publicName} rates
                </h2>
                <p className="mt-1 text-sm text-(--ds-text-2)">
                  Informational quotes per kilogram. Each rate is reviewed
                  before buyers see it.
                </p>
              </div>
              {editable && (
                <a href="#rate-editor" className={`${ds.btn} ${ds.secondary}`}>
                  <Plus size={16} aria-hidden="true" /> Create rate
                </a>
              )}
            </div>
            {state.rates.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-(--ds-line-strong) bg-white px-3 sm:max-w-xs">
                  <MagnifyingGlass size={18} aria-hidden="true" />
                  <span className="sr-only">Search rates by tea or SKU</span>
                  <input
                    type="search"
                    value={rateQuery}
                    onChange={(event) => setRateQuery(event.target.value)}
                    placeholder="Search tea or SKU"
                    className="min-h-10 min-w-0 flex-1 bg-transparent outline-none"
                  />
                </label>
                <div
                  role="group"
                  aria-label="Filter rates by status"
                  className="flex flex-wrap gap-1.5"
                >
                  {rateFilters.map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={rateFilter === value}
                      onClick={() => setRateFilter(value)}
                      className="min-h-11 rounded-full border border-(--ds-line) bg-white px-3.5 text-sm font-semibold text-(--ds-text-2) aria-pressed:border-(--ds-forest-900) aria-pressed:bg-(--ds-forest-900) aria-pressed:text-white"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {state.rates.length ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {visibleRates.map((rate) => {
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
                      className="min-w-0 space-y-2 break-words rounded-2xl border border-(--ds-line) bg-white p-4 text-sm transition-colors duration-200 hover:border-(--ds-line-strong)"
                    >
                      <h3 className="font-display text-xl">
                        {tea ?? type ?? 'Tea rate'}
                        {grade && ` · ${grade}`}
                      </h3>
                      <p
                        className={`inline-flex w-fit rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone[rate.status] ?? statusTone.DRAFT}`}
                      >
                        {statuses[rate.status]}
                      </p>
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
                          {unitLabel(
                            rate.currentApproved.minimumQuantity,
                            rate.currentApproved.minimumUnit,
                          )}{' '}
                          · Valid {rate.currentApproved.validFrom} through{' '}
                          {rate.currentApproved.validUntil}
                        </p>
                      )}
                      <p>
                        {rate.currentApproved && <strong>Revision: </strong>}
                        {rate.priceInrPerKg === null
                          ? 'Request price'
                          : `₹${rate.priceInrPerKg} per kg`}{' '}
                        · MOQ {rate.minimumQuantity}{' '}
                        {unitLabel(rate.minimumQuantity, rate.minimumUnit)}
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
              <div className="mt-4 grid justify-items-center gap-2 rounded-2xl border border-dashed border-(--ds-line-strong) bg-(--ds-canvas) px-4 py-6 text-center text-sm text-(--ds-text-2)">
                <RatesArt className="h-auto w-32" />
                <p className="font-semibold text-(--ds-text)">
                  No rate drafts yet.
                </p>
                <p className="max-w-md">
                  Add an informational price per kilogram, or choose Request
                  price. Rates stay private until reviewed and never create
                  orders.
                </p>
              </div>
            )}
          </section>
          {editable ? (
            <form
              id="rate-editor"
              key={selected?.id ?? 'new'}
              onSubmit={save}
              className="grid min-w-0 scroll-mt-24 gap-5 rounded-2xl border border-(--ds-line) bg-(--ds-canvas) p-4 sm:p-6"
            >
              <div>
                <h2 className="font-display text-2xl">
                  {selected?.canRevise
                    ? 'Draft a rate revision'
                    : selected
                      ? 'Edit rate draft'
                      : 'Add a rate draft'}
                </h2>
                <p className="mt-1 text-sm text-(--ds-text-2)">
                  Saved privately as a draft. Submit it for review when it is
                  ready; buyers see only approved, current quotes.
                </p>
              </div>
              {!taxonomy && (
                <p className="text-sm">
                  Tea classifications are unavailable. Saving is paused.
                </p>
              )}
              <fieldset className={rateGroup}>
                <legend className={rateLegend}>
                  <span className={rateStep} aria-hidden="true">
                    1
                  </span>
                  Product and classification
                </legend>
                <div className="grid gap-4 sm:grid-cols-2">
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
                </div>
              </fieldset>
              <fieldset className={rateGroup}>
                <legend className={rateLegend}>
                  <span className={rateStep} aria-hidden="true">
                    2
                  </span>
                  Price and minimum quantity
                </legend>
                <div className="grid gap-4 sm:grid-cols-2">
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
                  <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-end gap-3 sm:items-start">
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
                </div>
              </fieldset>
              <fieldset className={rateGroup}>
                <legend className={rateLegend}>
                  <span className={rateStep} aria-hidden="true">
                    3
                  </span>
                  Validity
                </legend>
                <p className="-mt-1 mb-3 text-sm text-(--ds-text-2)">
                  Expired quotes are never shown as current.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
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
              </fieldset>
              <fieldset className={rateGroup}>
                <legend className={rateLegend}>
                  <span className={rateStep} aria-hidden="true">
                    4
                  </span>
                  Conditions
                </legend>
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
              </fieldset>
              <div className="flex flex-wrap items-center gap-4">
                <button className={button} disabled={busy || !taxonomy}>
                  Save rate draft
                </button>
                {selected && (
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className={`min-h-11 text-sm underline ${focus}`}
                  >
                    Cancel edit
                  </button>
                )}
              </div>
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
