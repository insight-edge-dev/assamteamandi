'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { sourcePreviewPaths as paths } from '../../lib/preview-concepts';
import { MarketplaceIcon } from '../marketplace-ui';
import { OfficialNavigationLogo } from '../modern-trade/brand-lockup';
import styles from './source-exploration.module.css';

const links = [
  { href: paths.marketplace, label: 'Marketplace' },
  { href: paths.discovery + '?role=manufacturer', label: 'Manufacturers' },
  { href: paths.catalog, label: 'Tea catalog' },
  { href: '/rates', label: 'Wholesale rates' },
];

export function SourceNavigation({
  current = 'Marketplace',
}: {
  current?: 'Marketplace' | 'Manufacturers' | 'Tea catalog';
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(true);

  useEffect(() => {
    const breakpoint = window.matchMedia('(min-width: 58rem)');
    function onResize() {
      if (breakpoint.matches && dialog.current?.open) {
        returnFocus.current = false;
        dialog.current.close();
      }
    }
    breakpoint.addEventListener('change', onResize);
    return () => breakpoint.removeEventListener('change', onResize);
  }, []);

  return (
    <header className={styles.header} data-r5-header>
      <div className={styles.headerInner}>
        <Link
          className={styles.brand}
          href={paths.marketplace}
          aria-label="Assam Tea Mandi Marketplace"
        >
          <OfficialNavigationLogo />
        </Link>
        <nav aria-label="Main navigation" className={styles.nav}>
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={current === label ? 'page' : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className={styles.navActions}>
          <Link href="/account">Account</Link>
          <Link
            href="/studio"
            aria-label="Manufacturer Studio"
            className={styles.studio}
          >
            Studio <MarketplaceIcon name="arrow" />
          </Link>
        </div>
        <button
          type="button"
          ref={trigger}
          className={styles.menuTrigger}
          aria-haspopup="dialog"
          aria-controls="source-menu"
          onClick={() => {
            returnFocus.current = true;
            dialog.current?.showModal();
          }}
        >
          <MarketplaceIcon name="menu" /> Menu
        </button>
      </div>
      <dialog
        ref={dialog}
        id="source-menu"
        className={styles.menu}
        aria-labelledby="source-menu-label"
        onClose={() => {
          if (returnFocus.current) trigger.current?.focus();
        }}
      >
        <div className={styles.menuHead}>
          <h2 id="source-menu-label">Navigation</h2>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => dialog.current?.close()}
          >
            <MarketplaceIcon name="close" />
          </button>
        </div>
        <nav aria-label="Mobile navigation">
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={current === label ? 'page' : undefined}
              onNavigate={() => dialog.current?.close()}
            >
              {label}
              <MarketplaceIcon name="arrow" />
            </Link>
          ))}
          <Link href="/account" onNavigate={() => dialog.current?.close()}>
            Account
            <MarketplaceIcon name="arrow" />
          </Link>
          <Link
            href="/studio"
            className={styles.studio}
            onNavigate={() => dialog.current?.close()}
          >
            Manufacturer Studio
            <MarketplaceIcon name="arrow" />
          </Link>
        </nav>
      </dialog>
    </header>
  );
}
