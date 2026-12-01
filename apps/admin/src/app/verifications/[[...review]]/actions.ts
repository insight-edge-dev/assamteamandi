'use server';
import { redirect } from 'next/navigation';
import {
  adminApplicationRequest,
  requireAdminActionOrigin,
} from '../../../lib/admin-session';

export async function decideVerification(id: string, form: FormData) {
  await requireAdminActionOrigin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/verifications');
  const path = `/verifications/${id}`;
  if (form.get('confirm') !== 'yes')
    redirect(`${path}?error=CONFIRMATION_REQUIRED`);
  const response = await adminApplicationRequest(
    `verifications/${id}/decision`,
    {
      decision: form.get('decision'),
      version: Number(form.get('version')),
      confirmed: true,
      reason: form.get('reason'),
      reviewedEvidenceIds: form.getAll('reviewedEvidence'),
    },
  );
  if (response.ok) redirect(path);
  if (response.status === 401) redirect('/login');
  const problem = (await response.json().catch(() => null)) as {
    error_code?: string;
  } | null;
  if (
    response.status === 403 &&
    problem?.error_code !== 'REVIEW_CONFLICT_OF_INTEREST'
  )
    redirect('/unauthorized');
  redirect(
    `${path}?${new URLSearchParams({ error: problem?.error_code ?? 'REVIEW_UNAVAILABLE' })}`,
  );
}
