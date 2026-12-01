import type { Prisma } from '../generated/prisma/client';
import {
  brochureRelease,
  stagingBrochurePrefix,
} from '../studio/brochure-policy';
import {
  eligibleBusiness,
  verificationState,
} from '../verification/verification-policy';

export const publicTeaSpecifications = new Set([
  'Format',
  'Packaging',
  'Availability',
  'Leaf style',
  'Storage',
]);

export function deploymentEnvironment(): string {
  return (
    process.env.DEPLOYMENT_ENV ??
    (process.env.NODE_ENV === 'production' ? 'production' : 'development')
  );
}

export function publicOrganizationWhere(
  now = new Date(),
): Prisma.OrganizationWhereInput {
  return {
    status: 'APPROVED',
    publishedAt: { lte: now },
    ...(deploymentEnvironment() === 'production' ? { isDemo: false } : {}),
  };
}

export function publicProductWhere(
  now = new Date(),
): Prisma.TeaProductWhereInput {
  return {
    status: 'APPROVED',
    publishedAt: { lte: now },
    organization: publicOrganizationWhere(now),
  };
}

export function publicMediaWhere(): Prisma.MediaAssetWhereInput {
  const release = brochureRelease();
  return {
    status: 'APPROVED',
    visibility: 'PUBLIC',
    OR: [
      { mimeType: { not: 'application/pdf' } },
      ...(release
        ? [
            {
              mimeType: 'application/pdf',
              ...(release === 'staging' && {
                category: 'BROCHURE' as const,
                provider: 'CLOUDINARY' as const,
                deliveryType: 'authenticated',
                storageKey: { startsWith: stagingBrochurePrefix },
                organization: { isDemo: false },
                organizationMedia: { some: { purpose: 'BROCHURE' as const } },
              }),
              reviews: {
                some: {
                  action: 'PUBLISH' as const,
                  status: 'APPROVED' as const,
                  scanAccepted: true,
                  reviewerId: { not: null },
                  reviewedAt: { not: null },
                },
              },
            },
          ]
        : []),
    ],
  };
}

export function isVerified(org: {
  isDemo: boolean;
  status: string;
  publishedAt: Date | null;
  verificationCases: Parameters<typeof verificationState>[0][];
}): boolean {
  const now = new Date();
  return (
    eligibleBusiness(org, now) &&
    org.verificationCases.some(
      (item) => verificationState(item, now) === 'VERIFIED',
    )
  );
}
