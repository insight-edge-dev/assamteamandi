/* global Buffer, module, require */
/* eslint-disable @typescript-eslint/no-require-imports -- This entry point is shared with the CommonJS API runtime. */
const { timingSafeEqual } = require('node:crypto');
const { isIP } = require('node:net');
const { URL } = require('node:url');

const assertionHeader = 'x-atm-ingress-key';
const clientHeader = 'x-atm-client-ip';
const encodedKey = /^[A-Za-z0-9+/]{43}=$/;

function isKey(value) {
  return (
    typeof value === 'string' &&
    encodedKey.test(value) &&
    Buffer.from(value, 'base64').toString('base64') === value
  );
}

function readIngressConfig(env) {
  if (
    env.DEPLOYMENT_ENV !== undefined &&
    !['development', 'test', 'staging', 'production'].includes(
      env.DEPLOYMENT_ENV,
    )
  )
    throw new Error('Invalid deployment environment for ingress.');
  const mode = env.INGRESS_MODE ?? 'direct';
  const deployed = ['staging', 'production'].includes(
    env.DEPLOYMENT_ENV ?? env.NODE_ENV ?? '',
  );
  if (
    mode === 'direct' &&
    !deployed &&
    !env.INGRESS_EDGE_KEY &&
    !env.INGRESS_RELAY_KEY &&
    !env.INGRESS_INTERNAL_API_URL
  )
    return null;
  if (
    mode !== 'trusted' ||
    !isKey(env.INGRESS_EDGE_KEY) ||
    !isKey(env.INGRESS_RELAY_KEY) ||
    env.INGRESS_EDGE_KEY === env.INGRESS_RELAY_KEY
  )
    throw new Error('Invalid trusted ingress mode or key configuration.');
  return { edgeKey: env.INGRESS_EDGE_KEY, relayKey: env.INGRESS_RELAY_KEY };
}

function readRelayConfig(env) {
  const config = readIngressConfig(env);
  if (!config) return null;
  const api = env.INGRESS_INTERNAL_API_URL ?? '';
  const port = /^http:\/\/127\.0\.0\.1:([1-9][0-9]{0,4})\/?$/.exec(api)?.[1];
  if (!port || Number(port) > 65535)
    throw new Error('Invalid trusted ingress loopback API origin.');
  return { ...config, api: new URL(api).origin };
}

function normalizeIp(value) {
  if (
    typeof value !== 'string' ||
    value.length > 45 ||
    !/^[0-9a-f:.]+$/i.test(value)
  )
    return null;
  const version = isIP(value);
  if (version === 4) return value;
  if (version !== 6) return null;
  const canonical = new URL(`http://[${value}]/`).hostname.slice(1, -1);
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(canonical);
  if (!mapped) return canonical;
  const high = Number.parseInt(mapped[1], 16);
  const low = Number.parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

function authenticateClient(ip, assertion, keys) {
  if (typeof assertion !== 'string' || !encodedKey.test(assertion)) return null;
  const received = Buffer.from(assertion, 'ascii');
  if (!keys.some((key) => timingSafeEqual(received, Buffer.from(key, 'ascii'))))
    return null;
  return normalizeIp(ip);
}

function relayIdentity(incoming, config) {
  if (!config) return {};
  const client = authenticateClient(
    incoming.get(clientHeader),
    incoming.get(assertionHeader),
    [config.edgeKey],
  );
  return client
    ? { [clientHeader]: client, [assertionHeader]: config.relayKey }
    : {};
}

module.exports = {
  assertionHeader,
  clientHeader,
  readIngressConfig,
  readRelayConfig,
  normalizeIp,
  authenticateClient,
  relayIdentity,
};
