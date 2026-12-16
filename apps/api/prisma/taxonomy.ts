import type { Prisma } from '../src/generated/prisma/client';

/*
 * Production reference taxonomy (S81).
 *
 * This is the approved Assam/India-first classification set (D-01) that the
 * platform has used since Phase 1. It was previously created only by the demo
 * seed. It contains classifications only: no suppliers, teas, users,
 * administrators, passwords, rates or verification records.
 *
 * Identity is the slug (unique in every table). The bootstrap creates missing
 * rows and never updates an existing row, so names, descriptions, ordering and
 * active flags that an operator has changed are preserved, and a deactivated
 * term is not silently reactivated.
 */

export const TAXONOMY_VERSION = '2026-12-09.1';

export const businessRoles = [
  ['manufacturer', 'Manufacturer'],
  ['estate', 'Estate'],
  ['factory', 'Factory'],
  ['wholesaler', 'Wholesaler'],
  ['exporter', 'Exporter'],
  ['distributor', 'Distributor'],
  ['brand', 'Brand'],
  ['bulk-supplier', 'Bulk supplier'],
] as const;

export const teaTypes = [
  ['black', 'Black tea', 'Explore black tea products and suppliers.'],
  ['green', 'Green tea', 'Explore green tea products and suppliers.'],
  [
    'white',
    'White tea',
    'Browse the white tea category. Product availability depends on supplier listings.',
  ],
] as const;

export const processingMethods = [
  ['ctc', 'CTC'],
  ['orthodox', 'Orthodox'],
] as const;

export const grades = [
  ['bop', 'BOP'],
  ['bp', 'BP'],
  ['dust', 'Dust'],
  ['whole-leaf', 'Whole leaf'],
] as const;

type RegionSeed = {
  slug: string;
  name: string;
  parent: string | null;
  description: string;
};

/** Parents are listed before their children. */
export const regions: readonly RegionSeed[] = [
  {
    slug: 'india',
    name: 'India',
    parent: null,
    description: 'Discover tea businesses by region across India.',
  },
  {
    slug: 'assam',
    name: 'Assam',
    parent: 'india',
    description: 'Browse tea businesses and their catalogs from Assam.',
  },
  ...(
    [
      ['dibrugarh', 'Dibrugarh'],
      ['jorhat', 'Jorhat'],
      ['guwahati', 'Guwahati'],
      ['tinsukia', 'Tinsukia'],
      ['sivasagar', 'Sivasagar'],
      ['tezpur', 'Tezpur'],
    ] as const
  ).map(([slug, name]) => ({
    slug,
    name,
    parent: 'assam',
    description: `Explore ${name} company profiles and their tea catalogs.`,
  })),
];

export type TaxonomyKind =
  'businessRole' | 'teaType' | 'processingMethod' | 'grade' | 'region';

export type TaxonomyReport = {
  version: string;
  created: Record<TaxonomyKind, string[]>;
  existing: Record<TaxonomyKind, string[]>;
  /** Existing rows that differ from the reference; reported, never changed. */
  warnings: string[];
};

const empty = (): Record<TaxonomyKind, string[]> => ({
  businessRole: [],
  teaType: [],
  processingMethod: [],
  grade: [],
  region: [],
});

/**
 * Creates missing taxonomy rows. Run it inside a transaction so a failure
 * leaves the database unchanged. `dryRun` reports without writing.
 */
export async function bootstrapTaxonomy(
  db: Prisma.TransactionClient,
  { dryRun = false }: { dryRun?: boolean } = {},
): Promise<TaxonomyReport> {
  const report: TaxonomyReport = {
    version: TAXONOMY_VERSION,
    created: empty(),
    existing: empty(),
    warnings: [],
  };
  const note = (kind: TaxonomyKind, slug: string, found: boolean) =>
    report[found ? 'existing' : 'created'][kind].push(slug);

  for (const [sortOrder, [slug, name]] of businessRoles.entries()) {
    const found = await db.businessRole.findUnique({ where: { slug } });
    note('businessRole', slug, Boolean(found));
    if (!found && !dryRun)
      await db.businessRole.create({ data: { slug, name, sortOrder } });
  }
  for (const [sortOrder, [slug, name, description]] of teaTypes.entries()) {
    const found = await db.teaType.findUnique({ where: { slug } });
    note('teaType', slug, Boolean(found));
    if (!found && !dryRun)
      await db.teaType.create({
        data: { slug, name, description, sortOrder },
      });
  }
  for (const [sortOrder, [slug, name]] of processingMethods.entries()) {
    const found = await db.processingMethod.findUnique({ where: { slug } });
    note('processingMethod', slug, Boolean(found));
    if (!found && !dryRun)
      await db.processingMethod.create({ data: { slug, name, sortOrder } });
  }
  for (const [sortOrder, [slug, name]] of grades.entries()) {
    const found = await db.grade.findUnique({ where: { slug } });
    note('grade', slug, Boolean(found));
    if (!found && !dryRun)
      await db.grade.create({ data: { slug, name, sortOrder } });
  }

  const regionIds = new Map<string, string | undefined>();
  for (const [sortOrder, region] of regions.entries()) {
    const found = await db.region.findUnique({
      where: { slug: region.slug },
      include: { parent: { select: { slug: true } } },
    });
    note('region', region.slug, Boolean(found));
    if (found) {
      regionIds.set(region.slug, found.id);
      if ((found.parent?.slug ?? null) !== region.parent)
        report.warnings.push(
          `Region "${region.slug}" has parent "${found.parent?.slug ?? 'none'}", reference expects "${region.parent ?? 'none'}"; left unchanged.`,
        );
      continue;
    }
    const parentId = region.parent ? regionIds.get(region.parent) : null;
    if (region.parent && !parentId && !dryRun)
      throw new Error(`Parent region "${region.parent}" is missing.`);
    if (dryRun) {
      regionIds.set(region.slug, undefined);
      continue;
    }
    const created = await db.region.create({
      data: {
        slug: region.slug,
        name: region.name,
        countryCode: 'IN',
        description: region.description,
        parentId: parentId ?? null,
        sortOrder,
      },
    });
    regionIds.set(region.slug, created.id);
  }
  return report;
}
