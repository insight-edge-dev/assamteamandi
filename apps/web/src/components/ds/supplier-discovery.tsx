import {
  ApiError,
  getCompanies,
  getTaxonomy,
  getTeas,
  queryString,
  type SearchParams,
  type Taxonomy,
} from '../../lib/api';
import { Unavailable } from '../ui';
import { CompareTray } from '../mk/compare';
import {
  MarketDiscovery,
  type IndexEntry,
  type MarketConfig,
} from '../mk/market-discovery';
import { GradeMark, SupplierRecord, TeaCard } from '../mk/records';
import { gradeLongName } from '../../lib/tea-imagery';
import m from '../mk/market.module.css';

// S78: /companies and /teas render on the Marketplace kit (components/mk).
// The S65 Discovery shell in ./discovery stays for learn and rates (Stage M2).

/**
 * Live counts for an index (districts, grades): one `limit=1` request per
 * option with the other active filters kept. A failed count shows no number
 * rather than a wrong one.
 */
async function countsFor(
  options: { slug: string; name: string }[],
  query: URLSearchParams,
  key: string,
  fetcher: (q: string) => Promise<{ total: number }>,
): Promise<IndexEntry[]> {
  return Promise.all(
    options.map(async (option) => {
      const q = new URLSearchParams(query);
      for (const k of ['page', 'limit', 'sort']) q.delete(k);
      q.set(key, option.slug);
      q.set('limit', '1');
      const count = await fetcher(q.toString()).then(
        (r) => r.total,
        () => null,
      );
      return { slug: option.slug, name: option.name, count };
    }),
  );
}

const verification = {
  title: 'Verification',
  name: 'verified',
  allLabel: 'All suppliers',
  options: [
    { slug: 'true', name: 'Business verified' },
    { slug: 'false', name: 'Not verified' },
  ],
};

function nameIn(options: { slug: string; name: string }[], value: string) {
  return options.find((option) => option.slug === value)?.name ?? value;
}

/** Builds a URL query from only the keys a route has always accepted. */
function pick(params: SearchParams, keys: string[]) {
  return queryString(Object.fromEntries(keys.map((key) => [key, params[key]])));
}

async function load<T>(fetcher: () => Promise<T>) {
  try {
    return { data: await fetcher() };
  } catch (error) {
    return {
      error: (
        <Unavailable
          invalid={error instanceof ApiError && error.status === 422}
        />
      ),
    };
  }
}

const companyKeys = [
  'q',
  'role',
  'region',
  'specialization',
  'processing',
  'verified',
  'location',
  'sort',
  'page',
  'limit',
];

function companyConfig(taxonomy: Taxonomy): MarketConfig {
  return {
    path: '/companies',
    crumb: 'Companies',
    kicker: 'Supplier directory',
    title: 'Tea suppliers',
    lede: 'Manufacturers, estates and traders across Assam. Filter by district, tea and processing, then open a profile to contact the supplier directly.',
    search: {
      id: 'company-search',
      label: 'Company name',
      placeholder: 'Search by company name',
    },
    quick: {
      title: 'Business type',
      name: 'role',
      allLabel: 'All types',
      options: taxonomy.roles,
    },
    // Region is the counted district index under the masthead.
    facets: [
      {
        title: 'Tea specialization',
        name: 'specialization',
        options: taxonomy.teaTypes,
      },
      {
        title: 'Processing',
        name: 'processing',
        options: taxonomy.processingMethods,
      },
      verification,
    ],
    textFacet: {
      name: 'location',
      title: 'City or location',
      placeholder: 'e.g. Jorhat',
    },
    labelFor: (key, value) =>
      ({
        q: `“${value}”`,
        role: nameIn(taxonomy.roles, value),
        region: nameIn(taxonomy.regions, value),
        specialization: nameIn(taxonomy.teaTypes, value),
        processing: nameIn(taxonomy.processingMethods, value),
        verified: value === 'true' ? 'Business verified' : 'Not verified',
        location: value,
      })[key] ?? null,
    noun: ['company', 'companies'],
    resultsLabel: 'Company results',
    emptyAction: { href: '/rates', label: 'See wholesale rates' },
    unpublished: {
      title: 'The first suppliers are still to come.',
      body: 'Assam Tea Mandi is in early access. A business appears here only after its details have been independently reviewed, and none has been published yet.',
    },
  };
}

