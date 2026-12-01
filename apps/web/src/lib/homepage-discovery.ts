import { getCompanies, getTaxonomy, getTeas } from './api';

export async function getHomepageDiscovery() {
  const [taxonomy, companies, teas] = await Promise.all([
    getTaxonomy(),
    getCompanies('limit=3'),
    getTeas('limit=12'),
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
  return { taxonomy, companies, teas, featuredTeas };
}
