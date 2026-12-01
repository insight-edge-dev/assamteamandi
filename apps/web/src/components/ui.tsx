import Link from 'next/link';
import type { ReactNode } from 'react';
import { dt, EmptyBlock } from './ds/detail';
import ds from './ds/ds.module.css';

export const container =
  'mx-auto w-[calc(100%_-_2.5rem)] max-w-[76rem] md:w-[calc(100%_-_4rem)]';
export const focus =
  'focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-(--atm-focus) focus-visible:outline-offset-4';
export const button = `inline-flex min-h-12 items-center justify-center gap-3 rounded-control bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-forest/90 motion-safe:transition-transform motion-safe:active:scale-[0.98] ${focus}`;
export const secondaryButton = `inline-flex min-h-12 items-center justify-center gap-3 rounded-control border border-(--atm-control-border) bg-surface px-5 py-3 text-sm font-semibold text-forest hover:bg-sage ${focus}`;
export const input = `min-h-12 w-full min-w-0 rounded-control border border-(--atm-control-border) bg-surface px-3 py-2 text-base text-ink placeholder:text-(--atm-muted) ${focus}`;
export const eyebrow = 'text-sm font-semibold';

export function DemoBadge() {
  return (
    <span className="inline-block rounded-md border border-forest/15 bg-(--atm-gold-soft) px-2 py-1 text-xs leading-tight font-medium text-ink">
      Demo company
    </span>
  );
}

export function Breadcrumbs({
  items,
}: {
  items: { label: string; href?: string }[];
}) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-sm">
      <ol className="flex flex-wrap items-center gap-x-3">
        {items.map((item, i) => (
          <li key={`${item.label}-${i}`} className="flex items-center gap-3">
            {i > 0 && (
              <span aria-hidden="true" className="text-forest/50">
                /
              </span>
            )}
            {item.href ? (
              <Link
                href={item.href}
                className={`inline-flex min-h-11 items-center underline-offset-4 hover:underline ${focus}`}
              >
                {item.label}
              </Link>
            ) : (
              <span aria-current="page">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function EmptyState({
  title = 'No matches this time.',
  description = 'Try a broader search or remove a filter.',
  href = '/companies',
}: {
  title?: string;
  description?: string;
  href?: string;
}) {
  return (
    <div className="rounded-2xl border border-(--atm-border) bg-surface p-7 md:p-10">
      <h2 className="font-display text-2xl font-medium">{title}</h2>
      <p className="mt-3 max-w-prose text-base">{description}</p>
      <Link href={href} className={`${secondaryButton} mt-6`}>
        Clear filters
      </Link>
    </div>
  );
}

export function Unavailable({
  invalid = false,
  headingLevel = 'h1',
}: {
  invalid?: boolean;
  headingLevel?: 'h1' | 'h2';
}) {
  return (
    <div className={ds.root}>
      <section className={`${ds.container} ${dt.page}`}>
        <EmptyBlock
          heading={headingLevel}
          title={
            invalid
              ? 'Some search values need attention.'
              : 'We couldn’t load the listings.'
          }
          actions={
            <>
              <Link href="/companies" className={`${ds.btn} ${ds.primary}`}>
                Browse companies
              </Link>
              <Link href="/teas" className={`${ds.btn} ${ds.secondary}`}>
                Explore teas
              </Link>
            </>
          }
        >
          {invalid
            ? 'Use the available filter choices and a valid page number, then try again.'
            : 'Please try again shortly. Your search stays in the address bar.'}
        </EmptyBlock>
      </section>
    </div>
  );
}

export function SectionHeading({
  eyebrow: label,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-5">
      <div>
        {label && <p className={`${eyebrow} mb-3`}>{label}</p>}
        <h2 className="font-display text-3xl leading-tight font-[450] tracking-tight md:text-4xl">
          {title}
        </h2>
      </div>
      {children}
    </div>
  );
}
