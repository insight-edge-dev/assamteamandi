import {
  notificationTemplates,
  safeDestination,
} from '../src/account/notifications';

/*
 * S82 notification templates: every type has a fixed category and email
 * policy, security types are always delivered, and business decisions are
 * the only ones marked for the S83 Studio decision email.
 */
describe('notification templates', () => {
  const entries = Object.entries(notificationTemplates);

  it('marks every security notice for the fixed security email, and only those', () => {
    // Sign-outs the account holder starts from Security are not emailed.
    const userInitiated = ['SESSIONS_REVOKED'];
    for (const [type, template] of entries) {
      if (template.category === 'SECURITY' && !userInitiated.includes(type))
        expect([type, template.email]).toEqual([type, 'security-notice']);
      if (template.email === 'security-notice')
        expect([type, template.category]).toEqual([type, 'SECURITY']);
    }
  });

  it('prepares decision emails for business owners only, with no promotional email', () => {
    const decisions = entries
      .filter(([, template]) => template.email === 'studio-decision')
      .map(([type]) => type)
      .sort();
    expect(decisions).toEqual([
      'BUSINESS_VERIFICATION_UPDATED',
      'CORRECTION_REQUESTED',
      'ORGANIZATION_STATUS_CHANGED',
      'PUBLICATION_APPROVED',
      'PUBLICATION_REJECTED',
      'SUPPLIER_QUOTE_UNPUBLISHED',
    ]);
    for (const [, template] of entries)
      if (
        template.category === 'PRODUCT_UPDATES' ||
        template.category === 'EDUCATIONAL'
      )
        expect(template.email).toBe('in-app-only');
  });

  it('renders bounded plain text from parameters', () => {
    const hostile = `<script>alert(1)</script>\u0000 ${'x'.repeat(500)}`;
    for (const [, template] of entries) {
      const params = { company: hostile, product: hostile, reason: hostile };
      for (const text of [template.title(params), template.message(params)])
        expect(text.length).toBeLessThan(1200);
    }
    expect(
      notificationTemplates.ACCOUNT_DELETION_UPDATED.title({
        outcome: 'rejected',
      }),
    ).toBe('Account deletion not approved');
  });

  it('allows only internal destinations', () => {
    for (const bad of [
      'https://evil.example.invalid/account',
      '//evil.example.invalid',
      '/account/../admin',
      '/account?next=//evil',
      '/admin',
      'javascript:alert(1)',
    ])
      expect(safeDestination(bad)).toBeNull();
    expect(safeDestination('/account/security')).toBe('/account/security');
  });
});
