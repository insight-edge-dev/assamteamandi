import { validateEnvironment } from '../src/config/environment';

const valid = {
  WEB_BASE_URL: 'http://localhost:3000',
  API_BASE_URL: 'http://localhost:4000',
  DATABASE_URL: 'postgresql://local:secret@localhost:5432/assam_tea_mandi',
};

describe('environment validation', () => {
  it('accepts local configuration and coerces a valid port', () => {
    expect(validateEnvironment({ ...valid, API_PORT: '4001' }).API_PORT).toBe(
      4001,
    );
  });
  it.each([
    { DATABASE_URL: '' },
    { DATABASE_URL: 'https://example.com' },
    { WEB_BASE_URL: 'javascript:alert(1)' },
    { API_PORT: '0' },
    { API_PORT: '65536' },
  ])('rejects malformed required configuration', (override) => {
    expect(() => validateEnvironment({ ...valid, ...override })).toThrow(
      'Invalid environment variables:',
    );
  });
  it('never echoes credentials in validation errors', () => {
    expect(() =>
      validateEnvironment({ ...valid, DATABASE_URL: 'secret-value' }),
    ).toThrow('Invalid environment variables: DATABASE_URL');
  });
  it('requires an explicit deployment stage for a production build', () => {
    // Without it, production-only checks (such as SMTP delivery) never run.
    expect(() =>
      validateEnvironment({ ...valid, NODE_ENV: 'production' }),
    ).toThrow('Invalid environment variables: DEPLOYMENT_ENV');
    expect(() =>
      validateEnvironment({
        ...valid,
        NODE_ENV: 'production',
        DEPLOYMENT_ENV: 'test',
      }),
    ).not.toThrow();
  });
  describe('production origins', () => {
    const production = {
      ...valid,
      DEPLOYMENT_ENV: 'production',
      WEB_BASE_URL: 'https://assamteamandi.com',
      API_BASE_URL: 'https://api.assamteamandi.com',
      ADMIN_BASE_URL: 'https://admin.assamteamandi.com',
    };
    it('accepts the official marketplace, admin and API origins', () => {
      expect(validateEnvironment(production).WEB_BASE_URL).toBe(
        'https://assamteamandi.com',
      );
    });
    it.each([
      ['WEB_BASE_URL', 'https://assammandi.com'],
      ['WEB_BASE_URL', 'http://assamteamandi.com'],
      ['WEB_BASE_URL', 'https://www.assamteamandi.com'],
      ['API_BASE_URL', 'https://assamteamandi.com'],
      ['API_BASE_URL', 'http://localhost:4000'],
      ['ADMIN_BASE_URL', 'https://admin.assammandi.com'],
      ['ADMIN_BASE_URL', undefined],
    ])(
      'rejects %s=%s in production, naming only the variable',
      (name, value) => {
        expect(() =>
          validateEnvironment({ ...production, [name]: value }),
        ).toThrow(`Invalid environment variables: ${name}`);
      },
    );
    it('leaves staging and local hosts configurable', () => {
      expect(() =>
        validateEnvironment({
          ...production,
          DEPLOYMENT_ENV: 'staging',
          WEB_BASE_URL: 'https://staging.example.invalid',
          ADMIN_BASE_URL: undefined,
        }),
      ).not.toThrow();
    });
  });
});
