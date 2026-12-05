'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { decision, filterControl } from '../../../components/queue';
import { runImport, type ImportState } from './actions';

const messages: Record<string, string> = {
  REFERENCE_IMPORT_EMPTY: 'Choose a CSV file or paste rows with a header.',
  REFERENCE_IMPORT_TOO_LARGE: 'Import at most 500 rows (300 KB) at a time.',
  REFERENCE_IMPORT_HEADER:
    'The header row does not match the template. Check the column names.',
  REFERENCE_IMPORT_FORMAT: 'The CSV has an unclosed quoted value.',
  REFERENCE_IMPORT_DUPLICATE: 'This exact file was already imported.',
  REFERENCE_RATE_UNAVAILABLE: 'The import could not be processed. Try again.',
};

export const csvTemplate =
  'source_name,source_url,lot_code,tea_type,grade_code,grade_name,price_inr_per_kg,quantity_kg,quality_note,observed_on,valid_from,valid_until,editorial_note';

const initial: ImportState = { csv: '', result: null, error: null };

export function ImportClient() {
  const [state, action, pending] = useActionState(runImport, initial);
  const result = state.result;
  const ready =
    result &&
    !result.committed &&
    result.errors.length === 0 &&
    result.newCount > 0;
  return (
    <div className="grid gap-6">
      <form
        action={action}
        className="grid max-w-3xl gap-4 text-sm font-semibold"
      >
        <label className="grid gap-1">
          CSV file
          <input
            type="file"
            name="file"
            accept=".csv,text/csv"
            className={filterControl}
          />
        </label>
        <label className="grid gap-1">
          Or paste CSV rows
          <textarea
            name="csv"
            rows={8}
            spellCheck={false}
            className={`${filterControl} font-mono text-xs`}
            defaultValue={state.csv || `${csvTemplate}\n`}
            key={state.csv}
          />
        </label>
        <p className="text-xs font-normal text-(--ds-text-2)">
          Required columns: source_name, source_url, grade_code,
          price_inr_per_kg, observed_on, valid_from, valid_until (dates as
          YYYY-MM-DD). Rows are saved as drafts. A row with the same source, lot
          code and observed date as an existing record is skipped.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            name="mode"
            value="check"
            className={decision.secondary}
            disabled={pending}
          >
            {pending ? 'Checking…' : 'Check file'}
          </button>
          {ready && (
            <button
              name="mode"
              value="commit"
              className={decision.approve}
              disabled={pending}
            >
              Import {result.newCount} new{' '}
              {result.newCount === 1 ? 'rate' : 'rates'} as drafts
            </button>
          )}
        </div>
      </form>

      <div aria-live="polite">
        {state.error && (
          <p role="alert" className={decision.alert}>
            {messages[state.error] ?? messages.REFERENCE_RATE_UNAVAILABLE}
          </p>
        )}
        {result && (
          <section className="grid gap-3" aria-labelledby="import-result">
            <h2
              id="import-result"
              className="font-display text-xl font-semibold"
            >
              {result.committed
                ? `Imported ${result.newCount} draft ${result.newCount === 1 ? 'rate' : 'rates'}`
                : result.errors.length
                  ? `Fix ${result.errors.length} ${result.errors.length === 1 ? 'problem' : 'problems'} before importing`
                  : 'Check complete. Nothing has been saved yet.'}
            </h2>
            <p className="text-sm">
              {result.rowCount} rows · {result.newCount} new ·{' '}
              {result.duplicateCount} already recorded (skipped)
            </p>
            {result.committed && result.importId && (
              <p>
                <Link
                  className="inline-flex min-h-11 items-center underline underline-offset-4"
                  href={`/reference-rates?importId=${result.importId}`}
                >
                  Review and publish the imported drafts
                </Link>
              </p>
            )}
            {result.errors.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">
                    Problems found in the file
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col" className="py-2 pr-4">
                        Line
                      </th>
                      <th scope="col" className="py-2 pr-4">
                        Field
                      </th>
                      <th scope="col" className="py-2">
                        Problem
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.errors.map((issue, index) => (
                      <tr key={index} className="border-t border-(--ds-line)">
                        <td className="py-2 pr-4 tabular-nums">{issue.line}</td>
                        <td className="py-2 pr-4">{issue.field ?? '—'}</td>
                        <td className="py-2">{issue.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {result.rows.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Rows in the file</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="py-2 pr-4">
                        Line
                      </th>
                      <th scope="col" className="py-2 pr-4">
                        Lot
                      </th>
                      <th scope="col" className="py-2 pr-4">
                        Grade
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right">
                        ₹/kg
                      </th>
                      <th scope="col" className="py-2 pr-4">
                        Valid until
                      </th>
                      <th scope="col" className="py-2">
                        Outcome
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row) => (
                      <tr
                        key={row.line}
                        className="border-t border-(--ds-line)"
                      >
                        <td className="py-2 pr-4 tabular-nums">{row.line}</td>
                        <td className="py-2 pr-4">{row.lotCode ?? '—'}</td>
                        <td className="py-2 pr-4">{row.gradeCode}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">
                          {row.priceInrPerKg}
                        </td>
                        <td className="py-2 pr-4 tabular-nums">
                          {row.validUntil}
                        </td>
                        <td className="py-2">
                          {row.outcome === 'new' ? 'New' : 'Already recorded'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
