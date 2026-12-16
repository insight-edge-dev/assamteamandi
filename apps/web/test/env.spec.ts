import { expect, test } from '@playwright/test';
import { validateWebEnvironment } from '../src/env';

const local = { NEXT_PUBLIC_API_BASE_URL: 'http://localhost:4000' };
const production = {
  DEPLOYMENT_ENV: 'production',
  WEB_BASE_URL: 'https://assamteamandi.com',
  NEXT_PUBLIC_API_BASE_URL: 'https://api.assamteamandi.com',
};

test('web environment accepts local and official production origins', () => {
  expect(() => validateWebEnvironment(local)).not.toThrow();
  expect(() => validateWebEnvironment(production)).not.toThrow();
  expect(() =>
    validateWebEnvironment({
      DEPLOYMENT_ENV: 'staging',
      WEB_BASE_URL: 'https://staging.example.invalid',
      NEXT_PUBLIC_API_BASE_URL: 'https://api.staging.example.invalid',
    }),
  ).not.toThrow();
});

test('web environment rejects unofficial production origins by name only', () => {
  for (const [name, value] of [
    ['WEB_BASE_URL', 'https://assammandi.com'],
    ['WEB_BASE_URL', undefined],
    ['NEXT_PUBLIC_API_BASE_URL', 'http://api.assamteamandi.com'],
    ['NEXT_PUBLIC_API_BASE_URL', 'https://assamteamandi.com/api'],
  ] as const) {
    expect(() =>
      validateWebEnvironment({ ...production, [name]: value }),
    ).toThrow(new RegExp(`^Invalid environment variables?: ${name}$`));
  }
  expect(() =>
    validateWebEnvironment({ NEXT_PUBLIC_API_BASE_URL: 'secret-value' }),
  ).toThrow(/^Invalid environment variable: NEXT_PUBLIC_API_BASE_URL$/);
});

test('a production web build must state its deployment stage', () => {
  expect(() =>
    validateWebEnvironment({ ...local, NODE_ENV: 'production' }),
  ).toThrow(/^Invalid environment variable: DEPLOYMENT_ENV$/);
  expect(() =>
    validateWebEnvironment({
      ...local,
      NODE_ENV: 'production',
      DEPLOYMENT_ENV: 'test',
    }),
  ).not.toThrow();
});
