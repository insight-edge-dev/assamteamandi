import { isProduction } from '../../lib/api';

/**
 * S75 visual identities for the eight fictional demo suppliers.
 *
 * Each identity is derived only from the seeded record: business role,
 * district and processing method. Nothing here describes a real facility,
 * history, capacity or certification. Real (non-demo) suppliers never get a
 * generated identity: they show their own approved media or a neutral frame.
 */
export type Motif =
  | 'rollers'
  | 'rows'
  | 'ledger'
  | 'river'
  | 'meridian'
  | 'veins'
  | 'chevrons'
  | 'strands';

export type Identity = {
  /** Background of plates and trade cards. */
  ground: string;
  /** Linework, particle tint and labels. */
  ink: string;
  /** Single accent used for the grade code and highlights. */
  accent: string;
  motif: Motif;
  /** One-line art direction, documented in the brand system. */
  direction: string;
};

const identities: Record<string, Identity> = {
  'borpathar-leaf-works': {
    ground: '#ece6d6',
    ink: '#1d2421',
    accent: '#b5741f',
    motif: 'rollers',
    direction: 'CTC factory role: the toothed roller, read as engraving',
  },
  'namrup-tea-collective': {
    ground: '#e4ecdf',
    ink: '#183f35',
    accent: '#5d8a61',
    motif: 'rows',
    direction: 'Estate role: contour rows of a garden seen from above',
  },
  'jorhat-tea-traders': {
    ground: '#f2e7dc',
    ink: '#5a2f15',
    accent: '#c17b48',
    motif: 'ledger',
    direction: 'Wholesale role: the ruled trade ledger',
  },
  'brahmaputra-tea-house': {
    ground: '#e1ebdd',
    ink: '#183f35',
    accent: '#3a6644',
    motif: 'river',
    direction: 'Brand role in Guwahati: river current linework',
  },
  'tinsukia-tea-exchange': {
    ground: '#e3e6df',
    ink: '#0f2a23',
    accent: '#a8781c',
    motif: 'meridian',
    direction: 'Export-focused role: meridian lines, no credentials implied',
  },
  'sivasagar-leaf-company': {
    ground: '#eef0e2',
    ink: '#2c4a2f',
    accent: '#77a17a',
    motif: 'veins',
    direction: 'Estate and maker of green tea: leaf venation',
  },
  'tezpur-tea-supply': {
    ground: '#efe6d9',
    ink: '#4a3420',
    accent: '#87461d',
    motif: 'chevrons',
    direction: 'Distribution role: stacked chevrons of moving stock',
  },
  'upper-assam-tea-studio': {
    ground: '#f3ead2',
    ink: '#183f35',
    accent: '#c08a1e',
    motif: 'strands',
    direction: 'Brand and maker of orthodox leaf: twisted strand linework',
  },
};

const neutral: Identity = {
  ground: '#eef0e8',
  ink: '#1d2421',
  accent: '#3a6644',
  motif: 'rows',
  direction: 'Neutral frame for suppliers without a demo identity',
};

export function identityFor(supplier: { slug: string; isDemo: boolean }) {
  if (
    supplier.isDemo &&
    !isProduction() &&
    Object.hasOwn(identities, supplier.slug)
  )
    return { ...identities[supplier.slug]!, demo: true as const };
  return { ...neutral, demo: false as const };
}

export const demoIdentityTable = Object.entries(identities);
