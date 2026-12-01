'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useTransition } from 'react';
import { sourcePreviewPaths } from '../../lib/preview-concepts';
import { MarketplaceIcon } from '../marketplace-ui';
import hero from './source-exploration.module.css';
import styles from './source-listings.module.css';

type Values = Record<string, string>;
export type Filter = {
  label: string;
  name: string;
  options: { slug: string; name: string }[];
  emptyLabel?: string;
};
type QueryField = { label: string; placeholder: string };
export type TextField = QueryField & { name: string };

function usePreviewGet(path: string) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function submit(
    event: FormEvent<HTMLFormElement>,
    beforeNavigate?: () => void,
  ) {
    event.preventDefault();
    if (pending) return;
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === 'string' && value.trim())
        query.set(key, value.trim());
    }
    beforeNavigate?.();
    startTransition(() => router.push(query.size ? path + '?' + query : path));
  }

  return { pending, submit };
}

export function SourceSearch({ published = false }: { published?: boolean }) {
  const path = published ? '/companies' : sourcePreviewPaths.discovery;
  const { pending, submit } = usePreviewGet(path);
  return (
    <form
      action={path}
      method="get"
      className={hero.heroSearch}
      role="search"
      aria-label="Find tea suppliers"
      onSubmit={submit}
    >
      <label className="sr-only" htmlFor="home-search">
        Company name
      </label>
      <MarketplaceIcon name="search" />
      <input
        type="search"
        id="home-search"
        name="q"
        maxLength={120}
        placeholder="Company name"
      />
      <button type="submit" disabled={pending}>
        {pending ? 'Searching…' : 'Find suppliers'}{' '}
        <MarketplaceIcon name="arrow" />
      </button>
      <span className="sr-only" role="status">
        {pending ? 'Finding matching suppliers.' : ''}
      </span>
    </form>
  );
}

/*
 * Labels use htmlFor rather than wrapping the control, so a select's
 * accessible name stays "Grade" instead of "Grade Any". The desktop panel,
 * mobile search and filter sheet each pass their own id prefix.
 */
function QueryInput({
  field,
  value,
  id,
}: {
  field: QueryField;
  value: string;
  id: string;
}) {
  return (
    <div className={styles.queryLabel}>
      <label htmlFor={id}>{field.label}</label>
      <span className={styles.queryField}>
        <MarketplaceIcon name="search" />
        <input
          id={id}
          name="q"
          type="search"
          maxLength={120}
          defaultValue={value}
          placeholder={field.placeholder}
        />
      </span>
    </div>
  );
}

function HiddenFields({ hidden }: { hidden: Values }) {
  return Object.entries(hidden).map(([name, value]) => (
    <input key={name} type="hidden" name={name} value={value} />
  ));
}

function FilterFields({
  queryField,
  filters,
  values,
  textFields,
  idPrefix,
}: {
  queryField: QueryField;
  filters: Filter[];
  values: Values;
  textFields: TextField[];
  idPrefix: string;
}) {
  return (
    <>
      <QueryInput
        field={queryField}
        value={values.q ?? ''}
        id={idPrefix + '-q'}
      />
      {textFields.map(({ name, label, placeholder }) => (
        <div key={name} className={styles.selectLabel}>
          <label htmlFor={idPrefix + '-' + name}>{label}</label>
          <input
            id={idPrefix + '-' + name}
            name={name}
            maxLength={120}
            defaultValue={values[name] ?? ''}
            placeholder={placeholder}
            className={styles.textInput}
          />
        </div>
      ))}
      {filters.map(({ label, name, options, emptyLabel = 'Any' }) => (
        <div key={name} className={styles.selectLabel}>
          <label htmlFor={idPrefix + '-' + name}>{label}</label>
          <select
            id={idPrefix + '-' + name}
            name={name}
            defaultValue={values[name] ?? ''}
          >
            <option value="">{emptyLabel}</option>
            {options.map(({ slug, name }) => (
              <option value={slug} key={slug}>
                {name}
              </option>
            ))}
          </select>
        </div>
      ))}
    </>
  );
}