export async function SupplierDiscovery({ params }: { params: SearchParams }) {
  const query = pick(params, companyKeys);
  const result = await load(() =>
    Promise.all([getTaxonomy(), getCompanies(query.toString())]),
  );
  if (!result.data) return result.error;
  const [taxonomy, page] = result.data;
  const districts = await countsFor(
    taxonomy.regions,
    query,
    'region',
    getCompanies,
  );
  const config: MarketConfig = {
    ...companyConfig(taxonomy),
    index: {
      title: 'Browse by district',
      name: 'region',
      entries: districts.filter(
        (d) => d.count !== 0 || query.get('region') === d.slug,
      ),
    },
    note: 'Verification is a separate check from publication. Contact details open after you sign in.',
  };
  return (
    <MarketDiscovery
      config={config}
      query={query}
      total={page.total}
      page={page.page}
      pages={page.pages}
    >
      {page.items.length ? (
        <ul className={m.records} aria-label="Suppliers">
          {page.items.map((company) => (
            <SupplierRecord key={company.id} company={company} />
          ))}
        </ul>
      ) : null}
    </MarketDiscovery>
  );
}

const teaKeys = [
  'q',
  'type',
  'grade',
  'processing',
  'origin',
  'role',
  'verified',
  'company',
  'sort',
  'page',
  'limit',
];

function teaConfig(
  taxonomy: Taxonomy,
  supplierName: string | undefined,
): MarketConfig {
  return {
    path: '/teas',
    crumb: 'Teas',
    kicker: 'Tea catalog',
    title: 'Tea catalog',
    lede: 'Published teas from Assam suppliers. Compare grade, processing and origin side by side; every listing names the business behind it.',
    search: {
      id: 'tea-search',
      label: 'Tea or supplier name',
      placeholder: 'Search teas or suppliers',
    },
    quick: {
      title: 'Tea type',
      name: 'type',
      allLabel: 'All teas',
      options: taxonomy.teaTypes,
    },
    facets: [
      {
        title: 'Processing',
        name: 'processing',
        options: taxonomy.processingMethods,
      },
      { title: 'Origin', name: 'origin', options: taxonomy.regions },
      { title: 'Supplier type', name: 'role', options: taxonomy.roles },
      verification,
    ],
    labelFor: (key, value) =>
      ({
        q: `“${value}”`,
        type: nameIn(taxonomy.teaTypes, value),
        grade: `Grade ${nameIn(taxonomy.grades, value)}`,
        processing: nameIn(taxonomy.processingMethods, value),
        origin: nameIn(taxonomy.regions, value),
        role: nameIn(taxonomy.roles, value),
        verified: value === 'true' ? 'Business verified' : 'Not verified',
        company: `Supplier: ${supplierName ?? value}`,
      })[key] ?? null,
    noun: ['tea', 'teas'],
    resultsLabel: 'Tea results',
    emptyAction: { href: '/companies', label: 'Browse suppliers' },
    unpublished: {
      title: 'The first teas are still to come.',
      body: 'Assam Tea Mandi is in early access. Teas are listed by reviewed suppliers, with grade, processing and origin, and none has been published yet.',
    },
  };
}

export async function TeaDiscovery({ params }: { params: SearchParams }) {
  const query = pick(params, teaKeys);
  const result = await load(() =>
    Promise.all([getTaxonomy(), getTeas(query.toString())]),
  );
  if (!result.data) return result.error;
  const [taxonomy, page] = result.data;
  const company = query.get('company');
  const supplierName = company
    ? page.items.find((tea) => tea.supplier.slug === company)?.supplier
        .publicName
    : undefined;
  // Index labels spell out the trade name (Broken Pekoe); the mark keeps the
  // short code buyers see on cards (BP).
  const grades = (
    await countsFor(taxonomy.grades, query, 'grade', getTeas)
  ).map((entry) => ({ ...entry, name: gradeLongName(entry) ?? entry.name }));
  const codeOf = (slug: string) =>
    taxonomy.grades.find((g) => g.slug === slug)?.name ?? slug;
  const config: MarketConfig = {
    ...teaConfig(taxonomy, supplierName),
    index: {
      title: 'Grade',
      name: 'grade',
      entries: grades,
      // GradeMark is decorative (aria-hidden), so the trade code buyers search
      // by is repeated for assistive technology when it differs from the name.
      mark: (slug, name) => {
        const code = codeOf(slug);
        return (
          <>
            <GradeMark
              grade={{ slug, name: code }}
              process={slug === 'whole-leaf' ? 'orthodox' : 'ctc'}
              size="sm"
            />
            {code.toLowerCase() !== name.toLowerCase() && (
              <span className="sr-only">{code}, </span>
            )}
          </>
        );
      },
    },
    note: 'Representative images and concept visuals show the kind of leaf, not a supplier’s own lot.',
  };
  return (
    <MarketDiscovery
      config={config}
      query={query}
      total={page.total}
      page={page.page}
      pages={page.pages}
      after={<CompareTray />}
    >
      {page.items.length ? (
        <ul className={m.teas} aria-label="Teas">
          {page.items.map((tea) => (
            <TeaCard key={tea.id} tea={tea} />
          ))}
        </ul>
      ) : null}
    </MarketDiscovery>
  );
}
