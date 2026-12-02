'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowSquareOut,
  CaretRight,
  List,
  SignOut,
  Storefront,
  UserCircle,
  X,
} from '@phosphor-icons/react/ssr';
import type { components } from '@assam/contracts';
import { accountRequest } from '../../lib/account-api';
import { Glyph, type GlyphName } from '../ds/icons';
import { StatusBadge } from '../ds/status';
import styles from './studio.module.css';

type Draft = components['schemas']['OrganizationDraftDto'];
type NavItem = {
  href: string;
  label: string;
  glyph: GlyphName;
  exact?: boolean;
};

const ID = /^\/studio\/([0-9a-f-]{36})(?:\/|$)/;

function sections(id: string): { title: string; items: NavItem[] }[] {
  const base = `/studio/${id}`;
  return [
    {
      title: 'Workspace',
      items: [
        { href: `${base}/overview`, label: 'Overview', glyph: 'overview' },
      ],
    },
    {
      title: 'Business',
      items: [
        {
          href: base,
          label: 'Business profile',
          glyph: 'profile',
          exact: true,
        },
        {
          href: `${base}/specializations`,
          label: 'Specializations',
          glyph: 'specializations',
        },
        {
          href: `${base}/contacts`,
          label: 'Contact methods',
          glyph: 'contacts',
        },
        {
          href: `${base}/revision`,
          label: 'Profile changes',
          glyph: 'revision',
        },
      ],
    },
    {
      title: 'Catalog',
      items: [
        { href: `${base}/teas`, label: 'Tea catalog', glyph: 'teas' },
        { href: `${base}/media`, label: 'Media and brochures', glyph: 'media' },
        { href: `${base}/rates`, label: 'Wholesale rates', glyph: 'rates' },
      ],
    },
    {
      title: 'Trust',
      items: [
        {
          href: `${base}/evidence`,
          label: 'Evidence and verification',
          glyph: 'evidence',
        },
      ],
    },
  ];
}

function isActive(path: string, item: NavItem) {
  return item.exact
    ? path === item.href
    : path === item.href || path.startsWith(`${item.href}/`);
}

function Brand() {
  return (
    <Link
      href="/studio"
      className={styles.brand}
      aria-label="Manufacturer Studio home"
    >
      <Image
        src="/brand/assam-tea-mandi/reverse.png"
        alt="Assam Tea Mandi"
        width={404}
        height={214}
        priority
        sizes="8.5rem"
        className={styles.logo}
      />
      <span className={styles.product}>Manufacturer Studio</span>
    </Link>
  );
}

