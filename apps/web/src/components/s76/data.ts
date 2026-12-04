import 'server-only';
import {
  getCompanies,
  getTaxonomy,
  getTeas,
  type Company,
  type Taxonomy,
  type Tea,
} from '../../lib/api';

export type S76Data = {
  companies: Company[];
  teas: Tea[];
  taxonomy: Taxonomy;
  companyTotal: number;
  teaTotal: number;
  /** True when every listed supplier is a fictional demo record. */
  allDemo: boolean;
};

/**
 * Read-only public catalog data for the S76 prototypes. Uses the same public
 * endpoints as the Marketplace; nothing is written. Returns null when the
 * API is unavailable so each concept can show its own failure state.
 */
export async function loadS76(): Promise<S76Data | null> {
  try {
    const [companies, teas, taxonomy] = await Promise.all([
      getCompanies('limit=50'),
      getTeas('limit=50'),
      getTaxonomy(),
    ]);
    return {
      companies: companies.items,
      teas: teas.items,
      taxonomy,
      companyTotal: companies.total,
      teaTotal: teas.total,
      allDemo:
        companies.items.length > 0 && companies.items.every((c) => c.isDemo),
    };
  } catch {
    return null;
  }
}

/** Counts of listed teas by a key, highest first. */
export function countBy<T>(items: T[], key: (item: T) => string | undefined) {
  const map = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    if (k) map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}
