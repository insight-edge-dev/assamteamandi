'use client';
import Link from 'next/link';
import {
  AdminStatus,
  primaryAction,
  secondaryAction,
} from '../components/admin-status';

export default function AdminError({ retry }: { retry: () => void }) {
  return (
    <main>
      <AdminStatus
        alert
        label="Admin · page error"
        title="Admin couldn’t open this page"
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
          Something failed while loading. Try again; if it keeps happening, sign
          in again to refresh your session.
        </p>
      </AdminStatus>
    </main>
  );
}
