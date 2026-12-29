import { isProduction } from './api';

/**
 * Business facts printed on the legal and support pages. Only the owner can
 * supply them, so every unknown stays null and is shown as missing: never
 * fill one with a guess.
 */
export const business: Record<
  | 'operator'
  | 'address'
  | 'supportEmail'
  | 'grievanceContact'
  | 'jurisdiction'
  | 'hostingRegion'
  | 'logRetention',
  { label: string; value: string | null }
> = {
  operator: { label: 'legal or business name of the operator', value: null },
  address: { label: 'postal address', value: null },
  supportEmail: { label: 'monitored support email', value: null },
  grievanceContact: {
    label: 'name of the privacy and complaints contact',
    value: null,
  },
  jurisdiction: { label: 'governing law and courts', value: null },
  hostingRegion: { label: 'country where the server is located', value: null },
  // Read from the server on 29 December 2026: daily rotation, 14 kept.
  logRetention: {
    label: 'how long server logs are kept',
    value: 'about 15 days',
  },
};

/** Set by the owner's approval of the final text, e.g. '2027-01-05'. */
export const legalApprovedOn: string | null = null;

/** Draft legal pages can never reach production: they answer 404 there. */
export function legalPagesReady(): boolean {
  return (
    legalApprovedOn !== null &&
    Object.values(business).every(({ value }) => value !== null)
  );
}

export function legalPagesVisible(): boolean {
  return legalPagesReady() || !isProduction();
}