function Navigation({
  path,
  id,
  draft,
  onNavigate,
  onSignOut,
  signingOut,
}: {
  path: string;
  id: string | null;
  draft: Draft | null;
  onNavigate?: () => void;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  return (
    <div className={styles.navInner}>
      {id ? (
        <>
          <div className={styles.business}>
            <span className={styles.businessLabel}>Business</span>
            <strong className={styles.businessName}>
              {draft?.publicName ?? 'Loading business…'}
            </strong>
            {draft && (
              <StatusBadge
                status={draft.status}
                prefix="Publication:"
                label={draft.status === 'APPROVED' ? 'Published' : undefined}
              />
            )}
          </div>
          <nav aria-label="Studio sections" className={styles.nav}>
            {sections(id).map((section) => (
              <div key={section.title} className={styles.navGroup}>
                <p className={styles.navTitle}>{section.title}</p>
                <ul>
                  {section.items.map((item) => {
                    const active = isActive(path, item);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? 'page' : undefined}
                          className={styles.navLink}
                          onClick={onNavigate}
                        >
                          <Glyph name={item.glyph} active={active} />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </>
      ) : (
        <nav aria-label="Studio sections" className={styles.nav}>
          <div className={styles.navGroup}>
            <p className={styles.navTitle}>Workspace</p>
            <ul>
              <li>
                <Link
                  href="/studio"
                  aria-current={path === '/studio' ? 'page' : undefined}
                  className={styles.navLink}
                  onClick={onNavigate}
                >
                  <Glyph name="applications" active={path === '/studio'} />
                  <span>Your businesses</span>
                </Link>
              </li>
            </ul>
          </div>
        </nav>
      )}
      <div className={styles.navFoot}>
        {id && draft?.status === 'APPROVED' && (
          <a href={`/companies/${draft.slug}`} className={styles.footLink}>
            <ArrowSquareOut size={18} aria-hidden="true" />
            View public profile
          </a>
        )}
        <Link
          href="/companies"
          className={styles.footLink}
          onClick={onNavigate}
        >
          <Storefront size={18} aria-hidden="true" />
          Back to the marketplace
        </Link>
        <Link href="/account" className={styles.footLink} onClick={onNavigate}>
          <UserCircle size={18} aria-hidden="true" />
          Your account
        </Link>
        <button
          type="button"
          onClick={onSignOut}
          disabled={signingOut}
          className={styles.footLink}
        >
          <SignOut size={18} aria-hidden="true" />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </div>
  );
}

const pageNames: [RegExp, string][] = [
  [/\/overview$/, 'Overview'],
  [/\/specializations$/, 'Specializations'],
  [/\/contacts$/, 'Contact methods'],
  [/\/revision$/, 'Profile changes'],
  [/\/teas$/, 'Tea catalog'],
  [/\/media$/, 'Media and brochures'],
  [/\/rates$/, 'Wholesale rates'],
  [/\/evidence$/, 'Evidence and verification'],
];

/** Operational workspace for manufacturers: sidebar, top bar and mobile drawer. */
export function StudioShell({
  preview,
  children,
}: {
  preview: boolean;
  children: ReactNode;
}) {
  const path = usePathname() ?? '/studio';
  const router = useRouter();
  const id = ID.exec(path)?.[1] ?? null;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    if (!id) return;
    accountRequest<Draft>(`/studio/organizations/${id}`)
      .then((value) => active && setDraft(value))
      .catch(() => active && setDraft(null));
    return () => {
      active = false;
    };
  }, [id, path]);

  async function signOut() {
    setSigningOut(true);
    try {
      await accountRequest('/auth/logout', 'POST', {});
      router.replace('/login');
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  }

  const page = id
    ? (pageNames.find(([re]) => re.test(path))?.[1] ?? 'Business profile')
    : 'Your businesses';
  const closeDrawer = () => drawer.current?.close();
  const nav = (inDrawer: boolean) => (
    <Navigation
      path={path}
      id={id}
      draft={id ? draft : null}
      onNavigate={inDrawer ? closeDrawer : undefined}
      onSignOut={signOut}
      signingOut={signingOut}
    />
  );

  return (
    <div className={styles.shell}>
      <a href="#studio-content" className={styles.skip}>
        Skip to content
      </a>
      <aside className={styles.sidebar} aria-label="Manufacturer Studio">
        <Brand />
        {nav(false)}
      </aside>

      <div className={styles.mobileBar}>
        <Brand />
        <button
          type="button"
          className={styles.menuButton}
          aria-haspopup="dialog"
          onClick={() => drawer.current?.showModal()}
        >
          <List size={20} aria-hidden="true" /> Menu
        </button>
      </div>
      <dialog
        ref={drawer}
        className={styles.drawer}
        aria-label="Studio navigation"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDrawer();
        }}
      >
        <div className={styles.drawerPanel}>
          <div className={styles.drawerHead}>
            <Brand />
            <button
              type="button"
              className={styles.closeButton}
              onClick={closeDrawer}
              autoFocus
              aria-label="Close navigation"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          {nav(true)}
        </div>
      </dialog>

      <div className={styles.work}>
        <header className={styles.topbar}>
          <nav aria-label="Breadcrumb">
            <ol className={styles.crumbs}>
              <li>
                <Link href="/studio">Studio</Link>
              </li>
              {id && (
                <>
                  <li aria-hidden="true">
                    <CaretRight size={12} />
                  </li>
                  <li className={styles.crumbBusiness}>
                    <Link href={`/studio/${id}/overview`}>
                      {draft?.publicName ?? 'Business'}
                    </Link>
                  </li>
                </>
              )}
              <li aria-hidden="true">
                <CaretRight size={12} />
              </li>
              <li aria-current="page">{page}</li>
            </ol>
          </nav>
          {preview && (
            <span className={styles.preview}>
              Local preview · test data only
            </span>
          )}
        </header>
        <div id="studio-content" tabIndex={-1} className={styles.content}>
          {children}
        </div>
      </div>
    </div>
  );
}
