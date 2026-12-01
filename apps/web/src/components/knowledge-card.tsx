import Image from 'next/image';
import { knowledgePath, type KnowledgeCard } from '../lib/api';
import { dt } from './ds/detail';
import { LeafBud } from './marketplace/illustrations';

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'long',
  timeZone: 'Asia/Kolkata',
});

export function KnowledgeDate({ date }: { date: string }) {
  return <time dateTime={date}>{dateFormat.format(new Date(date))}</time>;
}

export function KnowledgeCover({
  article,
  className,
}: {
  article: KnowledgeCard;
  className: string | undefined;
}) {
  if (!article.cover) return null;
  const { alt, width, height } = article.cover;
  return (
    <Image
      unoptimized
      src={`${knowledgePath(article.slug)}/cover`}
      alt={alt}
      width={width}
      height={height}
      className={className}
    />
  );
}

export function KnowledgeArticleCard({ article }: { article: KnowledgeCard }) {
  return (
    <article className={dt.article}>
      {article.cover ? (
        <KnowledgeCover article={article} className={dt.articleCover} />
      ) : (
        <div className={dt.articleFallback} aria-hidden="true">
          <LeafBud />
        </div>
      )}
      <div className={dt.articleBody}>
        <p className={dt.meta}>
          {article.category.name} ·{' '}
          <KnowledgeDate date={article.lastReviewedAt} />
        </p>
        <h2>
          {/* Load a fresh document so WebKit replaces the previous canonical metadata. */}
          <a
            href={knowledgePath(article.slug)}
            aria-label={`Read article: ${article.title}`}
          >
            {article.title}
          </a>
        </h2>
        <p>{article.summary}</p>
      </div>
    </article>
  );
}
