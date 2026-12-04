import Link from 'next/link';
import { StatusPage } from '../components/errors/status-page';

// Unmatched Marketplace addresses. Studio paths have their own boundary
// (app/studio/not-found.tsx, reached via a catch-all route).
export default function NotFound() {
  return (
    <StatusPage
      area="marketplace"
      code="404 · Not on the register"
      title="This listing isn’t available."
      search
      actions={
        <>
          <Link href="/companies">Browse companies</Link>
          <Link href="/teas">Explore teas</Link>
        </>
      }
    >
      <p>It may no longer be published, or the address may be incorrect.</p>
    </StatusPage>
  );
}
