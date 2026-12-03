import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

const duties = [
  ['Publication', 'Approve or return company profiles before they go public.'],
  ['Verification', 'Check private evidence; a badge is a separate decision.'],
  ['Catalog', 'Review teas, media and wholesale rates as submitted.'],
  ['Knowledge Hub', 'Edit and publish source-checked articles.'],
] as const;

/**
 * Split frame for Admin sign-in and access screens. The left panel states
 * what the console is for; it makes no claims about volume or speed.
 */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-rows-none lg:grid-cols-[minmax(22rem,40%)_1fr]">
      <section className="flex flex-col gap-10 bg-[var(--ds-emblem-field)] px-6 py-8 text-paper sm:px-12 lg:justify-between lg:px-14 lg:py-12">
        <Link
          href="/"
          aria-label="Assam Tea Mandi operations"
          className="inline-flex items-center gap-4 self-start rounded-lg focus-visible:outline-2 focus-visible:outline-honey"
        >
          <Image
            src="/brand/assam-tea-mandi/reverse.png"
            alt="Assam Tea Mandi"
            width={404}
            height={214}
            priority
            className="h-auto w-28"
          />
          <span className="border-l border-white/25 pl-4 text-xs font-semibold uppercase tracking-[.22em] text-honey">
            Operations
          </span>
        </Link>
        <div className="hidden max-w-md lg:block">
          <p className="font-display text-3xl leading-tight">
            Operations console
          </p>
          <p className="mt-3 text-sm leading-relaxed text-sage">
            Review work for authorized Assam Tea Mandi staff. Supplier and buyer
            accounts use the main marketplace.
          </p>
          <dl className="mt-8 divide-y divide-white/15 border-y border-white/15">
            {duties.map(([term, text]) => (
              <div
                key={term}
                className="grid grid-cols-[7.5rem_1fr] gap-4 py-3.5 text-sm"
              >
                <dt className="font-semibold text-honey">{term}</dt>
                <dd className="text-sage">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="hidden text-xs text-sage lg:block">
          Internal access only. Decisions are recorded in each case’s review
          history.
        </p>
      </section>
      <section className="flex items-start justify-center px-5 py-10 sm:px-10 lg:items-center lg:py-12">
        <div className="w-full max-w-md">{children}</div>
      </section>
    </main>
  );
}
