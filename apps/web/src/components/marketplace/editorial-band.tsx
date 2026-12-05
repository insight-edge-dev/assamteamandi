import Link from 'next/link';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import ds from '../ds/ds.module.css';
import { photoCredits } from '../../lib/photo-credits';
import styles from './editorial-band.module.css';

type Photo = keyof typeof photoCredits;

/**
 * Full-bleed editorial header for public Marketplace pages: breadcrumbs,
 * kicker, display title, lede and an optional slot (search, counts). A
 * licensed photograph from photo-credits is used as a dimmed texture only.
 */
export function EditorialBand({
  crumbs,
  kicker,
  title,
  lede,
  photo = 'estate',
  children,
  titleId,
}: {
  crumbs: { label: string; href?: string }[];
  kicker: string;
  title: ReactNode;
  lede?: ReactNode;
  photo?: Photo;
  children?: ReactNode;
  titleId?: string;
}) {
  const image = photoCredits[photo];
  const src = 'bandSrc' in image ? image.bandSrc : image.src;
  // A CSS background is discovered late; the band is usually the LCP element.
  preload(src, { as: 'image', fetchPriority: 'high' });
  return (
    <header
      className={styles.band}
      style={{ '--band-photo': `url(${src})` } as React.CSSProperties}
    >
      <div className={`${ds.container} ${styles.inner}`}>
        <nav aria-label="Breadcrumb">
          <ol className={styles.crumbs}>
            {crumbs.map((crumb, index) => (
              <li key={crumb.label}>
                {index > 0 && <span aria-hidden="true">/</span>}
                {crumb.href ? (
                  <Link href={crumb.href}>{crumb.label}</Link>
                ) : (
                  <span aria-current="page">{crumb.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
        <span className={styles.kicker}>{kicker}</span>
        <h1 id={titleId} className={styles.title}>
          {title}
        </h1>
        {lede && <p className={styles.lede}>{lede}</p>}
        {children && <div className={styles.slot}>{children}</div>}
      </div>
    </header>
  );
}
