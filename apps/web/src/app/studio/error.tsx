'use client';
import Link from 'next/link';
import { StatusPage } from '../../components/errors/status-page';

// Renders inside the Studio shell, so the workspace navigation stays usable.
export default function StudioError({ retry }: { retry: () => void }) {
  return (
    <StatusPage
      area="studio"
      code="Studio · page error"
      title="This Studio page didn’t load."
      alert
      actions={
        <>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
          <Link href="/studio">Back to Studio</Link>
        </>
      }
    >
      <p>
        The page stopped before it finished. Nothing is submitted for review by
        this error. Try again, or open another section from the menu.
      </p>
    </StatusPage>
  );
}
