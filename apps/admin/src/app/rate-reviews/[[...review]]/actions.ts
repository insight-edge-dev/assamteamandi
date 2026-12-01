'use server';
import { redirect } from 'next/navigation';
import {
  adminApplicationRequest,
  requireAdminActionOrigin,
} from '../../../lib/admin-session';

export async function decideRate(id: string, form: FormData) {
  await requireAdminActionOrigin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/rate-reviews');
  const path = `/rate-reviews/${id}`;
  if (form.get('confirm') !== 'yes')
    redirect(`${path}?error=CONFIRMATION_REQUIRED`);
  const response = await adminApplicationRequest(
    `rate-reviews/${id}/decision`,
    {
      version: Number(form.get('version')),
      confirmed: true,
      decision: form.get('decision'),
      reason: form.get('reason'),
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
