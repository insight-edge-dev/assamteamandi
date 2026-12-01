'use client';

import { useRouter } from 'next/navigation';
import { useTransition, type FormEvent } from 'react';
import {
  MarketplaceButton,
  MarketplaceIcon,
  SearchField,
} from './marketplace-ui';

export function ManufacturerSearch({
  compact = false,
  className = compact ? '' : 'mt-7 max-w-[37rem] sm:mt-8',
}: {
  className?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const value = new FormData(event.currentTarget).get('q');
    if (typeof value !== 'string') return;
    const query = new URLSearchParams({ q: value.trim() ? value : '' });
    startTransition(() => router.push(`/companies?${query}`));
  }

  return (
    <form
      action="/companies"
      method="get"
      onSubmit={submit}
      role="search"
      aria-label="Find tea companies"
      className={className}
    >
      {compact ? (
        <div data-search-controls>
          <label className="sr-only" htmlFor="home-search">
            Company name
          </label>
          <div data-search-input>
            <MarketplaceIcon name="search" />
            <input
              id="home-search"
              name="q"
              type="search"
              placeholder="Company name"
              maxLength={120}
            />
          </div>
          <button type="submit" disabled={pending}>
            {pending ? 'Searching…' : 'Search'}
            <MarketplaceIcon name="arrow" />
          </button>
        </div>
      ) : (
        <div className="grid items-end gap-3 min-[480px]:grid-cols-[minmax(0,1fr)_auto]">
          <SearchField
            id="home-search"
            name="q"
            label="Company name"
            placeholder="Search by company name"
            maxLength={120}
          />
          <MarketplaceButton
            type="submit"
            disabled={pending}
            className="min-w-[10.5rem]"
          >
            {pending ? 'Searching…' : 'Find companies'}
            <MarketplaceIcon name="arrow" />
          </MarketplaceButton>
        </div>
      )}
      <span role="status" className="sr-only">
        {pending ? 'Finding matching companies.' : ''}
      </span>
    </form>
  );
}
