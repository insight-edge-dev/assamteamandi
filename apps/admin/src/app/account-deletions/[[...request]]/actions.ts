'use server';

import { redirect } from 'next/navigation';
import {
  adminApplicationRequest,
  requireAdminActionOrigin,
} from '../../../lib/admin-session';

async function outcome(path: string, response: Response) {
  if (response.ok) redirect(path);
  if (response.status === 403) redirect('/unauthorized');
  const problem = (await response.json().catch(() => null)) as {
    error_code?: string;
  } | null;
  redirect(
    `${path}?${new URLSearchParams({ error: problem?.error_code ?? 'ACCOUNT_DELETION_FAILED' })}`,
  );
}

export async function assignDeletion(id: string, form: FormData) {
  await requireAdminActionOrigin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/account-deletions');
  const path = `/account-deletions/${id}`;
  await outcome(
    path,
    await adminApplicationRequest(`account-deletions/${id}/assign`, {
      version: form.get('version'),
    }),
  );
}

export async function decideDeletion(
  id: string,
  decision: 'approve' | 'reject' | 'cancel',
  form: FormData,
) {
  await requireAdminActionOrigin();
  if (
    !/^[0-9a-f-]{36}$/i.test(id) ||
    !['approve', 'reject', 'cancel'].includes(decision)
  )
    redirect('/account-deletions');
  const path = `/account-deletions/${id}`;
  if (form.get('confirm') !== 'yes')
    redirect(`${path}?error=CONFIRMATION_REQUIRED`);
  const reason = form.get('reason');
  if (typeof reason !== 'string' || !reason.trim())
    redirect(`${path}?error=ACCOUNT_DELETION_REASON`);
  await outcome(
    path,
    await adminApplicationRequest(`account-deletions/${id}/decision`, {
      decision,
      reason,
      version: form.get('version'),
      confirmed: true,
    }),
  );
}
