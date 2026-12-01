import {
  deploymentEnvironment,
  isVerified,
  publicOrganizationWhere,
} from '../src/discovery/public-policy';

describe('public visibility safe defaults', () => {
  const originalNode = process.env.NODE_ENV;
  const originalDeployment = process.env.DEPLOYMENT_ENV;
  afterEach(() => {
    if (originalNode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNode;
    if (originalDeployment === undefined) delete process.env.DEPLOYMENT_ENV;
    else process.env.DEPLOYMENT_ENV = originalDeployment;
  });
  it('fails closed for production when deployment environment is omitted', () => {
    delete process.env.DEPLOYMENT_ENV;
    process.env.NODE_ENV = 'production';
    expect(deploymentEnvironment()).toBe('production');
    expect(publicOrganizationWhere()).toHaveProperty('isDemo', false);
  });
  it('allows explicitly non-production demo discovery', () => {
    process.env.DEPLOYMENT_ENV = 'staging';
    expect(publicOrganizationWhere()).not.toHaveProperty('isDemo');
  });
  it('requires current verified dates and never verifies a demo', () => {
    const approval = {
      status: 'APPROVED',
      reviewedAt: new Date('2020-01-01'),
      expiresAt: new Date('2999-01-01'),
      revokedAt: null,
    };
    const row = {
      isDemo: false,
      status: 'APPROVED',
      publishedAt: new Date('2020-01-01'),
      verificationCases: [approval],
    };
    expect(isVerified(row)).toBe(true);
    expect(isVerified({ ...row, isDemo: true })).toBe(false);
    expect(isVerified({ ...row, status: 'SUSPENDED' })).toBe(false);
    expect(isVerified({ ...row, verificationCases: [] })).toBe(false);
    expect(
      isVerified({
        ...row,
        verificationCases: [{ ...approval, expiresAt: new Date('2021-01-01') }],
      }),
    ).toBe(false);
    expect(
      isVerified({
        ...row,
        verificationCases: [
          { ...approval, reviewedAt: new Date('2999-01-01') },
        ],
      }),
    ).toBe(false);
    expect(
      isVerified({
        ...row,
        verificationCases: [{ ...approval, revokedAt: new Date() }],
      }),
    ).toBe(false);
  });
});
