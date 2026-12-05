import { ApiProblem } from '../common/api-problem';
import { deploymentEnvironment } from '../discovery/public-policy';
import type { ReferenceRateQueryDto } from './reference-rate.dto';

/*
 * LOCAL PRESENTATION SNAPSHOT: development only, never production.
 *
 * Ten asking prices published by a third-party seller in its weekly bulletin.
 * The owner supplied them for the 7 December 2026 executive presentation.
 * They are external references, not offers from any supplier listed on Assam
 * Tea Mandi. No stock, images, certifications or purchase links are attached.
 *
 * The public reference endpoint serves this snapshot only when
 *  1. NODE_ENV and DEPLOYMENT_ENV are both exactly "development"
 *     (test, staging and production never see it),
 *  2. REFERENCE_RATE_SNAPSHOT is not "disabled", and
 *  3. no ReferenceRate has ever been published (any validity).
 * As soon as an administrator publishes one real record, the snapshot steps
 * aside entirely, so the two can never appear together or duplicate.
 * Validity follows the same Asia/Kolkata calendar rule as real records: from
 * 9 December 2026 these rows appear only under expired references.
 */

export const LOCAL_REFERENCE_SNAPSHOT_SOURCE = {
  name: 'Assam Tea Sellers',
  url: 'https://www.assamteasellers.in/assam-tea-weekly-price.php',
  observedOn: '2026-12-02',
  validFrom: '2026-12-02',
  validUntil: '2026-12-08',
} as const;

type SnapshotRow = {
  lotCode: string;
  gradeCode: string;
  priceInrPerKg: string;
};

export const LOCAL_REFERENCE_SNAPSHOT: readonly SnapshotRow[] = [
  { lotCode: 'ATS01', gradeCode: 'BPS', priceInrPerKg: '176.00' },
  { lotCode: 'ATS05', gradeCode: 'BOP', priceInrPerKg: '370.00' },
  { lotCode: 'ATS22', gradeCode: 'BOPSM', priceInrPerKg: '257.00' },
  { lotCode: 'ATS39', gradeCode: 'BOPSM1', priceInrPerKg: '166.00' },
  { lotCode: 'ATS40', gradeCode: 'BP', priceInrPerKg: '257.00' },
  { lotCode: 'ATS49', gradeCode: 'BP1', priceInrPerKg: '159.00' },
  { lotCode: 'ATS50', gradeCode: 'PF', priceInrPerKg: '308.00' },
  { lotCode: 'ATS54', gradeCode: 'PF1', priceInrPerKg: '177.00' },
  { lotCode: 'ATS55', gradeCode: 'OF', priceInrPerKg: '230.00' },
  { lotCode: 'ATS64', gradeCode: 'D', priceInrPerKg: '227.00' },
];

export function referenceSnapshotEnabled() {
  return (
    deploymentEnvironment() === 'development' &&
    process.env.NODE_ENV === 'development' &&
    process.env.REFERENCE_RATE_SNAPSHOT !== 'disabled'
  );
}

const source = LOCAL_REFERENCE_SNAPSHOT_SOURCE;

function item(row: SnapshotRow, index: number, today: string) {
  return {
    // Stable, clearly non-database identifiers.
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    sourceName: source.name,
    sourceUrl: source.url,
    lotCode: row.lotCode,
    teaType: null,
    gradeCode: row.gradeCode,
    gradeName: null,
    priceInrPerKg: row.priceInrPerKg,
    currency: 'INR' as const,
    quantityKg: null,
    qualityNote: null,
    editorialNote: null,
    observedOn: source.observedOn,
    validFrom: source.validFrom,
    validUntil: source.validUntil,
    current: source.validFrom <= today && today <= source.validUntil,
  };
}

/** Same filters, sorts, paging and summary as the database path. */
export function snapshotPage(query: ReferenceRateQueryDto, today: string) {
  if (
    query.min !== undefined &&
    query.max !== undefined &&
    query.min > query.max
  )
    throw new ApiProblem(
      'REFERENCE_RATE_RANGE',
      'The minimum price must not exceed the maximum.',
      422,
    );
  const all = LOCAL_REFERENCE_SNAPSHOT.map((row, i) => item(row, i, today));
  const period = all.filter((r) =>
    query.period === 'past' ? source.validUntil < today : r.current,
  );
  const q = query.q?.trim().toLowerCase();
  const grade = query.grade?.trim().toLowerCase();
  const filtered = period.filter(
    (r) =>
      (!q ||
        [r.gradeCode, r.lotCode, r.sourceName].some((v) =>
          v.toLowerCase().includes(q),
        )) &&
      (!grade || r.gradeCode.toLowerCase() === grade) &&
      // Snapshot rows carry no tea type, so a type filter matches none.
      !query.type &&
      (!query.source || r.sourceName === query.source.trim()) &&
      (query.min === undefined || Number(r.priceInrPerKg) >= query.min) &&
      (query.max === undefined || Number(r.priceInrPerKg) <= query.max),
  );
  const price = (r: (typeof all)[number]) => Number(r.priceInrPerKg);
  const sorted = [...filtered];
  if (query.sort === 'price-asc')
    sorted.sort(
      (a, b) => price(a) - price(b) || a.gradeCode.localeCompare(b.gradeCode),
    );
  else if (query.sort === 'price-desc')
    sorted.sort(
      (a, b) => price(b) - price(a) || a.gradeCode.localeCompare(b.gradeCode),
    );
  else if (query.sort === 'grade')
    sorted.sort(
      (a, b) => a.gradeCode.localeCompare(b.gradeCode) || price(b) - price(a),
    );
  const prices = period.map(price);
  const grades = new Map<string, number>();
  for (const r of period)
    grades.set(r.gradeCode, (grades.get(r.gradeCode) ?? 0) + 1);
  const start = (query.page - 1) * query.limit;
  return {
    page: query.page,
    limit: query.limit,
    total: sorted.length,
    pages: Math.ceil(sorted.length / query.limit),
    period: query.period,
    today,
    snapshot: true,
    items: sorted.slice(start, start + query.limit),
    summary: {
      total: period.length,
      minPrice: prices.length ? Math.min(...prices).toFixed(2) : null,
      maxPrice: prices.length ? Math.max(...prices).toFixed(2) : null,
      latestObservedOn: period.length ? source.observedOn : null,
      validFrom: period.length ? source.validFrom : null,
      validUntil: period.length ? source.validUntil : null,
      sources: period.length
        ? [{ name: source.name, url: source.url, count: period.length }]
        : [],
      grades: [...grades]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([code, count]) => ({ code, name: null, count })),
      teaTypes: [],
    },
  };
}
