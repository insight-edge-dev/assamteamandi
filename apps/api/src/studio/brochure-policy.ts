import { isAbsolute } from 'node:path';

export const stagingBrochurePrefix = 'assam-tea-mandi/staging-brochures/';

export function cloudinaryCredentialsConfigured() {
  return (
    /^[A-Za-z0-9_-]{1,100}$/.test(process.env.CLOUDINARY_CLOUD_NAME ?? '') &&
    /^\d{4,30}$/.test(process.env.CLOUDINARY_API_KEY ?? '') &&
    (process.env.CLOUDINARY_API_SECRET?.length ?? 0) >= 12
  );
}

export function brochureRelease() {
  const runtime = process.env.NODE_ENV ?? '';
  const deployment = process.env.DEPLOYMENT_ENV ?? runtime;
  if (
    deployment === 'staging' &&
    process.env.STAGING_BROCHURES === 'enabled' &&
    cloudinaryCredentialsConfigured() &&
    isAbsolute(process.env.PRIVATE_EVIDENCE_CLAMSCAN_PATH ?? '') &&
    isAbsolute(process.env.PRIVATE_EVIDENCE_CLAMAV_DATABASE_DIR ?? '')
  )
    return 'staging';
  if (
    ['development', 'test'].includes(deployment) &&
    ['', 'development', 'test'].includes(runtime)
  )
    return 'local';
  return null;
}

export function stagingBrochureKey(
  organizationId: string,
  assetId: string,
  digest: string,
) {
  return `${stagingBrochurePrefix}${organizationId}/${assetId}-${digest}.pdf`;
}
