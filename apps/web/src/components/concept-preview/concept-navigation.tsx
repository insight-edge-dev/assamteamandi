'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import type { PreviewConcept } from '../../lib/preview-concepts';
import { OfficialNavigationLogo } from '../modern-trade/brand-lockup';
import {
  focusDark,
  focusLight,
  marketplaceContainer,
  MarketplaceIcon,
} from '../marketplace-ui';
import styles from './concept-navigation.module.css';

type DiscoveryLink = { href: string; label: string };

export function ConceptNavigation({
  concept,
  links,
}: {
  concept: PreviewConcept;
  links: DiscoveryLink[];
}) {
  const trade = concept === 'tea-trade';
  const modern = concept === 'modern-trade';
  const reset =
    concept === 'assam-marketplace' || concept === 'tea-trade-workspace';
  const official = modern || reset;
  const outline = trade ? focusDark : focusLight;
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(true);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) dismiss(false);
    }
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  function dismiss(returnToTrigger: boolean) {
    restoreFocus.current = returnToTrigger;
    dialog.current?.close();
  }

  const action = `items-center gap-2 rounded-sm text-sm font-semibold underline-offset-4 hover:underline ${outline}`;
  const headerAction = `inline-flex min-h-target ${action}`;
  const inverseRule = trade ? 'border-inverse-rule' : 'border-forest/25';
  const wordmark = `inline-flex min-h-target items-center gap-1 whitespace-nowrap rounded-sm font-display text-[clamp(1.2rem,5vw,1.85rem)] leading-none font-[550] tracking-[-0.04em] ${outline}`;

  return (
    <header
      data-concept-header
      data-modern-header={modern || undefined}
      data-reset-header={reset ? concept : undefined}
      className={
        modern
          ? styles.modernHeader
          : trade
            ? 'bg-inverse text-inverse-ink'
            : 'border-b border-forest/20 bg-surface text-ink'
      }
    >
      <div
        className={`${marketplaceContainer} flex min-h-16 items-center justify-between gap-4 lg:min-h-19 lg:gap-5 xl:gap-10`}
      >
        <Link href="/" aria-label="Assam Tea Mandi home" className={wordmark}>
          {official ? (
            <OfficialNavigationLogo />
          ) : (
            <>
              <span>Assam Tea</span>
              <span className={trade ? 'text-honey' : 'text-ink'}>Mandi</span>
            </>
          )}
        </Link>
        <nav
          aria-label="Main navigation"
          className="hidden flex-1 items-center justify-between gap-4 lg:flex"
        >
          <ul className="flex items-center gap-3 xl:gap-6">
            {links.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  className={`${headerAction} whitespace-nowrap`}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
          <div
            className={`flex items-center gap-3 border-l ps-3 xl:gap-5 xl:ps-5 ${inverseRule}`}
          >
            <a href="#home-search" className={headerAction}>
              <MarketplaceIcon name="search" />
              Search
            </a>
            <Link href="/account" className={headerAction}>
              Account
            </Link>
            <Link
              href="/studio"
              aria-label="Manufacturer Studio"
              className={`${headerAction} whitespace-nowrap border px-3 ${inverseRule}`}
            >
              <span>
                <span className="hidden xl:inline">Manufacturer </span>Studio
              </span>
            </Link>
          </div>
        </nav>
        <button
          ref={trigger}
          type="button"
          aria-haspopup="dialog"
          aria-controls="concept-menu"
          className={`${headerAction} border px-3 lg:hidden ${inverseRule}`}
          onClick={() => {
            if (!dialog.current) return;
            restoreFocus.current = true;
            dialog.current.toggleAttribute(
              'data-stable-gutter',
              window.innerWidth > document.documentElement.clientWidth,
            );
            dialog.current.showModal();
          }}
        >
          <MarketplaceIcon name="menu" />
          Menu
        </button>
      </div>
      <dialog
        id="concept-menu"
        ref={dialog}
        aria-labelledby="concept-menu-title"
        className={`${styles.drawer} ${modern ? styles.modernDrawer : trade ? 'bg-inverse text-inverse-ink' : 'bg-surface text-ink'}`}
        onClose={() => {
          if (restoreFocus.current) trigger.current?.focus();
        }}
      >
        <div
          className={`flex min-h-18 items-center justify-between gap-3 border-b ${inverseRule}`}
        >
          <p
            id="concept-menu-title"
            className="font-display text-xl font-medium"
          >
            Marketplace menu
          </p>
          <button
            type="button"
            className={`${headerAction} justify-center border px-3 ${inverseRule}`}
            onClick={() => dismiss(true)}
          >
            <MarketplaceIcon name="close" />
            Close
          </button>
        </div>
        <nav aria-label="Main navigation" className="pt-3">
          <a
            href="#home-search"
            className={`${action} flex min-h-12 border-b ${inverseRule}`}
            onClick={(event) => {
              if (
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              )
                return;
              event.preventDefault();
              dismiss(false);
              const field = document.getElementById('home-search');
              field?.focus();
              window.location.hash = 'home-search';
            }}
          >
            <MarketplaceIcon name="search" />
            Search companies
          </a>
          <ul>
            {(official
              ? links
              : [
                  ...links,
                  { href: '/account', label: 'Account' },
                  { href: '/studio', label: 'Manufacturer Studio' },
                ]
            ).map(({ href, label }) => (
              <li key={href} className={`border-b ${inverseRule}`}>
                <Link
                  href={href}
                  onNavigate={() => dismiss(false)}
                  className={`${action} flex min-h-12 justify-between`}
                >
                  {label}
                  <MarketplaceIcon name="arrow" />
                </Link>
              </li>
            ))}
          </ul>
          {official && (
            <div className={styles.drawerActions}>
              <Link
                href="/account"
                onNavigate={() => dismiss(false)}
                className={headerAction}
              >
                Buyer account <MarketplaceIcon name="arrow" />
              </Link>
              <Link
                href="/studio"
                onNavigate={() => dismiss(false)}
                className={headerAction}
              >
                Manufacturer Studio <MarketplaceIcon name="arrow" />
              </Link>
            </div>
          )}
        </nav>
      </dialog>
    </header>
  );
}
