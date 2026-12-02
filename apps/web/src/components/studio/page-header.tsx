import type { ReactNode } from 'react';
import { Glyph, type GlyphName } from '../ds/icons';
import styles from './page-header.module.css';

/** Consistent heading block for every Studio page. */
export function StudioPageHeader({
  glyph,
  eyebrow,
  title,
  lede,
  actions,
}: {
  glyph: GlyphName;
  eyebrow: string;
  title: string;
  lede: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className={styles.head}>
      <div className={styles.text}>
        <p className={styles.eyebrow}>
          <span className={styles.mark}>
            <Glyph name={glyph} size="sm" />
          </span>
          {eyebrow}
        </p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lede}>{lede}</p>
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}

/** Panel that frames a Studio feature component. */
export function StudioSurface({ children }: { children: ReactNode }) {
  return <div className={styles.surface}>{children}</div>;
}
