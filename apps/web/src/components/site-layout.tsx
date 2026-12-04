import Link from 'next/link';
import { isProduction } from '../lib/api';
import { photoCredits } from '../lib/photo-credits';
import { previewEnabled } from '../lib/preview-concepts';
import ds from './ds/ds.module.css';
import styles from './ds/footer.module.css';
import { OfficialBrandLogo } from './modern-trade/brand-lockup';
import { Navigation } from './navigation';
import { focus } from './ui';

export function SiteHeader() {
  return (
    <>
      <a
        href="#main"
        className={`absolute top-3 left-4 z-40 -translate-y-[200%] rounded-lg bg-white px-4 py-3 font-semibold focus:translate-y-0 ${focus}`}
      >
        Skip to content
      </a>
      {!isProduction() && (
        <div data-marketplace-dev-notice className={styles.notice}>
          <p className={ds.container}>
            <span className={styles.noticeTag}>Preview</span>
            <span className={styles.noticeShort}>
              Local build. Demo listings are fictional.
            </span>
            <span className={styles.noticeLong}>
              Local development build. Demo listings are fictional and cannot be
              contacted; eligible suppliers use protected contact.
            </span>
          </p>
        </div>
      )}
      <Navigation allowPreviews={previewEnabled()} />
    </>
  );
}

const footerGroups = [
  {
    title: 'Discover',
    links: [
      { href: '/companies', label: 'Companies' },
      { href: '/teas', label: 'Tea catalog' },
      { href: '/rates', label: 'Wholesale rates' },
      { href: '/regions/assam', label: 'Assam regions' },
    ],
  },
  {
    title: 'Learn',
    links: [
      { href: '/learn', label: 'Knowledge Hub' },
      { href: '/categories/black', label: 'Black tea' },
      { href: '/categories/green', label: 'Green tea' },
    ],
  },
  {
    title: 'Your account',
    links: [
      { href: '/account', label: 'Buyer account', gated: true },
      { href: '/studio', label: 'Manufacturer Studio', gated: true },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.pathBand}>
        <svg
          className={styles.rows}
          viewBox="0 0 600 220"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {Array.from({ length: 9 }, (_, i) => (
            <path
              key={i}
              d={`M0 ${40 + i * 22}C150 ${18 + i * 22} 330 ${62 + i * 22} 600 ${34 + i * 22}`}
            />
          ))}
        </svg>
        <div className={`${ds.container} ${styles.paths}`}>
          <Link href="/teas" className={styles.path}>
            <span className={styles.pathKicker}>Buying tea</span>
            <span className={styles.pathTitle}>Browse the catalog</span>
            <span className={styles.pathText}>
              Compare grades, processing and districts. Contact options open
              after you sign in and verify your account.
            </span>
          </Link>
          <Link href="/studio" prefetch={false} className={styles.path}>
            <span className={styles.pathKicker}>Making or trading tea</span>
            <span className={styles.pathTitle}>Open Manufacturer Studio</span>
            <span className={styles.pathText}>
              Build a private profile and catalog. It goes public only after an
              administrator approves it.
            </span>
          </Link>
        </div>
      </div>
      <div className={`${ds.container} ${styles.top}`}>
        <div className={styles.brand}>
          <Link href="/" aria-label="Assam Tea Mandi home">
            <OfficialBrandLogo variant="reverse" decorative />
          </Link>
          <p>
            A meeting place for the tea industry. Discover businesses and their
            catalogs, then talk to suppliers directly.
          </p>
        </div>
        <nav aria-label="Footer navigation" className={styles.groups}>
          {footerGroups.map((group) => (
            <div key={group.title}>
              <h2>{group.title}</h2>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      {...('gated' in link ? { prefetch: false } : {})}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className={`${ds.container} ${styles.bottom}`}>
        <p>
          Listed prices are informational. Assam Tea Mandi has no cart, checkout
          or payments; trade takes place directly between buyers and suppliers.
        </p>
        <details className={styles.credits}>
          <summary>Photography credits</summary>
          <ul>
            {Object.values(photoCredits).map((photo) => (
              <li key={photo.source}>
                <a href={photo.source}>{photo.title}</a> by {photo.author},{' '}
                <a href={photo.licenseUrl}>{photo.license}</a>. Cropped and
                resized.
              </li>
            ))}
          </ul>
        </details>
      </div>
    </footer>
  );
}
