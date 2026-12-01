'use server';
import { redirect } from 'next/navigation';
import {
  adminApplicationRequest,
  requireAdminActionOrigin,
} from '../../../lib/admin-session';

export async function decideMedia(id: string, form: FormData) {
  await requireAdminActionOrigin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/media-reviews');
  const path = `/media-reviews/${id}`;
  if (form.get('confirm') !== 'yes')
    redirect(`${path}?error=CONFIRMATION_REQUIRED`);
  const response = await adminApplicationRequest(
    `media-reviews/${id}/decision`,
    {
      version: form.get('version'),
      confirmed: true,
      reason: form.get('reason'),
      decision: form.get('decision'),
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
