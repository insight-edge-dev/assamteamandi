import Link from 'next/link';
import { businessTypes } from '../lib/business-types';
import { ManufacturerSearch } from './manufacturer-search';
import {
  focusDark,
  focusLight,
  marketplaceContainer,
  MarketplaceIcon,
} from './marketplace-ui';

export function MarketplaceHero() {
  return (
    <section
      aria-labelledby="marketplace-title"
      className={`${marketplaceContainer} grid items-center gap-7 py-(--marketplace-section) text-ink lg:grid-cols-[minmax(0,1.52fr)_minmax(0,1fr)] lg:gap-12 xl:gap-20`}
    >
      <div className="min-w-0">
        <h1
          id="marketplace-title"
          className="max-w-[18ch] font-display text-(length:--marketplace-display) leading-[1.04] font-[550] tracking-[-0.034em]"
        >
          Source tea directly{' '}
          <span className="whitespace-nowrap">from Assam.</span>
        </h1>
        <p className="mt-4 max-w-[49ch] text-pretty leading-relaxed text-muted-ink sm:mt-5 sm:text-lg">
          Discover manufacturers, estates and suppliers, explore their tea
          catalogs and connect directly when you’re ready to enquire.
        </p>
        <ManufacturerSearch />
        <Link
          href="/teas"
          className={`mt-2 inline-flex min-h-target items-center gap-2 text-sm font-semibold underline decoration-ink/50 underline-offset-4 hover:decoration-ink ${focusLight}`}
        >
          Explore the tea catalog <MarketplaceIcon name="arrow" />
        </Link>
      </div>
      <aside className="rounded-xl bg-inverse px-5 pt-5 pb-3 text-inverse-ink sm:px-8 sm:pt-7 sm:pb-5">
        <h2
          id="business-types"
          className="font-display text-2xl leading-tight font-medium tracking-[-0.02em] xl:text-3xl"
        >
          Browse by business type
        </h2>
        <nav aria-labelledby="business-types" className="mt-4">
          <ul>
            {businessTypes.map(({ slug, label }) => (
              <li key={slug} className="border-t border-inverse-rule">
                <Link
                  href={`/companies?role=${slug}`}
                  className={`flex min-h-target items-center justify-between gap-4 py-3 text-sm font-medium motion-safe:transition-colors motion-safe:duration-100 hover:text-honey sm:min-h-14 sm:text-base ${focusDark}`}
                >
                  {label}
                  <MarketplaceIcon name="arrow" className="text-honey" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </section>
  );
}
