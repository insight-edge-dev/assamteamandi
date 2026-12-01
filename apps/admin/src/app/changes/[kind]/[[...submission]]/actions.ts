'use server';
import { redirect } from 'next/navigation';
import {
  adminApplicationRequest,
  requireAdminActionOrigin,
} from '../../../../lib/admin-session';

export async function reviewChange(kind: string, id: string, form: FormData) {
  await requireAdminActionOrigin();
  if (
    (kind !== 'revisions' && kind !== 'contacts') ||
    !/^[0-9a-f-]{36}$/i.test(id)
  )
    redirect('/changes/revisions');
  const path = `/changes/${kind}/${id}`;
  if (form.get('confirm') !== 'yes') redirect(`${path}?error=confirmation`);
  const response = await adminApplicationRequest(
    `changes/${kind}/${id}/decision`,
    {
      decision: form.get('decision'),
      version: form.get('version'),
      confirmed: true,
      reason: form.get('reason'),
      reviewedEvidenceIds: form.getAll('reviewedEvidenceIds'),
    },
  );
  if (response.ok) redirect(path);
  const problem = (await response.json().catch(() => null)) as {
    error_code?: string;
  } | null;
  redirect(
    `${path}?${new URLSearchParams({ error: problem?.error_code ?? 'REVIEW_UNAVAILABLE' })}`,
  );
}
