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
import { ProductCard, SupplierList, SupplierRow } from './cards';
import { Discovery, type DiscoveryConfig } from './discovery';
import styles from './discovery.module.css';

export { DiscoverySkeleton } from './discovery';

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

function companyConfig(taxonomy: Taxonomy): DiscoveryConfig {
  return {
    path: '/companies',
    crumb: 'Companies',
    title: 'Tea suppliers',
    lede: 'Manufacturers, estates and trade partners. Filter by what you buy, then contact suppliers directly.',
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
    facets: [
      { title: 'Region', name: 'region', options: taxonomy.regions },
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
    emptyAction: { href: '/teas', label: 'Browse the tea catalog' },
  };
}

export async function SupplierDiscovery({ params }: { params: SearchParams }) {
  const query = pick(params, companyKeys);
  const result = await load(() =>
    Promise.all([getTaxonomy(), getCompanies(query.toString())]),
  );
  if (!result.data) return result.error;
  const [taxonomy, page] = result.data;
  return (
    <Discovery
      config={companyConfig(taxonomy)}
      query={query}
      total={page.total}
      page={page.page}
      pages={page.pages}
    >
      {page.items.length ? (
        <SupplierList label="Suppliers">
          {page.items.map((company) => (
            <SupplierRow key={company.id} company={company} />
          ))}
        </SupplierList>
      ) : null}
    </Discovery>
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
): DiscoveryConfig {
  return {
    path: '/teas',
    crumb: 'Teas',
    title: 'Tea catalog',
    lede: 'Compare grades, processing and origin. Every listing names the business that makes or supplies it.',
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
      { title: 'Grade', name: 'grade', options: taxonomy.grades },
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
  return (
    <Discovery
      config={teaConfig(taxonomy, supplierName)}
      query={query}
      total={page.total}
      page={page.page}
      pages={page.pages}
    >
      {page.items.length ? (
        <div className={styles.productGrid}>
          {page.items.map((tea) => (
            <ProductCard key={tea.id} tea={tea} heading="h2" />
          ))}
        </div>
      ) : null}
    </Discovery>
  );
}
