import Image from 'next/image';
import Link from 'next/link';
import type { ComponentType } from 'react';
import {
  BookOpenText,
  Buildings,
  CaretDown,
  CaretRight,
  ChartLineUp,
  ClipboardText,
  ClockCounterClockwise,
  Coins,
  GearSix,
  ImagesSquare,
  Leaf,
  PencilLine,
  SealCheck,
  SignOut,
  SquaresFour,
  UserMinus,
  UsersThree,
} from '@phosphor-icons/react/ssr';
import type { IconProps } from '@phosphor-icons/react';
import type { AdminIdentity } from '../lib/admin-session';
import { logout } from '../app/dashboard/actions';
import styles from './admin-shell.module.css';

const sections = {
  dashboard: 'Dashboard',
  applications: 'Manufacturer applications',
  companies: 'Manufacturers',
  changes: 'Company changes',
  'media-reviews': 'Media review',
  'product-reviews': 'Product review',
  'rate-reviews': 'Rate Reviews',
  knowledge: 'Knowledge Hub',
  'reference-rates': 'Wholesale reference rates',
  verifications: 'Business verification',
  'account-deletions': 'Account deletions',
} as const;
type Section = keyof typeof sections;

const icons: Record<Section, ComponentType<IconProps>> = {
  dashboard: SquaresFour,
  applications: ClipboardText,
  companies: Buildings,
  changes: PencilLine,
  'media-reviews': ImagesSquare,
  'product-reviews': Leaf,
  'rate-reviews': Coins,
  knowledge: BookOpenText,
  'reference-rates': ChartLineUp,
  verifications: SealCheck,
  'account-deletions': UserMinus,
};

const groups: { title: string; items: Section[] }[] = [
  { title: 'Overview', items: ['dashboard'] },
  {
    title: 'Review queues',
    items: [
      'applications',
      'changes',
      'product-reviews',
      'media-reviews',
      'rate-reviews',
      'verifications',
      'account-deletions',
    ],
  },
  {
    title: 'Directory and content',
    items: ['companies', 'knowledge', 'reference-rates'],
  },
];

/** Planned modules, shown disabled so nobody mistakes them for live powers. */
const futureModules: { name: string; Icon: ComponentType<IconProps> }[] = [
  { name: 'Users', Icon: UsersThree },
  { name: 'Audit Logs', Icon: ClockCounterClockwise },
  { name: 'Settings', Icon: GearSix },
];

function Navigation({ section }: { section: Section }) {
  return (
    <nav aria-label="Admin sections" className={styles.nav}>
      {groups.map((group) => (
        <div key={group.title} className={styles.group}>
          <p className={styles.groupTitle}>{group.title}</p>
          <ul>
            {group.items.map((item) => {
              const Icon = icons[item];
              const active = section === item;
              return (
                <li key={item}>
                  <Link
                    aria-current={active ? 'page' : undefined}
                    href={
                      item === 'changes' ? '/changes/revisions' : `/${item}`
                    }
                    className={styles.link}
                  >
                    <Icon
                      size={20}
                      weight={active ? 'fill' : 'regular'}
                      aria-hidden="true"
                    />
                    <span>{sections[item]}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className={styles.group}>
        <p className={styles.groupTitle}>Later milestones</p>
        <ul>
          {futureModules.map(({ name, Icon }) => (
            <li key={name}>
              <span
                aria-disabled="true"
                className={styles.disabled}
                title="Available in a later milestone"
              >
                <Icon size={20} aria-hidden="true" />
                <span>
                  {name} <span className="sr-only">unavailable</span>
                </span>
                <span className={styles.later} aria-hidden="true">
                  Later
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}

function Brand() {
  return (
    <Link
      href="/dashboard"
      className={styles.brand}
      aria-label="Operations dashboard"
    >
      <Image
        src="/brand/assam-tea-mandi/reverse.png"
        alt="Assam Tea Mandi"
        width={404}
        height={214}
        priority
        className={styles.logo}
      />
      <span className={styles.product}>Operations</span>
    </Link>
  );
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();
}

export function AdminShell({
  admin,
  children,
  section = 'dashboard',
}: {
  admin: AdminIdentity;
  children: React.ReactNode;
  section?: Section;
}) {
  return (
    <div className={styles.shell}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <aside className={styles.sidebar} aria-label="Operations">
        <Brand />
        <Navigation section={section} />
        <p className={styles.foot}>Private administration · audited access</p>
      </aside>
      <div className={styles.work}>
        <header className={styles.topbar}>
          <div className={styles.mobileBrand}>
            <Brand />
          </div>
          <nav aria-label="Breadcrumb" className={styles.crumbs}>
            <span>Operations</span>
            <CaretRight size={12} aria-hidden="true" />
            <span aria-current="page">{sections[section]}</span>
          </nav>
          <div className={styles.identity}>
            <span className={styles.avatar} aria-hidden="true">
              {initials(admin.fullName)}
            </span>
            <span className={styles.name}>{admin.fullName}</span>
            <form action={logout}>
              <button className={styles.signOut}>
                <SignOut size={16} aria-hidden="true" />
                Sign out
              </button>
            </form>
          </div>
          <details className={styles.mobileNav}>
            <summary>
              Sections
              <CaretDown size={16} aria-hidden="true" />
            </summary>
            <div className={styles.mobilePanel}>
              <Navigation section={section} />
            </div>
          </details>
        </header>
        <main id="main" className={styles.main}>
          {children}
        </main>
      </div>
    </div>
  );
}
