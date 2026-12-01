'use server';
import { redirect } from 'next/navigation';
import {
  adminApplicationRequest,
  requireAdminActionOrigin,
} from '../../../lib/admin-session';

export async function reviewApplication(id: string, form: FormData) {
  await requireAdminActionOrigin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/applications');
  const decision = form.get('decision');
  if (
    decision !== 'APPROVED' &&
    decision !== 'CHANGES_REQUESTED' &&
    decision !== 'REJECTED'
  )
    redirect(`/applications/${id}?error=invalid`);
  const response = await adminApplicationRequest(
    `applications/${id}/decision`,
    {
      decision,
      version: Number(form.get('version')),
      reason: String(form.get('reason') ?? ''),
      reviewedEvidenceIds: form.getAll('reviewedEvidenceIds'),
    },
  );
  if (response.ok) redirect(`/applications/${id}`);
  const problem = (await response.json().catch(() => null)) as {
    error_code?: string;
  } | null;
  const error =
    problem?.error_code === 'EVIDENCE_NOT_READY' ||
    problem?.error_code === 'EVIDENCE_UNAVAILABLE'
      ? 'evidence'
      : problem?.error_code === 'REVIEW_REASON_REQUIRED'
        ? 'reason'
        : problem?.error_code === 'APPLICATION_CONFLICT'
          ? 'conflict'
          : response.status === 403
            ? 'denied'
            : 'invalid';
  redirect(`/applications/${id}?error=${error}`);
}
