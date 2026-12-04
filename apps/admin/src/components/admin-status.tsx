import type { ReactNode } from 'react';

/**
 * In-console status block for failures inside an Admin section. It never
 * claims a decision was or wasn't saved; it points to the confirmed state.
 */
export function AdminStatus({
  label,
  title,
  children,
  actions,
  alert = false,
}: {
  label: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
  alert?: boolean;
}) {
  return (
    <section
      role={alert ? 'alert' : undefined}
      aria-labelledby="admin-status-title"
      className="mx-auto max-w-3xl px-5 py-12 sm:py-16"
    >
      <p className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--ds-copper-ink)]">
        {label}
      </p>
      <h1
        id="admin-status-title"
        className="mt-3 font-display text-3xl leading-tight sm:text-4xl"
      >
        {title}
      </h1>
      <div className="mt-4 max-w-xl leading-relaxed">{children}</div>
      <div className="mt-8 flex flex-wrap gap-3">{actions}</div>
    </section>
  );
}

export const primaryAction =
  'inline-flex min-h-12 items-center rounded-[0.7rem] bg-forest px-5 font-semibold text-paper transition-colors hover:bg-forest/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay';
export const secondaryAction =
  'inline-flex min-h-12 items-center rounded-[0.7rem] border border-[var(--ds-line-strong)] px-5 font-semibold transition-colors hover:border-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay';
