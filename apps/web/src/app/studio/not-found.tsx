import Link from 'next/link';
import { StatusPage } from '../../components/errors/status-page';

export default function StudioNotFound() {
  return (
    <StatusPage
      area="studio"
      code="Studio · 404"
      title="This isn’t in your Studio."
      actions={<Link href="/studio">Back to Studio</Link>}
    >
      <p>
        The business or page may belong to another account, or the address may
        be wrong.
      </p>
    </StatusPage>
  );
}
