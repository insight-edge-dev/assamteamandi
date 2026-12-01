import Link from 'next/link';
import type { Company, Tea } from '../lib/api';
import { teaPath } from '../lib/api';
import { DemoBadge, focus } from './ui';

export function CompanyCard({
  company,
  layout = 'compact',
}: {
  company: Company;
  layout?: 'compact' | 'directory';
}) {
  const initials = company.publicName
    .split(' ')
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
  return (
    <article
      className={`group border-t border-forest/25 py-5 ${layout === 'directory' ? 'grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] lg:items-center lg:gap-8 lg:py-7' : ''}`}
    >
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-sm border border-leaf bg-sage font-display text-xl font-medium sm:size-14"
        >
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {company.isDemo && <DemoBadge />}
            {company.verified && (
              <span className="text-xs font-semibold">Business verified</span>
            )}
          </div>
          <h3 className="font-display text-xl leading-snug font-medium sm:text-2xl">
            <Link
              href={`/companies/${company.slug}`}
              className={`inline-block py-1 underline-offset-4 group-hover:underline ${focus}`}
            >
              {company.publicName}
            </Link>
          </h3>
          <p className="mt-1 text-sm">
            {company.city}, {company.region.name}
          </p>
        </div>
      </div>
      <div>
        <p
          className={`${layout === 'directory' ? '' : 'mt-4'} text-sm leading-relaxed font-medium`}
        >
          {company.roles.map((role) => role.name).join(' / ')}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {company.teaTypes.map((type) => (
            <span
              key={type.id}
              className="rounded-sm border border-forest/20 px-2 py-1 text-xs"
            >
              {type.name}
            </span>
          ))}
          {company.processingMethods.map((method) => (
            <span
              key={method.id}
              className="rounded-sm border border-forest/20 px-2 py-1 text-xs"
            >
              {method.name}
            </span>
          ))}
        </div>
      </div>
      <div
        className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 ${layout === 'directory' ? 'border-t border-forest/15 pt-3 lg:flex-col lg:items-end lg:border-0 lg:pt-0' : 'mt-4'}`}
      >
        <p className="text-sm">
          {company.productCount} catalog{' '}
          {company.productCount === 1 ? 'entry' : 'entries'}
        </p>
        <Link
          href={`/companies/${company.slug}`}
          aria-label={`View profile for ${company.publicName}`}
          className={`inline-flex min-h-11 items-center gap-3 text-sm font-semibold underline decoration-leaf underline-offset-4 hover:decoration-forest ${focus}`}
        >
          View profile <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </article>
  );
}

export function TeaCard({ tea }: { tea: Tea }) {
  return (
    <article className="group flex h-full flex-col border-t-2 border-forest pt-5 pb-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold">{tea.teaType.name}</span>
        {tea.supplier.isDemo && <DemoBadge />}
      </div>
      <div className="mb-4 flex items-center gap-3">
        <span className="flex min-h-12 min-w-14 shrink-0 items-center justify-center rounded-sm bg-sage px-3 font-display text-xl font-medium">
          {tea.grade?.name ?? 'Tea'}
        </span>
        <span className="text-sm">
          {tea.processingMethod?.name ?? 'Processing not specified'}
          <span className="mt-1 block text-xs">{tea.origin.name}</span>
        </span>
      </div>
      <h3 className="font-display text-2xl leading-snug font-medium">
        <Link
          href={teaPath(tea)}
          className={`inline-flex min-h-11 items-center gap-3 py-1 underline decoration-leaf underline-offset-4 group-hover:decoration-forest ${focus}`}
        >
          {tea.title}
          <span aria-hidden="true" className="shrink-0 text-base">
            ↗
          </span>
        </Link>
      </h3>
      <p className="mt-3 text-sm leading-relaxed">
        {tea.supplier.isDemo
          ? `Fictional ${tea.processingMethod?.name ?? tea.teaType.name} sample. Not a live product offer.`
          : tea.excerpt}
      </p>
      <div className="mt-auto pt-5">
        <Link
          href={`/companies/${tea.supplier.slug}`}
          className={`inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline-offset-4 hover:underline ${focus}`}
        >
          {tea.supplier.publicName} <span aria-hidden="true">↗</span>
        </Link>
        <p className="mt-1 text-xs">
          {tea.supplier.city}, {tea.supplier.region.name}
        </p>
      </div>
    </article>
  );
}
