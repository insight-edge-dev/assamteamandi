import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  business,
  legalApprovedOn,
  legalPagesReady,
  legalPagesVisible,
} from '../../lib/business-details';
import ds from '../ds/ds.module.css';
import styles from './legal.module.css';

/** A business fact, or a visible marker while the owner has not supplied it. */
export function Fact({ name }: { name: keyof typeof business }) {
  const { label, value } = business[name];
  if (!value) return <mark className={styles.missing}>[Needed: {label}]</mark>;
  return name === 'supportEmail' ? (
    <a href={`mailto:${value}`}>{value}</a>
  ) : (
    <>{value}</>
  );
}

export function LegalPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  if (!legalPagesVisible()) notFound();
  return (
    <div className={ds.root}>
      <article className={`${ds.container} ${styles.page}`}>
        {!legalPagesReady() && (
          <p role="note" className={styles.draft}>
            <strong>Draft, not in force.</strong> This text needs the owner’s
            approval and a legal review before publication. Marked details are
            still missing.
          </p>
        )}
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.intro}>{intro}</p>
        {legalApprovedOn && (
          <p className={styles.date}>In force from {legalApprovedOn}</p>
        )}
        <div className={styles.body}>{children}</div>
      </article>
    </div>
  );
}
