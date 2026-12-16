type Environment = Record<string, unknown>;
export type OriginVariable =
  | 'WEB_BASE_URL'
  | 'API_BASE_URL'
  | 'NEXT_PUBLIC_API_BASE_URL'
  | 'ADMIN_BASE_URL';
export const productionOrigins: Readonly<{
  web: 'https://assamteamandi.com';
  admin: 'https://admin.assamteamandi.com';
  api: 'https://api.assamteamandi.com';
}>;
export const marketplacePaths: Readonly<{
  studio: '/studio';
  account: '/account';
}>;
export const productionOriginVariables: Readonly<
  Record<OriginVariable, string>
>;
export function invalidProductionOrigins(
  env: Environment,
  names: readonly OriginVariable[],
): OriginVariable[];
export function missingStage(env: Environment): 'DEPLOYMENT_ENV'[];
