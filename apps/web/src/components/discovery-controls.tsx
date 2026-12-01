import Link from 'next/link';
import type { Taxonomy } from '../lib/api';
import { button, focus, input, secondaryButton } from './ui';

type FilterValues = Record<string, string>;
function Select({
  label,
  name,
  values,
  selected,
}: {
  label: string;
  name: string;
  values: { slug: string; name: string }[];
  selected?: string;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      <span>{label}</span>
      <select name={name} defaultValue={selected ?? ''} className={input}>
        <option value="">All {label.toLowerCase()}</option>
        {values.map((value) => (
          <option key={value.slug} value={value.slug}>
            {value.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function DiscoveryControls({
  kind,
  taxonomy,
  values,
}: {
  kind: 'companies' | 'teas';
  taxonomy: Taxonomy;
  values: FilterValues;
}) {
  return (
    <form action={`/${kind}`} method="get" className="min-w-0">
      {kind === 'teas' && values.company && (
        <input type="hidden" name="company" value={values.company} />
      )}
      <div className="grid grid-cols-2 gap-3 border-y border-forest/20 py-4 md:grid-cols-[minmax(0,1fr)_auto_auto] md:gap-4 md:py-5">
        <label className="col-span-2 grid min-w-0 gap-2 text-sm font-medium md:col-span-1">
          <span>
            {kind === 'companies' ? 'Company name' : 'Tea or supplier name'}
          </span>
          <input
            name="q"
            type="search"
            maxLength={120}
            defaultValue={values.q}
            placeholder={
              kind === 'companies' ? 'Search companies' : 'Search teas'
            }
            className={input}
          />
        </label>
        <div className="flex items-end">
          <button type="submit" className={`${button} w-full`}>
            Search
          </button>
        </div>
        <div className="flex items-end">
          <Link href={`/${kind}`} className={`${secondaryButton} w-full`}>
            Clear filters
          </Link>
        </div>
      </div>
      <details className="border-b border-forest/20 py-2">
        <summary
          className={`min-h-12 cursor-pointer py-3 text-sm font-semibold ${focus}`}
        >
          Filter {kind}
        </summary>
        <div className="my-4 grid gap-4 rounded-sm bg-sage p-4 sm:grid-cols-2 lg:grid-cols-4">
          {kind === 'companies' ? (
            <>
              <Select
                label="Business types"
                name="role"
                values={taxonomy.roles}
                selected={values.role}
              />
              <Select
                label="Regions"
                name="region"
                values={taxonomy.regions}
                selected={values.region}
              />
              <Select
                label="Tea specializations"
                name="specialization"
                values={taxonomy.teaTypes}
                selected={values.specialization}
              />
              <label className="grid gap-2 text-sm font-medium">
                <span>City or location</span>
                <input
                  name="location"
                  defaultValue={values.location}
                  maxLength={120}
                  className={input}
                  placeholder="e.g. Jorhat"
                />
              </label>
            </>
          ) : (
            <>
              <Select
                label="Tea types"
                name="type"
                values={taxonomy.teaTypes}
                selected={values.type}
              />
              <Select
                label="Grades"
                name="grade"
                values={taxonomy.grades}
                selected={values.grade}
              />
              <Select
                label="Origins"
                name="origin"
                values={taxonomy.regions}
                selected={values.origin}
              />
              <Select
                label="Supplier types"
                name="role"
                values={taxonomy.roles}
                selected={values.role}
              />
            </>
          )}
          <Select
            label="Processing methods"
            name="processing"
            values={taxonomy.processingMethods}
            selected={values.processing}
          />
          <label className="grid gap-2 text-sm font-medium">
            <span>Verification</span>
            <select
              name="verified"
              defaultValue={values.verified ?? ''}
              className={input}
            >
              <option value="">All suppliers</option>
              <option value="true">Business verified</option>
              <option value="false">Not verified</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm font-medium">
            <span>Sort by</span>
            <select
              name="sort"
              defaultValue={values.sort ?? 'name'}
              className={input}
            >
              <option value="name">Name</option>
              <option value="recent">Recently updated</option>
            </select>
          </label>
          <div className="flex items-end">
            <button type="submit" className={`${secondaryButton} w-full`}>
              Apply filters
            </button>
          </div>
        </div>
      </details>
    </form>
  );
}

export function ActiveFilters({
  query,
  path,
}: {
  query: URLSearchParams;
  path: string;
}) {
  const entries = [...query.entries()].filter(
    ([key, value]) => !['page', 'limit', 'sort'].includes(key) && value,
  );
  if (!entries.length) return null;
  return (
    <nav aria-label="Active filters" className="my-5 flex flex-wrap gap-2">
      {entries.map(([key, value]) => {
        const next = new URLSearchParams(query);
        next.delete(key);
        next.delete('page');
        return (
          <Link
            key={key}
            href={`${path}?${next}`}
            className={`inline-flex min-h-11 items-center gap-3 rounded-sm bg-sage px-3 py-2 text-sm break-all ${focus}`}
            aria-label={`Remove ${key}: ${value}`}
          >
            {key}: {value}
            <span aria-hidden="true">×</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function Pagination({
  page,
  pages,
  query,
  path,
}: {
  page: number;
  pages: number;
  query: URLSearchParams;
  path: string;
}) {
  const href = (nextPage: number) => {
    const next = new URLSearchParams(query);
    next.set('page', String(nextPage));
    return `${path}?${next}`;
  };
  return (
    <nav
      aria-label="Pagination"
      className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-forest/20 pt-6"
    >
      <span className="text-sm">
        Page {page} of {pages}
      </span>
      <div className="flex flex-wrap gap-3">
        {page > 1 && (
          <Link
            className={secondaryButton}
            href={href(Math.min(page - 1, pages))}
          >
            Previous
          </Link>
        )}
        {page < pages && (
          <Link className={secondaryButton} href={href(page + 1)}>
            Next
          </Link>
        )}
        {page > pages && (
          <Link className={secondaryButton} href={href(1)}>
            First page
          </Link>
        )}
      </div>
    </nav>
  );
}
