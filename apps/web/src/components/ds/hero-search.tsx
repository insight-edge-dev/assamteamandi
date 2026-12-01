'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition, type FormEvent } from 'react';
import { ArrowRight, MagnifyingGlass } from '@phosphor-icons/react/ssr';
import styles from './home.module.css';

const scopes = [
  {
    value: 'suppliers',
    label: 'Suppliers',
    path: '/companies',
    field: 'Company name',
    placeholder: 'Company name',
  },
  {
    value: 'teas',
    label: 'Teas',
    path: '/teas',
    field: 'Tea or supplier name',
    placeholder: 'Tea, grade or supplier',
  },
] as const;

/** Homepage search: one card with scope tabs. Works as a plain GET form without JavaScript. */
export function HeroSearch() {
  const router = useRouter();
  const [scope, setScope] = useState<(typeof scopes)[number]>(scopes[0]);
  const [pending, startTransition] = useTransition();

  // The header Search link targets /#home-search; fragment navigation alone does not focus inputs.
  useEffect(() => {
    function focusFromHash() {
      if (window.location.hash === '#home-search')
        document.getElementById('home-search')?.focus();
    }
    focusFromHash();
    window.addEventListener('hashchange', focusFromHash);
    return () => window.removeEventListener('hashchange', focusFromHash);
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    startTransition(() =>
      router.push(q ? `${scope.path}?q=${encodeURIComponent(q)}` : scope.path),
    );
  }

  return (
    <form
      action={scope.path}
      method="get"
      role="search"
      aria-label="Search the marketplace"
      onSubmit={submit}
      className={styles.search}
    >
      <fieldset className={styles.scope}>
        <legend className="sr-only">Search in</legend>
        {scopes.map((item) => (
          <label key={item.value}>
            <input
              type="radio"
              name="scope"
              value={item.value}
              checked={scope.value === item.value}
              onChange={() => setScope(item)}
            />
            <span>{item.label}</span>
          </label>
        ))}
      </fieldset>
      <div className={styles.searchRow}>
        <label htmlFor="home-search" className="sr-only">
          {scope.field}
        </label>
        <MagnifyingGlass size={20} aria-hidden="true" />
        <input
          id="home-search"
          name="q"
          type="search"
          maxLength={120}
          autoComplete="off"
          placeholder={scope.placeholder}
        />
        <button type="submit" disabled={pending}>
          <span>{pending ? 'Searching…' : 'Search'}</span>
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
      <span className="sr-only" role="status">
        {pending ? 'Opening matching results.' : ''}
      </span>
    </form>
  );
}