export function FilterControls({
  path,
  queryField,
  filters,
  values,
  hidden = {},
  textFields = [],
}: {
  path: string;
  queryField: QueryField;
  filters: Filter[];
  values: Values;
  hidden?: Values;
  textFields?: TextField[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { pending, submit } = usePreviewGet(path);
  const selectedCount = [...filters, ...textFields].filter(
    ({ name }) => values[name],
  ).length;

  useEffect(() => {
    const breakpoint = window.matchMedia('(min-width: 58rem)');
    function closeOnDesktop() {
      if (breakpoint.matches) dialog.current?.close();
    }
    breakpoint.addEventListener('change', closeOnDesktop);
    return () => breakpoint.removeEventListener('change', closeOnDesktop);
  }, []);

  return (
    <div
      className={styles.filterControls}
      data-filter-pending={pending || undefined}
    >
      <form
        action={path}
        method="get"
        onSubmit={submit}
        className={styles.desktopFilters}
        aria-label="Filter results"
      >
        <p>Refine results</p>
        <HiddenFields hidden={hidden} />
        <FilterFields
          idPrefix={'panel'}
          queryField={queryField}
          filters={filters}
          values={values}
          textFields={textFields}
        />
        <button type="submit" disabled={pending} className={styles.primary}>
          {pending ? 'Applying…' : 'Apply filters'}{' '}
          <MarketplaceIcon name="arrow" />
        </button>
      </form>
      <div className={styles.mobileControls}>
        <form
          action={path}
          method="get"
          onSubmit={submit}
          role="search"
          aria-label="Search listings"
        >
          <HiddenFields hidden={hidden} />
          {[...filters, ...textFields].map(({ name }) =>
            values[name] ? (
              <input
                key={name}
                type="hidden"
                name={name}
                value={values[name]}
              />
            ) : null,
          )}
          <QueryInput field={queryField} value={values.q ?? ''} id="quick-q" />
          <button type="submit" disabled={pending} className={styles.primary}>
            {pending ? 'Searching…' : 'Search'}
          </button>
        </form>
        <button
          ref={trigger}
          type="button"
          className={styles.filterTrigger}
          aria-haspopup="dialog"
          aria-controls="source-filters"
          onClick={() => dialog.current?.showModal()}
        >
          Filters {selectedCount > 0 && <span>{selectedCount}</span>}
        </button>
      </div>
      <span className="sr-only" role="status">
        {pending ? 'Updating results.' : ''}
      </span>
      <dialog
        ref={dialog}
        id="source-filters"
        className={styles.sheet}
        aria-labelledby="source-filter-title"
        onClose={() => {
          dialog.current?.querySelector('form')?.reset();
          if (trigger.current?.getClientRects().length) trigger.current.focus();
        }}
      >
        <div className={styles.sheetHeading}>
          <h2 id="source-filter-title">Filters</h2>
          <button
            type="button"
            aria-label="Close filters"
            className={styles.close}
            onClick={() => dialog.current?.close()}
          >
            <MarketplaceIcon name="close" />
          </button>
        </div>
        <form
          action={path}
          method="get"
          onSubmit={(event) => submit(event, () => dialog.current?.close())}
        >
          <div className={styles.sheetFields}>
            <HiddenFields hidden={hidden} />
            <FilterFields
              idPrefix={'sheet'}
              queryField={queryField}
              filters={filters}
              values={values}
              textFields={textFields}
            />
          </div>
          <div className={styles.sheetActions}>
            <Link
              href={path}
              onNavigate={() => dialog.current?.close()}
              className={styles.secondary}
            >
              Clear all
            </Link>
            <button type="submit" className={styles.primary} disabled={pending}>
              Apply filters <MarketplaceIcon name="arrow" />
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
