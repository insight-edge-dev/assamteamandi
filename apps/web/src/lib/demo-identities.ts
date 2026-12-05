import { isProduction } from './api';
import { demoCoverSlugs, demoTeaArtIds } from './demo-art.generated';

/**
 * S70 demonstration marks for the eight fictional demo suppliers.
 *
 * Original SVG artwork made for this project, mapped by the verified
 * organization IDs and slugs of the seeded demo records (checked against the
 * local API on 2 December 2026). These are display assets only: nothing is
 * written to the database, no publication or approval state changes, and the
 * mapping applies solely to records flagged `isDemo` outside production, where
 * it replaces the seeded initials-monogram placeholder (itself demo artwork;
 * it stays in the public media gallery). Real suppliers always show their own
 * approved logo or initials.
 *
 * Manifest: public/demo-media/manifest.json (same data, versioned).
 */
const demoMarks: Record<string, { organizationId: string; direction: string }> =
  {
    'borpathar-leaf-works': {
      organizationId: '5f83d1b0-14a7-4d1c-96cd-119405b4d40f',
      direction: 'Factory and manufacturer: industrial, precise',
    },
    'brahmaputra-tea-house': {
      organizationId: '9f64b21e-3b62-41cb-b5a0-8d5ec2ad8ddd',
      direction: 'Brand and wholesaler: editorial, river-inspired',
    },
    'jorhat-tea-traders': {
      organizationId: 'd7a9f236-8766-430c-878c-9a98f8290a5d',
      direction: 'Distributor and wholesaler: structured trade',
    },
    'namrup-tea-collective': {
      organizationId: 'dd27c888-01df-4919-be07-68f85311dbdb',
      direction: 'Estate and bulk supplier: agricultural',
    },
    'sivasagar-leaf-company': {
      organizationId: 'dc1cbb07-4967-4795-a90f-20e13b9f1211',
      direction: 'Estate and manufacturer: botanical heritage',
    },
    'tezpur-tea-supply': {
      organizationId: 'c017f923-7477-43bb-9ff4-d5d57778058b',
      direction: 'Distributor and bulk supplier: logistics',
    },
    'tinsukia-tea-exchange': {
      organizationId: '88e64649-0992-4adb-99a9-d442feade568',
      direction: 'Exporter and bulk supplier: international trade',
    },
    'upper-assam-tea-studio': {
      organizationId: 'f5324789-7657-46f0-a700-00f2a49b8179',
      direction: 'Brand and manufacturer: editorial product',
    },
  };

/**
 * Which set of demonstration marks to show.
 *
 * - 's78': the S78 hand-redrawn identities (design/assets/s78/demo-logos,
 *   copied to public/demo-media/suppliers-s78/). Provisional until the owner
 *   approves them visually.
 * - 's70': the original S70 marks in public/demo-media/suppliers/, kept
 *   unchanged.
 *
 * Revert by setting this to 's70'. To swap one company only, list its slug in
 * `s70Overrides`. Neither set is ever used for a non-demo supplier.
 */
const DEMO_MARK_SET: 's78' | 's70' = 's78';
const s70Overrides = new Set<string>([]);

/** Demonstration mark path for a demo supplier, or undefined. */
export function demoMark(supplier: { slug: string; isDemo: boolean }) {
  if (
    !supplier.isDemo ||
    isProduction() ||
    !Object.hasOwn(demoMarks, supplier.slug)
  )
    return undefined;
  const folder =
    DEMO_MARK_SET === 's78' && !s70Overrides.has(supplier.slug)
      ? 'suppliers-s78'
      : 'suppliers';
  return `/demo-media/${folder}/${supplier.slug}.svg`;
}

/**
 * Illustrative tea artwork (procedural SVG matched to processing and grade)
 * for demo products without a published photo. Not a product photograph.
 */
export function demoTeaArt(tea: { id: string; supplier: { isDemo: boolean } }) {
  if (!tea.supplier.isDemo || isProduction() || !demoTeaArtIds.has(tea.id))
    return undefined;
  return `/demo-media/teas/${tea.id}.svg`;
}

/** Abstract cover banner for a demo supplier profile. */
export function demoCover(supplier: { slug: string; isDemo: boolean }) {
  if (!supplier.isDemo || isProduction() || !demoCoverSlugs.has(supplier.slug))
    return undefined;
  return `/demo-media/covers/${supplier.slug}.svg`;
}
