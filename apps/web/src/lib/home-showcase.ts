import type { Company } from './api';
import { getCompanies, getTaxonomy, getTeas } from './api';

/** A supplier worth featuring: published (the API returns only published) with a real catalog. */
const eligible = (company: Company) => company.productCount >= 2;

/** Public homepage data. Every count and record comes from the live API. */
export async function getHomeShowcase() {
  const [taxonomy, companies, teas] = await Promise.all([
    getTaxonomy(),
    getCompanies('limit=12&sort=recent'),
    getTeas('limit=12&sort=recent'),
  ]);
  const withCatalog = companies.items.filter(eligible);
  // Hero card and spotlight feature different suppliers when possible.
  const featured = withCatalog[0] ?? null;
  const spotlight = withCatalog[1] ?? withCatalog[0] ?? null;
  const more = withCatalog
    .filter((company) => company.id !== spotlight?.id)
    .slice(0, 4);
  const categoryQueries = [
    ...taxonomy.teaTypes.map((term) => ({ key: 'type', term })),
    ...taxonomy.processingMethods.map((term) => ({ key: 'processing', term })),
  ];
  const [counts, spotlightTeas] = await Promise.all([
    Promise.all(
      categoryQueries.map(async ({ key, term }) => ({
        key,
        term,
        total: (
          await getTeas(`${key}=${encodeURIComponent(term.slug)}&limit=1`)
        ).total,
      })),
    ),
    spotlight
      ? getTeas(`company=${encodeURIComponent(spotlight.slug)}&limit=3`).then(
          (page) => page.items,
        )
      : Promise.resolve([]),
  ]);
  const featuredTeas = teas.items
    .filter(
      (tea, index, items) =>
        items.findIndex(
          (candidate) =>
            candidate.teaType.id === tea.teaType.id &&
            candidate.grade?.id === tea.grade?.id &&
            candidate.processingMethod?.id === tea.processingMethod?.id,
        ) === index,
    )
    .slice(0, 4);
  return {
    taxonomy,
    companyTotal: companies.total,
    teaTotal: teas.total,
    featured,
    spotlight,
    spotlightTeas,
    more,
    featuredTeas,
    counts,
  };
}
