import Link from 'next/link';
import { ArrowLeft } from '@phosphor-icons/react/ssr';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import {
  CaseFacts,
  CaseLayout,
  FilterBar,
  Panel,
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
import {
  adminApplicationRequest,
  currentAdmin,
} from '../../../lib/admin-session';
import { moveRate, publishImport, saveRate } from './actions';
import { ImportClient } from './import-client';

type List = components['schemas']['ReferenceRateListDto'];
type Rate = components['schemas']['ReferenceRateDto'];
type Detail = components['schemas']['ReferenceRateDetailDto'];
type Options = components['schemas']['ReferenceRateOptionsDto'];
type State = Rate['state'];

const root = '/reference-rates';
const uuid = /^[0-9a-f-]{36}$/i;
const pageSize = 50;
const control = `${filterControl} mt-1`;
const link = 'inline-flex min-h-11 items-center underline underline-offset-4';

const states: Record<State, { chip: string; label: string; note: string }> = {
  DRAFT: { chip: 'DRAFT', label: 'Draft', note: 'Not visible to the public.' },
  SCHEDULED: {
    chip: 'PENDING',
    label: 'Scheduled',
    note: 'Published; appears when its validity starts.',
  },
  CURRENT: {
    chip: 'PUBLISHED',
    label: 'Current',
    note: 'Shown on the public rate board and homepage.',
  },
  EXPIRED: {
    chip: 'EXPIRED',
    label: 'Expired',
    note: 'Validity ended. Shown only under past references.',
  },
  ARCHIVED: { chip: 'ARCHIVED', label: 'Archived', note: 'Hidden everywhere.' },
};

const errors: Record<string, string> = {
  REFERENCE_RATE_CONFLICT:
    'Someone changed this rate. The latest version is shown; check it and try again.',
  REFERENCE_RATE_PRICE:
    'Enter a price per kg above ₹0 with at most two decimals.',
  REFERENCE_RATE_QUANTITY:
    'Enter a positive quantity in kg, or leave it empty.',
  REFERENCE_RATE_DATES:
    'Check the dates: valid until must follow valid from, validity can be at most 92 days, and the observed date cannot be in the future.',
  REFERENCE_RATE_SOURCE: 'Enter the name of the source.',
  REFERENCE_RATE_SOURCE_URL:
    'Enter the source address as a full http:// or https:// link.',
  REFERENCE_RATE_TEXT: 'Use plain text, without markup or formulas.',
  REFERENCE_RATE_LOT:
    'Use letters, numbers, dots, slashes or dashes for the lot.',
  REFERENCE_RATE_GRADE: 'Enter a grade code such as BOP, BP or PD.',
  REFERENCE_RATE_TEA_TYPE: 'Choose an available tea type.',
  REFERENCE_RATE_EXPIRED:
    'An expired rate cannot be published or kept published as current.',
  REFERENCE_RATE_ARCHIVED: 'Restore this rate before editing it.',
  REFERENCE_RATE_STATE: 'That action is not available for this rate now.',
  CONFIRMATION_REQUIRED: 'Tick the confirmation box before continuing.',
};

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const price = (value: string) => inr.format(Number(value));
const dateLabel = (value: string) =>
  new Date(`${value}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const validity = (rate: Pick<Rate, 'validFrom' | 'validUntil'>) =>
  `${dateLabel(rate.validFrom)} – ${dateLabel(rate.validUntil)}`;

async function read<T>(endpoint: `reference-rates${string}`): Promise<T> {
  const response = await adminApplicationRequest(endpoint);
  if (response.status === 403) redirect('/unauthorized');
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('Reference rates are unavailable.');
  return response.json() as Promise<T>;
}

function Banner({ error }: { error: string }) {
  if (!error) return null;
  return (
    <p role="alert" className={`${decision.alert} my-4`}>
      {Object.hasOwn(errors, error)
        ? errors[error]
        : 'The change could not be saved. Check the values and try again.'}
    </p>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="status"
      className="my-4 rounded-lg border border-(--ds-line) bg-(--ds-fill) px-4 py-3 text-sm"
    >
      {children}
    </p>
  );
}

function RateList({
  data,
  filters,
  query,
}: {
  data: List;
  filters: {
    q: string;
    state: string;
    grade: string;
    sort: string;
    importId: string;
  };
  query: { error: string; published: string; skipped: string };
}) {
  const page = (index: number) =>
    `${root}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), page: String(index) })}`;
  const filtered = Boolean(
    filters.q || filters.state || filters.grade || filters.importId,
  );
  const drafts = data.items.filter((rate) => rate.state === 'DRAFT').length;
  return (
    <>
      <QueueHeader
        eyebrow="Pricing"
        title="Wholesale reference rates"
        description="Dated prices observed from named external sources. They are shown publicly as attributed references, never as a listed supplier's quote or as stock held here. Supplier-published rates are reviewed separately in Rate Reviews."
        total={data.total}
        totalLabel={filtered ? 'matching' : 'rates'}
      >
        <nav className="flex flex-wrap gap-2" aria-label="Rate tools">
          <Link href={`${root}/new`} className={decision.approve}>
            Add a rate
          </Link>
          <Link href={`${root}/import`} className={decision.secondary}>
            Import CSV
          </Link>
        </nav>
      </QueueHeader>
      <Banner error={query.error} />
      {query.published && (
        <Notice>
          Published {query.published}{' '}
          {query.published === '1' ? 'rate' : 'rates'}
          {Number(query.skipped) > 0 &&
            `; ${query.skipped} expired ${query.skipped === '1' ? 'draft was' : 'drafts were'} left unpublished`}
          .
        </Notice>
      )}
      {filters.importId && (
        <section
          className="my-4 grid gap-3 rounded-xl border border-(--ds-line) p-4"
          aria-labelledby="batch-title"
        >
          <h2 id="batch-title" className="font-display text-lg font-semibold">
            Imported batch
          </h2>
          <p className="text-sm">
            Showing rates from one CSV import. Check them, then publish every
            draft in the batch that is still valid.
          </p>
          {drafts > 0 ? (
            <form
              action={publishImport.bind(null, filters.importId)}
              className="flex flex-wrap items-center gap-3"
            >
              <label className={decision.confirm}>
                <input type="checkbox" name="confirm" value="yes" required /> I
                checked these {drafts} drafts against the source
              </label>
              <button className={decision.approve}>Publish batch</button>
            </form>
          ) : (
            <p className="text-sm text-(--ds-text-2)">
              No drafts left in this batch.
            </p>
          )}
        </section>
      )}
      <FilterBar clearHref={root} active={filtered}>
        <label className={filterField}>
          Search grade, lot or source
          <input
            className={filterControl}
            name="q"
            type="search"
            maxLength={80}
            defaultValue={filters.q}
          />
        </label>
        <label className={filterField}>
          Status
          <select
            name="state"
            className={filterControl}
            defaultValue={filters.state}
          >
            <option value="">All</option>
            {Object.entries(states).map(([key, { label }]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className={filterField}>
          Grade code
          <input
            className={filterControl}
            name="grade"
            maxLength={30}
            defaultValue={filters.grade}
          />
        </label>
        <label className={filterField}>
          Sort
          <select
            name="sort"
            className={filterControl}
            defaultValue={filters.sort}
          >
            <option value="updated">Recently updated</option>
            <option value="price-desc">Price, high to low</option>
            <option value="price-asc">Price, low to high</option>
            <option value="valid-until">Expiring soonest</option>
          </select>
        </label>
        {filters.importId && (
          <input type="hidden" name="importId" value={filters.importId} />
        )}
      </FilterBar>
      {data.items.length === 0 ? (
        <QueueEmpty
          title={
            filtered ? 'No rates match these filters' : 'No reference rates yet'
          }
          detail={
            filtered
              ? undefined
              : 'Add a rate or import a CSV. New rates stay private as drafts until you publish them.'
          }
          clearHref={filtered ? root : undefined}
        />
      ) : (
        <>
          <QueueTable
            caption="Wholesale reference rates"
            firstColumn="Grade and lot"
            columns={[
              'Price per kg',
              'Source',
              'Validity',
              'Status',
              'Updated',
            ]}
            rows={data.items.map((rate) => ({
              key: rate.id,
              href: `${root}/${rate.id}`,
              title: `${rate.gradeCode}${rate.lotCode ? ` · ${rate.lotCode}` : ''}`,
              subtitle: rate.gradeName ?? undefined,
              cells: [
                <span key="p" className="font-semibold tabular-nums">
                  {price(rate.priceInrPerKg)}
                </span>,
                rate.sourceName,
                <span key="v" className="tabular-nums">
                  {validity(rate)}
                </span>,
                <StatusChip
                  key="s"
                  status={states[rate.state].chip}
                  label={states[rate.state].label}
                />,
                <QueueDate key="u" value={rate.updatedAt} age />,
              ],
            }))}
          />
          <QueuePager
            label="Reference rate pages"
            page={data.page}
            total={data.total}
            pageSize={pageSize}
            href={page}
            noun="rates"
          />
        </>
      )}
    </>
  );
}

function Editor({ rate, options }: { rate?: Detail; options: Options }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form
      className="grid max-w-3xl gap-5 text-sm font-semibold"
      action={saveRate.bind(null, rate?.id ?? null)}
    >
      {rate && (
        <input type="hidden" name="lockVersion" value={rate.lockVersion} />
      )}
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-1 font-display text-lg">Source</legend>
        <label className="grid gap-1">
          Source name
          <input
            name="sourceName"
            className={control}
            required
            minLength={2}
            maxLength={160}
            list="known-sources"
            defaultValue={rate?.sourceName ?? options.sources[0]?.name}
          />
          <datalist id="known-sources">
            {options.sources.map((s) => (
              <option key={s.url} value={s.name} />
            ))}
          </datalist>
        </label>
        <label className="grid gap-1">
          Source address
          <input
            name="sourceUrl"
            type="url"
            className={control}
            required
            maxLength={1000}
            placeholder="https://"
            defaultValue={rate?.sourceUrl ?? options.sources[0]?.url}
          />
        </label>
        <label className="grid gap-1">
          Date observed
          <input
            name="observedOn"
            type="date"
            className={control}
            required
            max={today}
            defaultValue={rate?.observedOn ?? today}
          />
        </label>
        <label className="grid gap-1">
          Lot or SKU at the source (optional)
          <input
            name="lotCode"
            className={control}
            maxLength={60}
            pattern="[A-Za-z0-9][A-Za-z0-9._/\-]*"
            defaultValue={rate?.lotCode ?? ''}
          />
        </label>
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-1 font-display text-lg">Tea and price</legend>
        <label className="grid gap-1">
          Grade code
          <input
            name="gradeCode"
            className={`${control} uppercase`}
            required
            maxLength={30}
            defaultValue={rate?.gradeCode}
          />
        </label>
        <label className="grid gap-1">
          Grade name (optional)
          <input
            name="gradeName"
            className={control}
            maxLength={80}
            placeholder="Broken Orange Pekoe"
            defaultValue={rate?.gradeName ?? ''}
          />
        </label>
        <label className="grid gap-1">
          Tea type (optional)
          <select
            name="teaType"
            className={control}
            defaultValue={rate?.teaType?.slug ?? ''}
          >
            <option value="">Not specified</option>
            {options.teaTypes.map((t) => (
              <option key={t.id} value={t.slug}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Price, ₹ per kg
          <input
            name="priceInrPerKg"
            inputMode="decimal"
            className={`${control} tabular-nums`}
            required
            pattern="\d{1,6}(\.\d{1,2})?"
            defaultValue={rate?.priceInrPerKg}
          />
        </label>
        <label className="grid gap-1">
          Quantity reported by the source, kg (optional)
          <input
            name="quantityKg"
            inputMode="decimal"
            className={`${control} tabular-nums`}
            pattern="\d{1,9}(\.\d{1,3})?"
            defaultValue={rate?.quantityKg ?? ''}
          />
        </label>
        <label className="grid gap-1">
          Source&apos;s own quality description (optional)
          <input
            name="qualityNote"
            className={control}
            maxLength={80}
            defaultValue={rate?.qualityNote ?? ''}
          />
        </label>
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-1 font-display text-lg">Validity</legend>
        <label className="grid gap-1">
          Valid from
          <input
            name="validFrom"
            type="date"
            className={control}
            required
            defaultValue={rate?.validFrom}
          />
        </label>
        <label className="grid gap-1">
          Valid until
          <input
            name="validUntil"
            type="date"
            className={control}
            required
            defaultValue={rate?.validUntil}
          />
        </label>
        <p className="text-xs font-normal text-(--ds-text-2) sm:col-span-2">
          After &ldquo;valid until&rdquo;, the public board stops showing the
          rate as current automatically.
        </p>
      </fieldset>
      <label className="grid gap-1">
        Editorial note (optional, shown publicly)
        <textarea
          name="editorialNote"
          className={control}
          rows={2}
          maxLength={1000}
          defaultValue={rate?.editorialNote ?? ''}
        />
      </label>
      <div>
        <button className={decision.approve}>
          {rate ? 'Save changes' : 'Save as draft'}
        </button>
      </div>
    </form>
  );
}

/** How the rate will read on the public board (same facts, same labels). */
function Preview({ rate }: { rate: Detail }) {
  return (
    <div className="grid gap-3 rounded-xl border border-(--ds-line) bg-(--ds-surface) p-4 sm:grid-cols-[1fr_auto] sm:items-center">
      <div className="grid gap-1">
        <p className="text-xs font-semibold tracking-wide text-(--ds-text-3) uppercase">
          External reference · {rate.sourceName}
        </p>
        <p className="font-display text-2xl font-semibold">
          {rate.gradeCode}
          {rate.gradeName && (
            <span className="ml-2 text-base font-normal text-(--ds-text-2)">
              {rate.gradeName}
            </span>
          )}
        </p>
        <p className="text-sm text-(--ds-text-2)">
          {[
            rate.lotCode && `Lot ${rate.lotCode}`,
            rate.teaType?.name,
            rate.quantityKg &&
              `${Number(rate.quantityKg).toLocaleString('en-IN')} kg listed by the source`,
            rate.qualityNote && `Source description: ${rate.qualityNote}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <p className="text-sm tabular-nums">
          Observed {dateLabel(rate.observedOn)} · Valid {validity(rate)}
        </p>
        {rate.editorialNote && <p className="text-sm">{rate.editorialNote}</p>}
      </div>
      <p className="font-display text-3xl font-semibold tabular-nums">
        {price(rate.priceInrPerKg)}
        <span className="ml-1 text-sm font-normal text-(--ds-text-2)">/kg</span>
      </p>
    </div>
  );
}

