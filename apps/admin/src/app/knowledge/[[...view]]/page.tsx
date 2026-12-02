import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import {
  adminApplicationRequest,
  currentAdmin,
} from '../../../lib/admin-session';
import { moveArticle, saveArticle, saveTerm } from './actions';
import { ArticleBodyFields } from './article-body-fields';

type List = components['schemas']['KnowledgeListDto'];
type Detail = components['schemas']['KnowledgeDetailDto'];
type Term = components['schemas']['KnowledgeTermDto'];
type Revision = Detail['current'];
type Terms = { categories: Term[]; tags: Term[] };
const root = '/knowledge';
const uuid = /^[0-9a-f-]{36}$/i;
const control =
  'mt-1 block min-h-11 w-full border border-forest/30 bg-white px-2';
const link = 'inline-flex min-h-11 items-center underline underline-offset-4';
const button = 'min-h-11 bg-forest px-4 text-sm text-paper';
const statuses = {
  DRAFT: 'Draft',
  IN_REVIEW: 'In review',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Rejected',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};
const errorMessages: Record<string, string> = {
  KNOWLEDGE_CONFLICT:
    'This article changed. Reload and check the current version.',
  KNOWLEDGE_DUPLICATE_SLUG: 'That slug is already in use.',
  KNOWLEDGE_UNSAFE_CONTENT:
    'Use plain text for article content and source labels.',
  KNOWLEDGE_SOURCE_URL: 'Enter a valid HTTP or HTTPS URL without credentials.',
  KNOWLEDGE_INCOMPLETE:
    'Add content and at least one source before submitting.',
  KNOWLEDGE_SELF_APPROVAL: 'An independent reviewer must approve this version.',
  KNOWLEDGE_REASON_REQUIRED: 'Enter a reason for corrections or rejection.',
  KNOWLEDGE_TAXONOMY_INACTIVE: 'Choose an active category and tags.',
  KNOWLEDGE_COVER_UNAVAILABLE: 'Choose an eligible approved public image.',
  CONFIRMATION_REQUIRED: 'Confirm this action before saving.',
};

async function read<T>(endpoint: `knowledge/${string}`): Promise<T> {
  const response = await adminApplicationRequest(endpoint);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('The editorial CMS is unavailable.');
  return response.json() as Promise<T>;
}

function Banner({ error }: { error: string }) {
  return (
    error && (
      <p role="alert" className="my-4 border-l-4 border-clay bg-sage p-3">
        {Object.hasOwn(errorMessages, error)
          ? errorMessages[error]
          : 'The change could not be saved. Check the form values and try again.'}
      </p>
    )
  );
}

function ArticleList({
  data,
  categories,
  filters,
}: {
  data: List;
  categories: Term[];
  filters: { q: string; categoryId: string; status: string };
}) {
  const page = (index: number) =>
    `${root}?${new URLSearchParams({ ...filters, page: String(index) })}`;
  return (
    <>
      <h1 className="font-display text-3xl">Knowledge Hub</h1>
      <nav
        className="my-4 flex flex-wrap gap-5 text-sm"
        aria-label="Editorial tools"
      >
        <Link href={`${root}/new`} className={link}>
          New article
        </Link>
        <Link href={`${root}/taxonomy`} className={link}>
          Categories and tags
        </Link>
      </nav>
      <form className="mb-6 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <label>
          Search articles
          <input
            className={control}
            name="q"
            maxLength={100}
            defaultValue={filters.q}
          />
        </label>
        <label>
          Category
          <select
            name="categoryId"
            className={control}
            defaultValue={filters.categoryId}
          >
            <option value="">All categories</option>
            {categories.map((term) => (
              <option key={term.id} value={term.id}>
                {term.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            name="status"
            className={control}
            defaultValue={filters.status}
          >
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button className={button}>Apply filters</button>
      </form>
      {!data.items.length ? (
        <p>No articles match these filters.</p>
      ) : (
        <ul className="divide-y divide-forest/20 border-y border-forest/20">
          {data.items.map((row) => (
            <li key={row.id} className="break-words py-3 text-sm">
              <Link
                href={`${root}/${row.id}`}
                className={`${link} font-semibold`}
              >
                {row.title}
              </Link>
              <p>
                {row.category.name} · {statuses[row.status]}
              </p>
              {row.publishedVersion &&
              row.status !== 'PUBLISHED' &&
              row.status !== 'ARCHIVED' ? (
                <p>Published version {row.publishedVersion} retained</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <nav
        aria-label="Article pages"
        className="mt-5 flex flex-wrap gap-5 text-sm"
      >
        {data.page > 1 && (
          <Link className={link} href={page(data.page - 1)}>
            Previous
          </Link>
        )}
        <span>Page {data.page}</span>
        {data.total > data.page * 20 && (
          <Link className={link} href={page(data.page + 1)}>
            Next
          </Link>
        )}
      </nav>
    </>
  );
}

function Editor({ article, terms }: { article?: Detail; terms: Terms }) {
  const current = article?.current;
  return (
    <form
      className="mt-6 max-w-3xl space-y-4"
      action={saveArticle.bind(null, article?.id ?? null)}
    >
      {article ? (
        <input type="hidden" name="lockVersion" value={article.lockVersion} />
      ) : (
        <label className="block">
          URL slug{' '}
          <input
            className={control}
            name="slug"
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            required
            maxLength={150}
          />
        </label>
      )}
      <label className="block">
        Title
        <input
          name="title"
          className={control}
          required
          maxLength={180}
          defaultValue={current?.title}
        />
      </label>
      <label className="block">
        Summary
        <textarea
          name="summary"
          className={control}
          required
          maxLength={500}
          rows={2}
          defaultValue={current?.summary}
        />
      </label>
      <label className="block">
        Category
        <select
          name="categoryId"
          className={control}
          defaultValue={current?.category.active ? current.category.id : ''}
          required
        >
          <option value="">Choose a category</option>
          {terms.categories
            .filter((term) => term.active)
            .map((term) => (
              <option key={term.id} value={term.id}>
                {term.name}
              </option>
            ))}
        </select>
      </label>
      {current &&
        (!current.category.active ||
          current.tags.some((tag) => !tag.active)) && (
          <p className="text-sm">
            Choose active terms to replace deactivated categories or tags.
          </p>
        )}
      {terms.tags.some((term) => term.active) && (
        <fieldset className="min-w-0">
          <legend>Tags</legend>
          <div className="flex flex-wrap gap-x-5">
            {terms.tags
              .filter((term) => term.active)
              .map((term) => (
                <label
                  key={term.id}
                  className="flex min-h-11 items-center gap-2"
                >
                  <input
                    type="checkbox"
                    name="tagIds"
                    value={term.id}
                    defaultChecked={current?.tags.some(
                      (tag) => tag.id === term.id,
                    )}
                  />{' '}
                  {term.name}
                </label>
              ))}
          </div>
        </fieldset>
      )}
      {!terms.categories.some((term) => term.active) && (
        <p>
          <Link className={link} href={`${root}/taxonomy`}>
            Create an active category
          </Link>{' '}
          to save an article.
        </p>
      )}
      <label className="block">
        Cover image ID (optional)
        <input
          name="coverId"
          className={control}
          maxLength={36}
          defaultValue={current?.coverId ?? ''}
        />
      </label>
      <ArticleBodyFields
        key={article?.lockVersion}
        blocks={current?.blocks ?? []}
        sources={current?.sources ?? []}
      />
      <button className={button}>Save draft</button>
    </form>
  );
}

function Preview({ item }: { item: Revision }) {
  return (
    <article className="mt-3 min-w-0 space-y-3 break-words border-l-2 border-forest/25 pl-4">
      <h3 className="font-display text-2xl">{item.title}</h3>
      <p>{item.summary}</p>
      <p className="text-sm">
        {[item.category.name, ...item.tags.map((tag) => tag.name)].join(' · ')}
      </p>
      {item.coverId && (
        <p className="text-sm">Cover image reference {item.coverId}</p>
      )}
      {item.blocks.map(({ kind, text }, index) =>
        kind === 'heading' ? (
          <h4 key={index} className="font-display text-xl">
            {text}
          </h4>
        ) : (
          <p key={index} className="whitespace-pre-wrap">
            {text}
          </p>
        ),
      )}
      {item.sources.length > 0 && (
        <ul aria-label="Sources" className="ml-5 list-disc space-y-1">
          {item.sources.map(({ url, label }, index) => (
            <li key={index}>
              <a
                className={link}
                href={url}
                rel="noreferrer noopener"
                target="_blank"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

function VersionFields({ article }: { article: Detail }) {
  return (
    <>
      <input type="hidden" name="lockVersion" value={article.lockVersion} />
      <input type="hidden" name="version" value={article.current.version} />
    </>
  );
}

function Article({
  article,
  terms,
  historical,
}: {
  article: Detail;
  terms: Terms;
  historical: boolean;
}) {
  const back = `${root}/${article.id}`;
  const current = article.current;
  const active = !historical && !article.archivedAt;
  return (
    <>
      <h1 className="break-words font-display text-3xl">{current.title}</h1>
      <p className="mt-2 text-sm">
        {historical
          ? `Historical version ${current.version}`
          : `${statuses[article.status]} · Version ${current.version}`}
      </p>
      {historical && (
        <Link href={back} className={link}>
          Return to current version
        </Link>
      )}
      {current.reason && (
        <p className="mt-3 whitespace-pre-wrap break-words border-l-4 border-clay pl-3">
          Review reason: {current.reason}
        </p>
      )}
      <details className="mt-5">
        <summary className="min-h-11 cursor-pointer py-2">
          Private preview
        </summary>
        <Preview item={current} />
      </details>
      {article.published && article.published.version !== current.version && (
        <details className="mt-4">
          <summary className="min-h-11 cursor-pointer py-2">
            Published version {article.published.version}
          </summary>
          <Preview item={article.published} />
        </details>
      )}
      {active && current.status !== 'IN_REVIEW' && (
        <Editor article={article} terms={terms} />
      )}
      {active && current.status === 'DRAFT' && (
        <form
          className="mt-5"
          action={moveArticle.bind(null, article.id, 'submit')}
        >
          <VersionFields article={article} />
          <button className={button}>Submit for review</button>
        </form>
      )}
      {active && current.status === 'IN_REVIEW' && (
        <form
          className="mt-6 max-w-xl space-y-3 border-t border-forest/20 pt-4"
          action={moveArticle.bind(null, article.id, 'decision')}
        >
          <VersionFields article={article} />
          <label className="block">
            Decision
            <select
              name="decision"
              className={control}
              required
              defaultValue=""
            >
              <option value="" disabled>
                Choose a decision
              </option>
              <option value="APPROVED" disabled={!article.canApprove}>
                Approve publication
              </option>
              <option value="CHANGES_REQUESTED">Request corrections</option>
              <option value="REJECTED">Reject</option>
            </select>
          </label>
          {!article.canApprove && (
            <p className="text-sm">
              An independent reviewer must approve publication.
            </p>
          )}
          <label className="block">
            Reason (required for corrections or rejection)
            <textarea
              className={control}
              name="reason"
              rows={3}
              maxLength={2000}
            />
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="confirm" value="yes" required />{' '}
            Confirm decision
          </label>
          <button className={button}>Save decision</button>
        </form>
      )}
      {active && article.publishedVersion !== null && (
        <form
          className="mt-6 space-y-2 border-t border-forest/20 pt-4"
          action={moveArticle.bind(null, article.id, 'archive')}
        >
          <VersionFields article={article} />
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="confirm" value="yes" required />{' '}
            Confirm archive and withdraw any pending revision
          </label>
          <button className="min-h-11 border border-forest/25 px-4">
            Archive article
          </button>
        </form>
      )}
      <section className="mt-7 border-t border-forest/20 pt-4">
        <h2 className="font-display text-xl">Editorial history</h2>
        {article.archivedAt && (
          <p className="mt-2 break-words text-sm">
            Archived {article.archivedAt} by {article.archivedById}
          </p>
        )}
        <ol className="mt-3 divide-y divide-forest/20">
          {article.history.map((event) => (
            <li
              key={event.version}
              className="space-y-1 break-words py-3 text-sm"
            >
              <Link className={link} href={`${back}?version=${event.version}`}>
                Version {event.version}
              </Link>{' '}
              ·
              {event.status === 'APPROVED'
                ? ' Approved'
                : event.status === 'WITHDRAWN'
                  ? ' Withdrawn'
                  : ` ${statuses[event.status]}`}
              <p>Author {event.authorId}</p>
              {event.submittedAt && (
                <p>
                  Submitted {event.submittedAt} by {event.submittedById}
                </p>
              )}
              {event.reviewedAt && (
                <p>
                  Reviewed {event.reviewedAt} by {event.reviewerId}
                </p>
              )}
              {event.reason && (
                <p className="whitespace-pre-wrap">{event.reason}</p>
              )}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

function Taxonomy({ terms }: { terms: Terms }) {
  return (
    <>
      <h1 className="font-display text-3xl">Categories and tags</h1>
      <div className="mt-5 grid gap-8 md:grid-cols-2">
        {(['categories', 'tags'] as const).map((kind) => (
          <section key={kind} className="min-w-0">
            <h2 className="font-display text-xl">
              {kind === 'categories' ? 'Categories' : 'Tags'}
            </h2>
            <form
              className="my-4 space-y-3"
              action={saveTerm.bind(null, kind, null)}
            >
              <label className="block">
                Name
                <input
                  name="name"
                  className={control}
                  required
                  maxLength={100}
                />
              </label>
              <label className="block">
                Slug
                <input
                  name="slug"
                  className={control}
                  required
                  maxLength={100}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                />
              </label>
              <button className={button}>
                {kind === 'categories' ? 'Create category' : 'Create tag'}
              </button>
            </form>
            {terms[kind].map((term) => (
              <form
                key={term.id}
                className="space-y-2 border-t border-forest/20 py-3"
                action={saveTerm.bind(null, kind, term.id)}
              >
                <label className="block break-words">
                  Name for {term.slug}
                  <input
                    className={control}
                    name="name"
                    required
                    maxLength={100}
                    defaultValue={term.name}
                  />
                </label>
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    name="active"
                    value="yes"
                    defaultChecked={term.active}
                  />{' '}
                  Active
                </label>
                <button className="min-h-11 border border-forest/25 px-4">
                  Save changes
                </button>
              </form>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

export default async function KnowledgeHub({
  params,
  searchParams,
}: {
  params: Promise<{ view?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { view = [] } = await params;
  const [segment] = view;
  if (
    view.length > 1 ||
    (segment && !['new', 'taxonomy'].includes(segment) && !uuid.test(segment))
  )
    notFound();
  const admin = await currentAdmin();
  if (!admin) redirect('/login');
  const query = await searchParams;
  const clean = (key: string) =>
    typeof query[key] === 'string' ? query[key].trim().slice(0, 100) : '';
  const categories = read<Term[]>('knowledge/taxonomy/categories');
  if (!segment) {
    const status = clean('status');
    const categoryId = clean('categoryId');
    const page = Number(clean('page') || 1);
    const filters = {
      q: clean('q'),
      categoryId: uuid.test(categoryId) ? categoryId : '',
      status: Object.hasOwn(statuses, status) ? status : '',
    };
    const search = new URLSearchParams({
      page: String(
        Number.isInteger(page) && page > 0 && page <= 10000 ? page : 1,
      ),
    });
    Object.entries(filters).forEach(([key, value]) => {
      if (value) search.set(key, value);
    });
    const [terms, data] = await Promise.all([
      categories,
      read<List>(`knowledge/articles?${search}`),
    ]);
    return (
      <AdminShell admin={admin} section="knowledge">
        <ArticleList data={data} categories={terms} filters={filters} />
      </AdminShell>
    );
  }
  const version = clean('version');
  if (version && (!/^\d{1,9}$/.test(version) || Number(version) < 1))
    notFound();
  const [allCategories, tags, article] = await Promise.all([
    categories,
    read<Term[]>('knowledge/taxonomy/tags'),
    uuid.test(segment)
      ? read<Detail>(
          `knowledge/articles/${segment}${version ? `/revisions/${version}` : ''}`,
        )
      : null,
  ]);
  const terms = { categories: allCategories, tags };
  return (
    <AdminShell admin={admin} section="knowledge">
      <Link className={`${link} mb-4 inline-block text-sm`} href={root}>
        Back to Knowledge Hub
      </Link>
      <Banner error={clean('error')} />
      {segment === 'taxonomy' ? (
        <Taxonomy terms={terms} />
      ) : article ? (
        <Article
          article={article}
          terms={terms}
          historical={Boolean(version)}
        />
      ) : (
        <>
          <h1 className="font-display text-3xl">New article</h1>
          <Editor terms={terms} />
        </>
      )}
    </AdminShell>
  );
}
