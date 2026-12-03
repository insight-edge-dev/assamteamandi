import Link from 'next/link';
import { ArrowLeft } from '@phosphor-icons/react/ssr';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import {
  FilterBar,
  QueueDate,
  QueueEmpty,
  QueueHeader,
  QueuePager,
  QueueTable,
  StatusChip,
  decision,
  filterControl,
  filterField,
} from '../../../components/queue';
import { DecisionForm } from '../../../components/review-client';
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
const control = `${filterControl} mt-1`;
const link = 'inline-flex min-h-11 items-center underline underline-offset-4';
const button = decision.approve;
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

const utc = (v: string) => `${v.slice(0, 16).replace('T', ' ')} UTC`;

function Banner({ error }: { error: string }) {
  return (
    error && (
      <p role="alert" className={`${decision.alert} my-4`}>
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
  const filtered = Boolean(filters.q || filters.categoryId || filters.status);
  return (
    <>
      <QueueHeader
        eyebrow="Editorial workspace"
        title="Knowledge Hub"
        description="Original, source-checked tea education. Drafts stay private; an independent reviewer approves each published version."
        total={data.total}
        totalLabel={filtered ? 'matching' : 'articles'}
      >
        <nav className="flex flex-wrap gap-2" aria-label="Editorial tools">
          <Link href={`${root}/new`} className={decision.approve}>
            New article
          </Link>
          <Link href={`${root}/taxonomy`} className={decision.secondary}>
            Categories and tags
          </Link>
        </nav>
      </QueueHeader>
      <FilterBar clearHref={root} active={filtered}>
        <label className={filterField}>
          Search articles
          <input
            className={filterControl}
            name="q"
            type="search"
            maxLength={100}
            defaultValue={filters.q}
          />
        </label>
        <label className={filterField}>
          Category
          <select
            name="categoryId"
            className={filterControl}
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
        <label className={filterField}>
          Status
          <select
            name="status"
            className={filterControl}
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
      </FilterBar>
      {!data.items.length ? (
        <QueueEmpty
          title="No articles match these filters."
          detail={
            filtered
              ? 'Try another search, category or status.'
              : 'Start with New article. Drafts stay private until approved.'
          }
          clearHref={filtered ? root : undefined}
        />
      ) : (
        <QueueTable
          caption="Knowledge Hub articles"
          firstColumn="Article"
          columns={['Category', 'Status', 'Published version', 'Updated']}
          rows={data.items.map((row) => ({
            key: row.id,
            href: `${root}/${row.id}`,
            title: row.title,
            subtitle: `/${row.slug}`,
            cells: [
              row.category.name,
              <StatusChip
                key="status"
                status={row.status}
                label={statuses[row.status]}
              />,
              row.publishedVersion ? (
                row.status !== 'PUBLISHED' && row.status !== 'ARCHIVED' ? (
                  <span key="pub">
                    Version {row.publishedVersion}
                    <span className="block text-xs text-(--ds-text-3)">
                      Published version {row.publishedVersion} retained
                    </span>
                  </span>
                ) : (
                  `Version ${row.publishedVersion}`
                )
              ) : (
                <span key="pub" className="text-(--ds-text-3)">
                  Not published
                </span>
              ),
              <QueueDate key="updated" value={row.updatedAt} />,
            ],
          }))}
        />
      )}
      <QueuePager
        label="Article pages"
        page={data.page}
        total={data.total}
        href={page}
        previousLabel="Previous"
        nextLabel="Next"
        noun="articles"
      />
    </>
  );
}

function Editor({ article, terms }: { article?: Detail; terms: Terms }) {
  const current = article?.current;
  return (
    <form
      className="mt-4 grid max-w-3xl gap-4 text-sm font-semibold [&>label]:grid [&>label]:gap-1"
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
      <header className="mb-4 grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid gap-1">
            <p className="text-xs font-semibold tracking-wide text-(--ds-text-3) uppercase">
              Article · /{article.slug}
            </p>
            <h1 className="font-display text-3xl font-semibold break-words">
              {current.title}
            </h1>
          </div>
          <StatusChip
            status={historical ? current.status : article.status}
            label={
              historical
                ? `Version ${current.version}`
                : statuses[article.status]
            }
          />
        </div>
        <p className="text-sm text-(--ds-text-2)">
          {historical
            ? `Historical version ${current.version}`
            : `${statuses[article.status]} · Version ${current.version}`}
        </p>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-(--ds-line) bg-(--ds-line) text-sm sm:grid-cols-4">
          {[
            ['Category', current.category.name],
            [
              'Published version',
              article.publishedVersion
                ? `Version ${article.publishedVersion}`
                : 'Not published',
            ],
            [
              'Last reviewed',
              article.lastReviewedAt
                ? article.lastReviewedAt.slice(0, 10)
                : 'Not yet reviewed',
            ],
            ['Updated', article.updatedAt?.slice(0, 10) ?? 'Not recorded'],
          ].map(([label, value]) => (
            <div key={label} className="grid gap-0.5 bg-white px-3 py-2.5">
              <dt className="text-[0.6875rem] font-semibold tracking-wide text-(--ds-text-3) uppercase">
                {label}
              </dt>
              <dd className="font-semibold break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {historical && (
          <Link
            href={back}
            className="inline-flex min-h-11 items-center font-semibold text-(--ds-forest-800) underline underline-offset-4"
          >
            Return to current version
          </Link>
        )}
      </header>
      {current.reason && (
        <p className="mb-2 rounded-xl border-l-4 border-(--ds-copper-500) bg-(--ds-copper-100) px-4 py-3 break-words whitespace-pre-wrap text-(--ds-copper-ink)">
          Review reason: {current.reason}
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="grid min-w-0 gap-4">
          <section className="rounded-2xl border border-(--ds-line) bg-white p-4 sm:p-5">
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
                Private preview
              </summary>
              <Preview item={current} />
            </details>
            {article.published &&
              article.published.version !== current.version && (
                <details className="mt-2 border-t border-(--ds-line) pt-2">
                  <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
                    Published version {article.published.version}
                  </summary>
                  <Preview item={article.published} />
                </details>
              )}
          </section>
          {active && current.status !== 'IN_REVIEW' && (
            <section className="rounded-2xl border border-(--ds-line) bg-white p-4 sm:p-5">
              <h2 className="font-display text-lg font-semibold">Edit draft</h2>
              <Editor article={article} terms={terms} />
            </section>
          )}
        </div>
        <aside className="grid min-w-0 gap-4 xl:sticky xl:top-20">
          {active && current.status === 'DRAFT' && (
            <form
              className={decision.form}
              action={moveArticle.bind(null, article.id, 'submit')}
            >
              <h2 className={decision.title}>Ready for review?</h2>
              <p className={decision.note}>
                Submitting locks this version for an independent reviewer.
              </p>
              <VersionFields article={article} />
              <div className={decision.actions}>
                <button className={decision.approve}>Submit for review</button>
              </div>
            </form>
          )}
          {active && current.status === 'IN_REVIEW' && (
            <DecisionForm
              className={decision.form}
              action={moveArticle.bind(null, article.id, 'decision')}
              destructive={{
                REJECTED: {
                  title: 'Reject this article version?',
                  body: 'This version will not be published. Any published version stays live, and the author sees your reason.',
                  confirm: 'Confirm rejection',
                },
              }}
            >
              <h2 className={decision.title}>Editorial decision</h2>
              <VersionFields article={article} />
              <label className={decision.field}>
                Decision
                <select
                  name="decision"
                  className={decision.control}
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
                <p className={decision.note}>
                  An independent reviewer must approve publication.
                </p>
              )}
              <label className={decision.field}>
                Reason (required for corrections or rejection)
                <textarea
                  className={decision.control}
                  name="reason"
                  rows={3}
                  maxLength={2000}
                />
              </label>
              <label className={decision.confirm}>
                <input type="checkbox" name="confirm" value="yes" required />{' '}
                Confirm decision
              </label>
              <div className={decision.actions}>
                <button className={decision.approve}>Save decision</button>
              </div>
            </DecisionForm>
          )}
          {active && article.publishedVersion !== null && (
            <DecisionForm
              className={decision.form}
              action={moveArticle.bind(null, article.id, 'archive')}
              destructive={{
                ARCHIVE: {
                  title: 'Archive this article?',
                  body: 'The article is removed from the public Knowledge Hub and any pending revision is withdrawn. The history is kept.',
                  confirm: 'Confirm archive',
                },
              }}
            >
              <h2 className={decision.title}>Archive</h2>
              <VersionFields article={article} />
              <label className={decision.confirm}>
                <input type="checkbox" name="confirm" value="yes" required />{' '}
                Confirm archive and withdraw any pending revision
              </label>
              <div className={decision.actions}>
                <button
                  name="decision"
                  value="ARCHIVE"
                  className={decision.danger}
                >
                  Archive article
                </button>
              </div>
            </DecisionForm>
          )}
          <section className="rounded-2xl border border-(--ds-line) bg-white p-4 sm:p-5">
            <h2 className="font-display text-lg font-semibold">
              Editorial history
            </h2>
            {article.archivedAt && (
              <p className="mt-2 text-sm break-words text-(--ds-text-2)">
                Archived {article.archivedAt} by {article.archivedById}
              </p>
            )}
            <ol className="mt-3 grid gap-3">
              {article.history.map((event) => (
                <li
                  key={event.version}
                  className="grid gap-1 border-l-2 border-(--ds-line-strong) pl-3 text-sm break-words"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      className="inline-flex min-h-11 items-center font-semibold text-(--ds-forest-800) underline underline-offset-4"
                      href={`${back}?version=${event.version}`}
                    >
                      Version {event.version}
                    </Link>
                    <StatusChip
                      status={event.status}
                      label={
                        event.status === 'APPROVED'
                          ? 'Approved'
                          : event.status === 'WITHDRAWN'
                            ? 'Withdrawn'
                            : statuses[event.status]
                      }
                    />
                  </div>
                  <p className="text-(--ds-text-2)">Author {event.authorId}</p>
                  {event.submittedAt && (
                    <p className="text-(--ds-text-2)">
                      Submitted {utc(event.submittedAt)} by{' '}
                      {event.submittedById}
                    </p>
                  )}
                  {event.reviewedAt && (
                    <p className="text-(--ds-text-2)">
                      Reviewed {utc(event.reviewedAt)} by {event.reviewerId}
                    </p>
                  )}
                  {event.reason && (
                    <p className="rounded-lg bg-(--ds-canvas) px-3 py-2 whitespace-pre-wrap">
                      {event.reason}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </>
  );
}

function Taxonomy({ terms }: { terms: Terms }) {
  return (
    <>
      <QueueHeader
        eyebrow="Editorial workspace"
        title="Categories and tags"
        description="Articles are filed under one category and any number of tags. Deactivating a term keeps existing articles but removes it from new choices."
      />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {(['categories', 'tags'] as const).map((kind) => (
          <section
            key={kind}
            aria-labelledby={`${kind}-title`}
            className="min-w-0 overflow-hidden rounded-2xl border border-(--ds-line) bg-white"
          >
            <div className="flex items-baseline justify-between gap-3 border-b border-(--ds-line) px-4 py-3">
              <h2
                id={`${kind}-title`}
                className="font-display text-lg font-semibold"
              >
                {kind === 'categories' ? 'Categories' : 'Tags'}
              </h2>
              <span className="text-xs font-semibold text-(--ds-text-3)">
                {terms[kind].filter((term) => term.active).length} active ·{' '}
                {terms[kind].length} total
              </span>
            </div>
            <form
              className="grid gap-3 border-b border-(--ds-line) bg-(--ds-canvas) px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
              action={saveTerm.bind(null, kind, null)}
            >
              <label className={filterField}>
                Name
                <input
                  name="name"
                  className={filterControl}
                  required
                  maxLength={100}
                />
              </label>
              <label className={filterField}>
                Slug
                <input
                  name="slug"
                  className={filterControl}
                  required
                  maxLength={100}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                />
              </label>
              <button className={decision.approve}>
                {kind === 'categories' ? 'Create category' : 'Create tag'}
              </button>
            </form>
            {terms[kind].length ? (
              <ul>
                {terms[kind].map((term) => (
                  <li
                    key={term.id}
                    className="border-b border-(--ds-line) last:border-b-0"
                  >
                    <form
                      className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end"
                      action={saveTerm.bind(null, kind, term.id)}
                    >
                      <label className={`${filterField} break-words`}>
                        Name for {term.slug}
                        <input
                          className={filterControl}
                          name="name"
                          required
                          maxLength={100}
                          defaultValue={term.name}
                        />
                      </label>
                      <label className={decision.confirm}>
                        <input
                          type="checkbox"
                          name="active"
                          value="yes"
                          defaultChecked={term.active}
                        />{' '}
                        Active
                      </label>
                      <button className={decision.secondary}>
                        Save changes
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-6 text-sm text-(--ds-text-2)">
                {kind === 'categories'
                  ? 'No categories yet. Create one above before saving an article.'
                  : 'No tags yet. Tags are optional.'}
              </p>
            )}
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
      <Link
        className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-(--ds-text-2) no-underline hover:text-(--ds-text)"
        href={root}
      >
        <ArrowLeft size={14} aria-hidden="true" />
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