const actionLabels: Record<string, string> = {
  CREATED: 'Created',
  IMPORTED: 'Imported from CSV',
  UPDATED: 'Edited',
  PUBLISHED: 'Published',
  UNPUBLISHED: 'Unpublished',
  ARCHIVED: 'Archived',
  RESTORED: 'Restored to draft',
};

function History({ items }: { items: Detail['history'] }) {
  return (
    <ol className="grid gap-3">
      {items.map((event) => {
        const changes = Object.entries(event.changes ?? {}).filter(
          ([key]) => !['importId', 'line', 'status'].includes(key),
        );
        return (
          <li
            key={event.id}
            className="border-l-2 border-(--ds-line) pl-3 text-sm"
          >
            <p className="font-semibold">
              {actionLabels[event.action] ?? event.action}
            </p>
            <p className="text-(--ds-text-2)">
              {event.actor.fullName} ·{' '}
              {new Date(event.createdAt).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
                timeZone: 'Asia/Kolkata',
              })}{' '}
              IST
            </p>
            {event.action === 'UPDATED' && changes.length > 0 && (
              <ul className="mt-1 grid gap-0.5">
                {changes.map(([field, pair]) => {
                  const [before, after] = Array.isArray(pair)
                    ? pair
                    : [null, pair];
                  return (
                    <li key={field} className="break-words">
                      <span className="font-medium">{field}</span>:{' '}
                      {String(before ?? '—')} → {String(after ?? '—')}
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Move({
  rate,
  action,
  label,
  confirm,
  tone = 'secondary',
}: {
  rate: Detail;
  action: 'publish' | 'unpublish' | 'archive' | 'restore';
  label: string;
  confirm?: string;
  tone?: 'approve' | 'secondary' | 'danger';
}) {
  return (
    <form action={moveRate.bind(null, rate.id, action)} className="grid gap-2">
      <input type="hidden" name="lockVersion" value={rate.lockVersion} />
      {confirm && (
        <label className={decision.confirm}>
          <input type="checkbox" name="confirm" value="yes" required />{' '}
          {confirm}
        </label>
      )}
      <button className={decision[tone]}>{label}</button>
    </form>
  );
}

function RateDetail({
  rate,
  options,
  query,
}: {
  rate: Detail;
  options: Options;
  query: { error: string; saved: string; done: string };
}) {
  const state = states[rate.state];
  const expired = rate.validUntil < new Date().toISOString().slice(0, 10);
  const done: Record<string, string> = {
    publish: 'Published. The public board now shows this rate.',
    unpublish: 'Unpublished. The rate is a private draft again.',
    archive: 'Archived. The rate is hidden everywhere.',
    restore: 'Restored as a draft.',
  };
  return (
    <>
      <header className="mb-4 grid gap-2">
        <p className="text-xs font-semibold tracking-wide text-(--ds-text-3) uppercase">
          Reference rate{rate.lotCode ? ` · ${rate.lotCode}` : ''}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="font-display text-3xl font-semibold">
            {rate.gradeCode} · {price(rate.priceInrPerKg)}/kg
          </h1>
          <StatusChip status={state.chip} label={state.label} />
        </div>
        <p className="text-sm text-(--ds-text-2)">{state.note}</p>
      </header>
      <Banner error={query.error} />
      {query.saved && <Notice>Saved.</Notice>}
      {query.done && done[query.done] && <Notice>{done[query.done]}</Notice>}
      <CaseLayout
        rail={
          <>
            <CaseFacts
              title="Record"
              facts={[
                {
                  label: 'Source',
                  value: (
                    <a
                      className={link}
                      href={rate.sourceUrl}
                      rel="noopener noreferrer nofollow"
                      target="_blank"
                    >
                      {rate.sourceName}
                    </a>
                  ),
                },
                { label: 'Observed', value: dateLabel(rate.observedOn) },
                { label: 'Validity', value: validity(rate) },
                { label: 'Created by', value: rate.createdBy.fullName },
                { label: 'Last edited by', value: rate.updatedBy.fullName },
                {
                  label: 'Origin',
                  value: rate.importId ? (
                    <Link
                      className={link}
                      href={`${root}?importId=${rate.importId}`}
                    >
                      CSV import
                    </Link>
                  ) : (
                    'Entered manually'
                  ),
                },
              ]}
            />
            <section className="grid gap-3" aria-label="Publication">
              {rate.status === 'DRAFT' &&
                (expired ? (
                  <p className="text-sm">
                    Its validity has ended, so it cannot be published as
                    current. Update the dates or archive it.
                  </p>
                ) : (
                  <Move
                    rate={rate}
                    action="publish"
                    label="Publish"
                    tone="approve"
                    confirm="I checked the price, grade and dates against the source"
                  />
                ))}
              {rate.status === 'PUBLISHED' && (
                <Move
                  rate={rate}
                  action="unpublish"
                  label="Unpublish"
                  confirm="Remove this rate from the public board"
                />
              )}
              {rate.status !== 'ARCHIVED' && (
                <Move
                  rate={rate}
                  action="archive"
                  label="Archive"
                  tone="danger"
                  confirm="Hide this rate everywhere"
                />
              )}
              {rate.status === 'ARCHIVED' && (
                <Move rate={rate} action="restore" label="Restore as draft" />
              )}
            </section>
            <Panel title="Change history" id="history">
              <History items={rate.history} />
            </Panel>
          </>
        }
      >
        <Panel title="Public preview" id="preview">
          <Preview rate={rate} />
        </Panel>
        {rate.status !== 'ARCHIVED' && (
          <Panel title="Edit" id="edit">
            {rate.status === 'PUBLISHED' && (
              <p className="mb-3 text-sm">
                This rate is public. Saved changes appear on the board
                immediately and are recorded in the history.
              </p>
            )}
            <Editor rate={rate} options={options} />
          </Panel>
        )}
      </CaseLayout>
    </>
  );
}

export default async function ReferenceRates({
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
    (segment && !['new', 'import'].includes(segment) && !uuid.test(segment))
  )
    notFound();
  const admin = await currentAdmin();
  if (!admin) redirect('/login');
  const query = await searchParams;
  const clean = (key: string) =>
    typeof query[key] === 'string' ? query[key].trim().slice(0, 100) : '';

  if (!segment) {
    const state = clean('state');
    const sort = clean('sort');
    const importId = clean('importId');
    const page = Number(clean('page') || 1);
    const filters = {
      q: clean('q').slice(0, 80),
      state: Object.hasOwn(states, state) ? state : '',
      grade: clean('grade').slice(0, 30),
      sort: ['updated', 'price-asc', 'price-desc', 'valid-until'].includes(sort)
        ? sort
        : 'updated',
      importId: uuid.test(importId) ? importId : '',
    };
    const search = new URLSearchParams({
      page: String(
        Number.isInteger(page) && page > 0 && page <= 1000 ? page : 1,
      ),
      limit: String(pageSize),
    });
    Object.entries(filters).forEach(([key, value]) => {
      if (value) search.set(key, value);
    });
    const data = await read<List>(`reference-rates?${search}`);
    return (
      <AdminShell admin={admin} section="reference-rates">
        <RateList
          data={data}
          filters={filters}
          query={{
            error: clean('error'),
            published: /^\d{1,4}$/.test(clean('published'))
              ? clean('published')
              : '',
            skipped: /^\d{1,4}$/.test(clean('skipped'))
              ? clean('skipped')
              : '0',
          }}
        />
      </AdminShell>
    );
  }

  const options = read<Options>('reference-rates/options');
  const back = (
    <Link
      className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-(--ds-text-2) no-underline hover:text-(--ds-text)"
      href={root}
    >
      <ArrowLeft size={14} aria-hidden="true" />
      Back to reference rates
    </Link>
  );
  if (segment === 'import')
    return (
      <AdminShell admin={admin} section="reference-rates">
        {back}
        <h1 className="mb-2 font-display text-3xl font-semibold">
          Import rates from CSV
        </h1>
        <p className="mb-6 max-w-3xl text-sm">
          Check the file first: nothing is saved until you confirm. Imported
          rows become drafts, so you can review them before publishing.
        </p>
        <ImportClient />
      </AdminShell>
    );
  const [choices, rate] = await Promise.all([
    options,
    segment === 'new' ? null : read<Detail>(`reference-rates/${segment}`),
  ]);
  return (
    <AdminShell admin={admin} section="reference-rates">
      {back}
      {rate ? (
        <RateDetail
          rate={rate}
          options={choices}
          query={{
            error: clean('error'),
            saved: clean('saved'),
            done: clean('done'),
          }}
        />
      ) : (
        <>
          <h1 className="mb-2 font-display text-3xl font-semibold">
            Add a reference rate
          </h1>
          <p className="mb-6 max-w-3xl text-sm">
            Record a price exactly as the source published it. The rate is saved
            as a private draft; publish it after checking.
          </p>
          <Banner error={clean('error')} />
          <Editor options={choices} />
        </>
      )}
    </AdminShell>
  );
}
