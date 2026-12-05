import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ImageSquare } from '@phosphor-icons/react/ssr';
import type { PublicMedia } from '../../lib/api';
import { LeafBud } from '../marketplace/illustrations';
import styles from './detail.module.css';

export { styles as dt };

export function Crumbs({
  items,
}: {
  items: { label: string; href?: string }[];
}) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className={styles.crumbs}>
        {items.map((item, index) => (
          <li
            key={`${item.label}-${index}`}
            className="flex items-center gap-1.5"
          >
            {index > 0 && <span aria-hidden="true">/</span>}
            {item.href ? (
              <Link href={item.href}>{item.label}</Link>
            ) : (
              <span aria-current="page" title={item.label}>
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function EmptyBlock({
  title,
  children,
  actions,
  heading: Heading = 'h2',
  role = 'status',
  art,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  heading?: 'h1' | 'h2';
  role?: 'status' | 'alert';
  /** S78 M2 editorial state illustration (public/images/s78/state/). */
  art?: 'no-published-articles' | 'no-current-rates';
}) {
  return (
    <div className={styles.empty} role={role}>
      {art ? (
        // eslint-disable-next-line @next/next/no-img-element -- static 320 px illustration
        <img
          className={styles.emptyArtImage}
          src={`/images/s78/state/state-${art}-320.webp`}
          alt=""
          width={320}
          height={320}
          loading="lazy"
        />
      ) : (
        <LeafBud className={styles.emptyArt} />
      )}
      <div className="grid gap-2">
        <Heading>{title}</Heading>
        {children && <p>{children}</p>}
        {actions && <div className={styles.emptyActions}>{actions}</div>}
      </div>
    </div>
  );
}

/** Published images only; a truthful note when none were supplied. */
export function Gallery({ media }: { media: PublicMedia[] }) {
  const images = media.filter((asset) => asset.mimeType.startsWith('image/'));
  if (!images.length)
    return (
      <p className={styles.note}>
        <ImageSquare size={18} aria-hidden="true" />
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

export const indiaDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});
