export const verificationApproval = {
  status: 'APPROVED',
  revokedAt: null,
} as const;

export function eligibleBusiness(
  row: { isDemo: boolean; status: string; publishedAt: Date | null },
  now = new Date(),
) {
  return (
    !row.isDemo &&
    row.status === 'APPROVED' &&
    row.publishedAt !== null &&
    row.publishedAt <= now
  );
}

export function currentVerificationWhere(now = new Date()) {
  return {
    ...verificationApproval,
    reviewedAt: { lte: now },
    expiresAt: { gt: now },
  };
}

export function verificationState(
  row: {
    status: string;
    reviewedAt: Date | null;
    expiresAt: Date | null;
    revokedAt: Date | null;
  },
  now = new Date(),
) {
  if (row.status !== 'APPROVED') return row.status;
  if (row.revokedAt) return 'REVOKED';
  if (!row.reviewedAt || row.reviewedAt > now || !row.expiresAt)
    return 'UNVERIFIED';
  return row.expiresAt > now ? 'VERIFIED' : 'EXPIRED';
}
