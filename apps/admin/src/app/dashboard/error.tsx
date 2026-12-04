'use client';
import Link from 'next/link';
import {
  AdminStatus,
  primaryAction,
  secondaryAction,
} from '../../components/admin-status';

// Shared by the review sections. Retry re-fetches the section from the API.
export default function Error({ retry }: { retry: () => void }) {
  return (
    <main>
      <AdminStatus
        alert
        label="Section unavailable"
        title="This part of Admin didn’t load"
        actions={
          <>
            <button
              type="button"
              onClick={() => retry()}
              className={primaryAction}
            >
              Try again
            </button>
            <Link href="/dashboard" className={secondaryAction}>
              Back to the dashboard
            </Link>
          </>
        }
      >
        <p>
          The operations service didn’t answer, or your access couldn’t be
          checked. Nothing is shown rather than a stale queue. A decision counts
          only when Admin confirms it on the item.
        </p>
      </AdminStatus>
    </main>
  );
}
