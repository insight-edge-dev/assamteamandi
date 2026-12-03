import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import {
  CaseFacts,
  CaseLayout,
  decision,
  DetailHeader,
  FilterBar,
  filterControl,
  filterField,
  Panel,
  QueueDate,
  QueueEmpty,
  QueueHeader,
  QueuePager,
  QueueTable,
  StatusChip,
} from '../../../components/queue';
import {
  adminApplicationRequest,
  currentAdmin,
} from '../../../lib/admin-session';
import { changeCompany } from './actions';
import { SubmitButton } from './submit-button';

type CompanyPage = components['schemas']['CompanyLifecyclePageDto'];
type Company = components['schemas']['CompanyLifecycleDetailDto'];
const status = { APPROVED: 'Approved', SUSPENDED: 'Suspended' } as const;
const errors: Record<string, string> = {
  CONFIRMATION_REQUIRED: 'Confirm this action before saving.',
  COMPANY_LIFECYCLE_REASON: 'Enter a valid reason.',
  COMPANY_LIFECYCLE_CONFLICT:
    'The company changed. Review its current state before trying again.',
  COMPANY_LIFECYCLE_NOT_FOUND: 'The company is unavailable.',
};

function CompanyList({ data, q }: { data: CompanyPage; q: string }) {
  const pageLink = (page: number) =>
    `/companies?${new URLSearchParams({ q, page: String(page) })}`;
  return (
    <>
      <QueueHeader
        eyebrow="Manufacturers"
        title="Manufacturers"
        description="Published and suspended companies. Suspension hides a public profile without deleting it; every action needs a recorded reason."
        total={data.total}
        totalLabel={q ? 'matching' : 'companies'}
      />
      <FilterBar
        clearHref="/companies"
        active={Boolean(q)}
        submitLabel="Search"
      >
        <label className={filterField}>
          Company name
          <input
            className={filterControl}
            name="q"
            type="search"
            maxLength={100}
            defaultValue={q}
          />
        </label>
      </FilterBar>
      {data.items.length ? (
        <QueueTable
          caption="Manufacturers"
          firstColumn="Company"
          columns={['Publication']}
          rows={data.items.map((company) => ({
            key: company.id,
            href: `/companies/${company.id}`,
            title: company.publicName,
            cells: [
              <StatusChip
                key="status"
                status={company.status}
                label={status[company.status]}
              />,
            ],
          }))}
        />
      ) : (
        <QueueEmpty
          title="No published or suspended companies match this search."
          clearHref={q ? '/companies' : undefined}
        />
      )}
      <QueuePager
        label="Company pages"
        page={data.page}
        total={data.total}
        href={pageLink}
        previousLabel="Previous"
        nextLabel="Next"
        noun="companies"
      />
    </>
  );
}

function CompanyDetail({
  company,
  error,
}: {
  company: Company;
  error?: string;
}) {
  const suspend = company.status === 'APPROVED';
  const label = suspend ? 'Suspend company' : 'Reactivate company';
  return (
    <>
      <DetailHeader
        backHref="/companies"
        backLabel="Back to manufacturers"
        eyebrow="Manufacturer"
        title={company.publicName}
        status={company.status}
      />
      {error && (
        <p role="alert" className={decision.alert}>
          {Object.hasOwn(errors, error)
            ? errors[error]
            : 'The action could not be recorded.'}
        </p>
      )}
      <CaseLayout
        rail={
          <>
            <CaseFacts
              title="Company"
              facts={[
                { label: 'Publication', value: status[company.status] },
                {
                  label: 'Published since',
                  value: <QueueDate value={company.publishedAt} />,
                },
                {
                  label: 'Public profile',
                  value: suspend
                    ? `/companies/${company.slug}`
                    : 'Hidden while suspended',
                },
              ]}
            />
            <form
              className={decision.form}
              action={changeCompany.bind(
                null,
                company.id,
                suspend ? 'suspend' : 'reactivate',
              )}
            >
              <h2 className={decision.title}>{label}</h2>
              <p className="text-sm font-semibold">
                Current status: {status[company.status]}
              </p>
              <input type="hidden" name="version" value={company.version} />
              <input
                type="hidden"
                name="expectedStatus"
                value={company.status}
              />
              <label className={decision.field}>
                Reason
                <textarea
                  name="reason"
                  className={decision.control}
                  rows={3}
                  required
                  maxLength={2000}
                />
              </label>
              <label className={decision.confirm}>
                <input type="checkbox" name="confirm" value="yes" required />
                {suspend
                  ? 'Confirm suspension and cancellation of existing supplier enquiries'
                  : 'Confirm reactivation of eligible approved listings'}
              </label>
              <div className={decision.actions}>
                <SubmitButton label={label} />
              </div>
            </form>
          </>
        }
      >
        <Panel title="What this action does" id="consequences-title">
          {suspend ? (
            <ul className="grid gap-2 text-sm text-(--ds-text-2)">
              <li>
                The public profile and its listings are hidden from the
                Marketplace. Nothing is deleted.
              </li>
              <li>Existing supplier enquiries are cancelled.</li>
              <li>
                Publication approval and business verification records stay in
                place; reactivation restores eligible approved listings.
              </li>
              <li>The reason is recorded in the status history below.</li>
            </ul>
          ) : (
            <ul className="grid gap-2 text-sm text-(--ds-text-2)">
              <li>
                The public profile returns to the Marketplace with its eligible
                approved listings.
              </li>
              <li>
                Nothing is re-reviewed automatically; pending reviews keep their
                own state.
              </li>
              <li>The reason is recorded in the status history below.</li>
            </ul>
          )}
        </Panel>
        <Panel title="Company status history" id="history-title">
          {company.history.length ? (
            <ol className="grid gap-3">
              {company.history.map((event) => (
                <li
                  className="grid gap-1 border-l-2 border-(--ds-line-strong) pl-3 text-sm break-words"
                  key={event.id}
                >
                  <p className="font-semibold">
                    {status[event.previousStatus]} →{' '}
                    {status[event.resultingStatus]}
                  </p>
                  <p className="text-(--ds-text-2)">
                    <time dateTime={event.createdAt}>{event.createdAt}</time> ·
                    Administrator {event.actorId}
                  </p>
                  <p className="rounded-lg bg-(--ds-canvas) px-3 py-2 whitespace-pre-wrap">
                    {event.reason}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-(--ds-text-2)">
              No suspension or reactivation recorded.
            </p>
          )}
        </Panel>
      </CaseLayout>
    </>
  );
}

export default async function Companies({
  params,
  searchParams,
}: {
  params: Promise<{ company?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { company = [] } = await params;
  const [id] = company;
  if (company.length > 1 || (id && !/^[0-9a-f-]{36}$/i.test(id))) notFound();
  const admin = await currentAdmin();
  if (!admin) redirect('/login');
  const query = await searchParams;
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
  const requested = Number(query.page ?? 1);
  const page =
    Number.isInteger(requested) && requested > 0 && requested <= 10000
      ? requested
      : 1;
  const response = await adminApplicationRequest(
    id
      ? `companies/${id}`
      : `companies?${new URLSearchParams({ q, page: String(page) })}`,
  );
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('Company management is unavailable.');
  return (
    <AdminShell admin={admin} section="companies">
      {id ? (
        <CompanyDetail
          company={(await response.json()) as Company}
          error={typeof query.error === 'string' ? query.error : undefined}
        />
      ) : (
        <CompanyList data={(await response.json()) as CompanyPage} q={q} />
      )}
    </AdminShell>
  );
}
