'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { previewConcept } from '../lib/preview-concepts';
import { ConceptNavigation } from './concept-preview/concept-navigation';
import {
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  CaretRight,
  List,
  MagnifyingGlass,
  X,
} from '@phosphor-icons/react/ssr';
import ds from './ds/ds.module.css';
import styles from './ds/header.module.css';
import { OfficialNavigationLogo } from './modern-trade/brand-lockup';

// Account and Studio links use prefetch={false}: rendering those routes checks
// the session, and speculative prefetches would spend the auth rate limit.
const discoveryLinks = [
  { href: '/companies', label: 'Companies' },
  { href: '/teas', label: 'Teas' },
  { href: '/rates', label: 'Wholesale rates' },
  { href: '/learn', label: 'Knowledge Hub' },
  { href: '/regions/assam', label: 'Regions' },
];

function isCurrent(path: string, href: string) {
  if (href === '/teas') {
    return path.startsWith('/teas') || path.includes('/teas/');
  }
  if (href === '/companies') {
    return path.startsWith('/companies') && !path.includes('/teas/');
  }
  if (href === '/account') {
    return (
      path.startsWith('/account') || path === '/login' || path === '/register'
    );
  }
  if (href === '/regions/assam') return path.startsWith('/regions');
  return path === href || path.startsWith(href + '/');
}

function Wordmark() {
  return (
    <Link href="/" aria-label="Assam Tea Mandi home" className={styles.brand}>
      <OfficialNavigationLogo />
    </Link>
  );
}

function SearchLink({
  className,
  onClick,
  children,
}: {
  className: string | undefined;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  children: ReactNode;
}) {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- Native fragment navigation focuses the search input.
    <a href="/#home-search" onClick={onClick} className={className}>
      {children}
    </a>
  );
}

function MobileMenu({ path }: { path: string }) {
  const details = useRef<HTMLDetailsElement>(null);
  const toggle = useRef<HTMLElement>(null);

  function dismiss() {
    if (details.current) details.current.open = false;
    toggle.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDetailsElement>) {
    if (event.key !== 'Escape' || !event.currentTarget.open) return;
    event.preventDefault();
    dismiss();
  }

  function closeForSearch(event: MouseEvent<HTMLAnchorElement>) {
    if (
      details.current &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey
    ) {
      details.current.open = false;
    }
  }

  return (
    <div className={styles.mobile}>
      <SearchLink className={styles.iconButton} onClick={closeForSearch}>
        <MagnifyingGlass size={20} aria-hidden="true" />
        <span className="sr-only">Search</span>
      </SearchLink>
      <details ref={details} onKeyDown={onKeyDown} className={styles.menu}>
        <summary ref={toggle}>
          <List size={18} aria-hidden="true" className={styles.openIcon} />
          <X size={18} aria-hidden="true" className={styles.closeIcon} />
          Menu
        </summary>
        <div className={styles.panel}>
          <nav aria-label="Main navigation" className={ds.container}>
            <form
              action="/companies"
              role="search"
              className={styles.panelSearch}
            >
              <MagnifyingGlass size={18} aria-hidden="true" />
              <label htmlFor="menu-search" className="sr-only">
                Search suppliers by company name
              </label>
              <input
                id="menu-search"
                name="q"
                type="search"
                maxLength={120}
                placeholder="Search suppliers"
              />
            </form>
            <ul>
              {discoveryLinks.map(({ href, label }) => (
                <li key={href}>
                  <Link
                    href={href}
                    onNavigate={path === href ? dismiss : undefined}
                    aria-current={isCurrent(path, href) ? 'page' : undefined}
                  >
                    {label}
                    <CaretRight size={16} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            <div className={styles.panelFoot}>
              <Link
                href="/account"
                prefetch={false}
                className={`${ds.btn} ${ds.secondary}`}
              >
                Account
              </Link>
              <Link
                href="/studio"
                prefetch={false}
                className={`${ds.btn} ${ds.primary}`}
              >
                Manufacturer Studio
              </Link>
            </div>
          </nav>
        </div>
      </details>
    </div>
  );
}

function MarketplaceHeader({ path }: { path: string }) {
  return (
    <header className={styles.header}>
      <div className={`${ds.container} ${styles.bar}`}>
        <Wordmark />
        <nav aria-label="Main navigation" className={styles.nav}>
          <ul className={styles.links}>
            {discoveryLinks.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isCurrent(path, href) ? 'page' : undefined}
                  className={styles.link}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <SearchLink className={styles.search}>
              <MagnifyingGlass size={16} aria-hidden="true" />
              <span className={styles.searchLabel}>
                Search suppliers or teas
              </span>
              <span className="sr-only">Search</span>
            </SearchLink>
            <Link
              href="/account"
              prefetch={false}
              aria-current={isCurrent(path, '/account') ? 'page' : undefined}
              className={styles.link}
            >
              Account
            </Link>
            <Link href="/studio" prefetch={false} className={styles.studio}>
              Manufacturer Studio
            </Link>
          </div>
        </nav>
        <MobileMenu key={path} path={path} />
      </div>
    </header>
  );
}

export function Navigation({
  allowPreviews = false,
}: {
  allowPreviews?: boolean;
}) {
  const path = usePathname();
  const concept = allowPreviews ? previewConcept(path) : null;
  if (concept) {
    return (
      <ConceptNavigation
        key={concept}
        concept={concept}
        links={discoveryLinks}
      />
    );
  }
  return <MarketplaceHeader path={path} />;
}
