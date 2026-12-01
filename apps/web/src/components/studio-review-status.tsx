import type { components } from '@assam/contracts';

const labels = {
  IN_REVIEW: 'Pending review',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Application rejected',
  APPROVED: 'Publication approved',
} as const;

export function StudioReviewStatus({
  review,
}: {
  review: components['schemas']['InitialReviewDto'];
}) {
  return (
    <div className="mt-5 border-l-4 border-leaf bg-sage p-4 text-sm">
      <p className="font-semibold">{labels[review.status]}</p>
      {review.reason && (
        <p className="mt-2 whitespace-pre-wrap break-words">{review.reason}</p>
      )}
      {review.status === 'CHANGES_REQUESTED' && (
        <p className="mt-2">
          Update your application and submit it again from Private evidence.
        </p>
      )}
    </div>
  );
}
