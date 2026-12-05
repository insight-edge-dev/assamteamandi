import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from '@phosphor-icons/react/ssr';
import { dt, EmptyBlock } from '../../../components/ds/detail';
import { hrefFor } from '../../../components/ds/discovery';
import ds from '../../../components/ds/ds.module.css';
import { KnowledgeArticleCard } from '../../../components/knowledge-card';
import { Unavailable } from '../../../components/ui';
import { EditorialBand } from '../../../components/marketplace/editorial-band';
import { FieldGuide } from '../../../components/mk/field-guide';
import {
  ApiError,
  getKnowledgeArticles,
  isProduction,
  type SearchParams,
} from '../../../lib/api';

export const dynamic = 'force-dynamic';
const title = 'Tea Knowledge Hub | Assam Tea Mandi';
const description =
  'Explore educational articles on tea, from terminology and processing to sourcing and trade.';

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const query = await searchParams;
  const indexable = isProduction() && !Object.keys(query).length;
  return {
    title,
    description,
    alternates: { canonical: '/learn' },
    robots: { index: indexable, follow: isProduction() },
    openGraph: { title, description, url: '/learn', type: 'website' },
  };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = new URLSearchParams();
  const params = await searchParams;
  for (const key of ['q', 'category', 'tag', 'page', 'limit']) {
    const value = params[key];
    if (typeof value === 'string' && value.trim()) query.set(key, value.trim());
  }
  let data;
  try {
    data = await getKnowledgeArticles(query);
  } catch (error) {
    return (
      <Unavailable
        invalid={error instanceof ApiError && error.status === 422}
      />
    );
  }
  const filtered = ['q', 'category', 'tag'].some((key) => query.has(key));
  const options = [
    { name: 'category', label: 'Category', terms: data.categories },
    { name: 'tag', label: 'Tag', terms: data.tags },
  ];
  return (
    <div className={ds.root}>
      <EditorialBand
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Knowledge Hub' }]}
        kicker="Knowledge Hub"
        title="Tea Knowledge Hub"
        lede={description}
        photo="withering"
      />
      <section className={`${ds.container} ${dt.page}`}>
        {/* With nothing published and no filters applied, a filter form only adds height. */}
        {(data.total > 0 || filtered) && (
          <form action="/learn" className={dt.filterBar}>
            {query.get('limit') && (
              <input name="limit" type="hidden" value={query.get('limit')!} />
            )}
            <div className={dt.filterFields} data-columns="3">
              <div className={dt.field}>
                <label htmlFor="learn-q" className={ds.label}>
                  Search articles
                </label>
                <input
                  id="learn-q"
                  name="q"
                  type="search"
                  maxLength={120}
                  defaultValue={query.get('q') ?? ''}
                  placeholder="Grades, processing, sourcing…"
                  className={ds.input}
                />
              </div>
              {options.map(({ name, label, terms }) => {
                const selected = query.get(name) ?? '';
                return (
                  <div key={name} className={dt.field}>
                    <label htmlFor={`learn-${name}`} className={ds.label}>
                      {label}
                    </label>
                    <select
                      id={`learn-${name}`}
                      name={name}
                      defaultValue={selected}
                      className={ds.input}
                    >
                      <option value="">
                        {name === 'category' ? 'All categories' : 'All tags'}
                      </option>
                      {selected &&
                        !terms.some(({ slug }) => slug === selected) && (
                          <option value={selected}>{selected}</option>
                        )}
                      {terms.map(({ slug, name }) => (
                        <option key={slug} value={slug}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
            <div className={dt.filterActions}>
              <p className={ds.meta}>
                Original, source-checked guides reviewed before publication.
              </p>
              <div className="flex flex-wrap gap-2">
                {filtered && (
                  <Link href="/learn" className={`${ds.btn} ${ds.ghost}`}>
                    Clear
                  </Link>
                )}
                <button type="submit" className={`${ds.btn} ${ds.primary}`}>
                  Apply filters
                </button>
              </div>
            </div>
          </form>
        )}
        <div className="mt-5">
          {data.items.length ? (
            <div className={dt.articles}>
              {data.items.map((article) => (
                <KnowledgeArticleCard key={article.slug} article={article} />
              ))}
            </div>
          ) : (
            <EmptyBlock
              art={filtered || data.total ? undefined : 'no-published-articles'}
              title={
                data.total
                  ? 'No articles on this page'
                  : filtered
                    ? 'No matching articles'
                    : 'No articles published yet'
              }
              actions={
                filtered || data.total ? (
                  <Link href="/learn" className={`${ds.btn} ${ds.secondary}`}>
                    {filtered
                      ? 'Clear search and filters'
                      : 'Return to the first page'}
                  </Link>
                ) : (
                  <Link href="/teas" className={`${ds.btn} ${ds.secondary}`}>
                    Explore the tea catalog
                  </Link>
                )
              }
            >
              {filtered || data.total
                ? undefined
                : 'Editorial articles will appear here after review and approval.'}
            </EmptyBlock>
          )}
        </div>
        {(data.pages > 1 || data.page > 1) && (
          <nav
            aria-label="Pagination"
            className="mt-6 flex flex-wrap items-center justify-between gap-3"
          >
            {data.page > 1 ? (
              <Link
                href={hrefFor('/learn', query, 'page', String(data.page - 1))}
                className={`${ds.btn} ${ds.secondary}`}
              >
                <ArrowLeft size={16} aria-hidden="true" /> Previous
              </Link>
            ) : (
              <span />
            )}
            <span className={ds.num}>
              Page {data.page} of {data.pages}
            </span>
            {data.page < data.pages ? (
              <Link
                href={hrefFor('/learn', query, 'page', String(data.page + 1))}
                className={`${ds.btn} ${ds.secondary}`}
              >
                Next <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>
      {/* Static platform guidance, labelled and kept apart from CMS
          articles. Shown on the unfiltered first page only. */}
      {!filtered && data.page <= 1 && <FieldGuide />}
    </div>
  );
}
