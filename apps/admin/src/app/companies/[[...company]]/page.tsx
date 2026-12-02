import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { AdminShell } from '../../../components/admin-shell';
import {
  FilterBar,
  QueueEmpty,
  QueueHeader,
  QueuePager,
  QueueTable,
  StatusChip,
  filterControl,
  filterField,
} from '../../../components/queue';
import {
  adminApplicationRequest,
  currentAdmin,
} from '../../../lib/admin-session';
import { changeCompany } from './actions';
import { SubmitButton } from './submit-button';

type CompanyPage = components['schemas']['CompanyLifecyclePageDto'];
type Company = components['schemas']['CompanyLifecycleDetailDto'];
const link = 'underline underline-offset-4';
const control =
  'mt-1 block min-h-11 w-full border border-forest/30 bg-white px-2';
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
      <Link href="/companies" className={`${link} mb-4 inline-block`}>
        Back to manufacturers
      </Link>
      <h1 className="break-words font-display text-3xl">
        {company.publicName}
      </h1>
      <p className="mt-2 font-semibold">
        Current status: {status[company.status]}
      </p>
      {error && (
        <p role="alert" className="mt-4 border-l-4 border-clay bg-sage p-4">
          {Object.hasOwn(errors, error)
            ? errors[error]
            : 'The action could not be recorded.'}
        </p>
      )}
      <form
        className="mt-6 max-w-xl space-y-4 border-t border-forest/20 pt-4"
        action={changeCompany.bind(
          null,
          company.id,
          suspend ? 'suspend' : 'reactivate',
        )}
      >
        <input type="hidden" name="version" value={company.version} />
        <input type="hidden" name="expectedStatus" value={company.status} />
        <label className="block text-sm font-semibold">
          Reason
          <textarea
            name="reason"
            className={control}
            rows={3}
            required
            maxLength={2000}
          />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="confirm" value="yes" required />
          {suspend
            ? 'Confirm suspension and cancellation of existing supplier enquiries'
            : 'Confirm reactivation of eligible approved listings'}
        </label>
        <SubmitButton label={label} />
      </form>
      <section className="mt-8 border-t border-forest/20 pt-4">
        <h2 className="font-display text-xl">Company status history</h2>
        {company.history.length ? (
          <ol className="mt-2 divide-y divide-forest/20">
            {company.history.map((event) => (
              <li className="break-words py-3 text-sm" key={event.id}>
                <p className="font-semibold">
                  {status[event.previousStatus]} →{' '}
                  {status[event.resultingStatus]}
                </p>
                <p>
                  <time dateTime={event.createdAt}>{event.createdAt}</time> ·
                  Administrator {event.actorId}
                </p>
                <p className="whitespace-pre-wrap">{event.reason}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm">
            No suspension or reactivation recorded.
          </p>
        )}
      </section>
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
