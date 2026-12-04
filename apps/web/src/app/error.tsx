'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { StatusPage } from '../components/errors/status-page';

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const studio = usePathname()?.startsWith('/studio') ?? false;
  // Only Next's opaque digest is shown; it holds no message or stack.
  const digest =
    error instanceof Error && 'digest' in error
      ? String((error as Error & { digest?: string }).digest ?? '')
      : '';
  return (
    <StatusPage
      area={studio ? 'studio' : 'marketplace'}
      code="Page error"
      title="Something interrupted this page."
      alert
      reference={digest || undefined}
      actions={
        <>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
          {studio ? (
            <Link href="/studio">Back to Studio</Link>
          ) : (
            <Link href="/companies">Browse companies</Link>
          )}
        </>
      }
    >
      <p>
        The page didn’t finish loading. Try again; if it keeps happening,
        {studio
          ? ' return to your businesses in Studio.'
          : ' keep browsing suppliers and teas.'}
      </p>
    </StatusPage>
  );
}
