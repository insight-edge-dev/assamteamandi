import Link from 'next/link';
import {
  AdminStatus,
  primaryAction,
  secondaryAction,
} from '../components/admin-status';

export default function AdminNotFound() {
  return (
    <main>
      <AdminStatus
        label="Admin · 404"
        title="That item or page doesn’t exist"
        actions={
          <>
            <Link href="/dashboard" className={primaryAction}>
              Back to the dashboard
            </Link>
            <Link href="/applications" className={secondaryAction}>
              Open the application queue
            </Link>
          </>
        }
      >
        <p>
          It may have been decided and removed from the queue, or the address
          may be wrong. Queues show only what is waiting now.
        </p>
      </AdminStatus>
    </main>
  );
}
