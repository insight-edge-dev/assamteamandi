import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  KnowledgeCover,
  KnowledgeDate,
} from '../../../components/knowledge-card';
import { ArrowRight } from '@phosphor-icons/react/ssr';
import { Crumbs, dt } from '../../../components/ds/detail';
import ds from '../../../components/ds/ds.module.css';
import { Unavailable } from '../../../components/ui';
import { ApiError, getKnowledgeArticle, knowledgePath } from '../../../lib/api';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const article = await getKnowledgeArticle(slug);
    const url = knowledgePath(article.slug);
    return {
      title: `${article.title} | Assam Tea Mandi`,
      description: article.summary,
      alternates: { canonical: url },
      openGraph: {
        type: 'article',
        title: article.title,
        description: article.summary,
        url,
        publishedTime: article.publishedAt,
        modifiedTime: article.lastReviewedAt,
        ...(article.cover && {
          images: [{ url: `${url}/cover`, ...article.cover }],
        }),
      },
    };
  } catch {
    return {
      title: 'Article unavailable | Assam Tea Mandi',
      robots: { index: false, follow: false },
    };
  }
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  let article;
  try {
    article = await getKnowledgeArticle(slug);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return <Unavailable />;
  }
  const path = knowledgePath(article.slug);
  const absolute = new URL(
    path,
    process.env.WEB_BASE_URL ?? 'http://localhost:3000',
  );
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.summary,
    mainEntityOfPage: absolute.href,
    datePublished: article.publishedAt,
    dateModified: article.lastReviewedAt,
    articleSection: article.category.name,
    keywords: article.tags.map(({ name }) => name),
    ...(article.cover && { image: new URL(`${path}/cover`, absolute).href }),
  };
  return (
    <div className={`${ds.root} ${ds.container} ${dt.page}`}>
      <Crumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Knowledge Hub', href: '/learn' },
          { label: article.title },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(data).replace(/</g, '\\u003c'),
        }}
      />
      <article className={`${dt.reading} mt-2 wrap-break-word`}>
        <header className="grid gap-3">
          <p className={dt.meta}>
            <Link
              className="font-semibold text-(--ds-text) underline underline-offset-4"
              href={`/learn?${new URLSearchParams({ category: article.category.slug })}`}
            >
              {article.category.name}
            </Link>
            {' · '}Last reviewed <KnowledgeDate date={article.lastReviewedAt} />
          </p>
          <h1>{article.title}</h1>
          <p className={ds.lede}>{article.summary}</p>
        </header>
        <KnowledgeCover
          article={article}
          className="mt-6 h-auto max-h-[28rem] w-full rounded-2xl border border-(--ds-line) bg-(--ds-fill) object-contain"
        />
        {article.tags.length > 0 && (
          <ul aria-label="Article tags" className={`${dt.tagLinks} mt-5`}>
            {article.tags.map(({ slug, name }) => (
              <li key={slug}>
                <Link href={`/learn?${new URLSearchParams({ tag: slug })}`}>
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className={dt.readingBody}>
          {article.blocks.map(({ kind, text }, index) =>
            kind === 'heading' ? (
              <h2 key={index}>{text}</h2>
            ) : (
              <p key={index}>{text}</p>
            ),
          )}
        </div>
        {article.sources.length > 0 && (
          <section
            className={`${dt.block} mt-10 border-t border-(--ds-line) pt-6`}
            aria-labelledby="sources"
          >
            <h2 id="sources" className={ds.title}>
              Sources and references
            </h2>
            <ol className={dt.sources}>
              {article.sources.map(({ label, url }, index) => (
                <li key={index}>
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    {label}
                  </a>
                </li>
              ))}
            </ol>
          </section>
        )}
      </article>
      {article.related.length > 0 && (
        <section
          className={`${dt.reading} ${dt.block} mt-10`}
          aria-labelledby="related"
        >
          <h2 id="related" className={ds.title}>
            Related articles
          </h2>
          <ul className={dt.related}>
            {article.related.map(({ slug, title }) => (
              <li key={slug}>
                <a href={knowledgePath(slug)}>
                  {title}
                  <ArrowRight size={16} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Link className={`${ds.btn} ${ds.secondary} mt-8`} href="/learn">
        Back to Knowledge Hub
      </Link>
    </div>
  );
}
