type Environment = Record<string, string | undefined>;
export type IngressConfig = { edgeKey: string; relayKey: string };
export type RelayConfig = IngressConfig & { api: string };
export const assertionHeader: 'x-atm-ingress-key';
export const clientHeader: 'x-atm-client-ip';
export function readIngressConfig(env: Environment): IngressConfig | null;
export function readRelayConfig(env: Environment): RelayConfig | null;
export function normalizeIp(value: unknown): string | null;
export function authenticateClient(
  ip: unknown,
  assertion: unknown,
  keys: readonly string[],
): string | null;
export function relayIdentity(
  incoming: Pick<Headers, 'get'>,
  config: RelayConfig | null,
): Record<string, string>;
