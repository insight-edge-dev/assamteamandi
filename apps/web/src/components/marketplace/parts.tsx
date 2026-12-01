import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { PublicMedia } from '../../lib/api';
import { MarketplaceIcon } from '../marketplace-ui';
import { LeafBud } from './illustrations';
import styles from './marketplace.module.css';

export { styles as mk };

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter((word) => /\p{L}|\p{N}/u.test(word))
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
}

export function PageIntro({
  title,
  lede,
  children,
  art = false,
}: {
  title: string;
  lede?: ReactNode;
  children?: ReactNode;
  art?: boolean;
}) {
  return (
    <header className={styles.intro}>
      <div>
        <h1>{title}</h1>
        {lede && <p className={styles.lede}>{lede}</p>}
      </div>
      {children}
      {art && <LeafBud className={styles.introArt} />}
    </header>
  );
}

export function SectionHead({
  title,
  id,
  description,
  children,
}: {
  title: string;
  id?: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={styles.sectionHead}>
      <div>
        <h2 id={id}>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function ArrowLink({
  href,
  children,
  variant = 'secondary',
}: {
  href: string;
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'quiet';
}) {
  return (
    <Link href={href} className={styles[variant]}>
      {children} <MarketplaceIcon name="arrow" />
    </Link>
  );
}

const check = (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m3.5 8.5 3 3 6-7" />
  </svg>
);

export function DemoBadge({ label = 'Demo company' }: { label?: string }) {
  return (
    <span className={styles.badge} data-kind="demo">
      {label}
    </span>
  );
}

/** Verification shows only an explicit, current approval as verified. */
export function VerificationBadge({ verified }: { verified: boolean }) {
  return verified ? (
    <span className={styles.badge} data-kind="verified">
      {check}
      Business verified
    </span>
  ) : (
    <span className={styles.badge}>Business not verified</span>
  );
}

export function EmptyState({
  title,
  children,
  action,
  heading: Heading = 'h2',
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  heading?: 'h1' | 'h2';
}) {
  return (
    <div className={styles.empty} role="status">
      <LeafBud className={styles.emptyArt} />
      <Heading>{title}</Heading>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ListingSkeleton({ label }: { label: string }) {
  return (
    <section className={styles.frame} role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className={styles.stack}>
        <i className={styles.skeletonLine} style={{ width: '9rem' }} />
        <i
          className={styles.skeletonLine}
          style={{ width: 'min(28rem, 80%)', height: '3rem' }}
        />
        <i
          className={styles.skeletonLine}
          style={{ width: 'min(34rem, 90%)' }}
        />
        <div className={styles.skeletonGrid} style={{ marginTop: '1.5rem' }}>
          <i />
          <i />
          <i />
        </div>
      </div>
    </section>
  );
}

export function MediaGallery({ media }: { media: PublicMedia[] }) {
  const images = media.filter((asset) => asset.mimeType.startsWith('image/'));
  if (!images.length)
    return (
      <p className={styles.note}>
        Photography has not been supplied for this listing.
      </p>
    );
  return (
    <div className={styles.gallery}>
      {images.map((asset) => (
        <figure key={asset.id}>
          <Image
            src={asset.url}
            alt={asset.altText}
            width={asset.width ?? 480}
            height={asset.height ?? 360}
            unoptimized
            loading="lazy"
          />
          <figcaption>
            {asset.altText}
            {asset.credit && <small>{asset.credit}</small>}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function CapabilityList({ items }: { items: string[] }) {
  return (
    <ul className={styles.capabilities}>
      {items.map((item) => (
        <li key={item}>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 4c-8 0-14 4-14 10a5 5 0 0 0 5 5c6 0 10-6 9-15ZM4 21l9-9" />
          </svg>
          {item}
        </li>
      ))}
    </ul>
  );
}

/** A form field whose label is linked by id, keeping control names exact. */
export function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

export const indiaDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});
