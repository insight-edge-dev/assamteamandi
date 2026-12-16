/* global module, require */
/* eslint-disable @typescript-eslint/no-require-imports -- Shared with the CommonJS API runtime, like ingress.cjs. */
'use strict';

const { URL } = require('node:url');

/*
 * Official production origins (owner decision recorded in docs/11_DECISIONS.md,
 * S81). `assammandi.com` is not an official domain. Studio and account
 * surfaces are paths on the marketplace origin, not separate hosts.
 *
 * Only DEPLOYMENT_ENV=production is pinned to these origins; development,
 * test and staging hosts stay configurable.
 */
const productionOrigins = Object.freeze({
  web: 'https://assamteamandi.com',
  admin: 'https://admin.assamteamandi.com',
  api: 'https://api.assamteamandi.com',
});

const marketplacePaths = Object.freeze({
  studio: '/studio',
  account: '/account',
});

/** Environment variable -> the production origin it must hold. */
const productionOriginVariables = Object.freeze({
  WEB_BASE_URL: productionOrigins.web,
  API_BASE_URL: productionOrigins.api,
  NEXT_PUBLIC_API_BASE_URL: productionOrigins.api,
  ADMIN_BASE_URL: productionOrigins.admin,
});

function isProduction(env) {
  return env.DEPLOYMENT_ENV === 'production';
}

/**
 * Returns the names (never the values) of the listed variables that do not
 * hold their official production origin. A trailing slash is tolerated;
 * paths, ports, credentials, queries and other hosts are not.
 */
function invalidProductionOrigins(env, names) {
  if (!isProduction(env)) return [];
  return names.filter((name) => {
    const expected = productionOriginVariables[name];
    if (!expected) throw new Error(`Unknown origin variable ${name}`);
    const value = env[name];
    if (typeof value !== 'string') return true;
    try {
      const url = new URL(value);
      return (
        url.origin !== expected ||
        !['', '/'].includes(url.pathname) ||
        url.username !== '' ||
        url.password !== '' ||
        url.search !== '' ||
        url.hash !== ''
      );
    } catch {
      return true;
    }
  });
}

/**
 * A production build must name its stage: without DEPLOYMENT_ENV the
 * production-only checks above would silently not apply. Returns the
 * variable name to report, if any.
 */
function missingStage(env) {
  return env.NODE_ENV === 'production' && !env.DEPLOYMENT_ENV
    ? ['DEPLOYMENT_ENV']
    : [];
}

module.exports = {
  missingStage,
  productionOrigins,
  marketplacePaths,
  productionOriginVariables,
  invalidProductionOrigins,
};
