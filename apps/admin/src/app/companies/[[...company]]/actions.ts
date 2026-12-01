'use server';

import { redirect } from 'next/navigation';
import {
  adminApplicationRequest,
  requireAdminActionOrigin,
} from '../../../lib/admin-session';

export async function changeCompany(
  id: string,
  action: 'suspend' | 'reactivate',
  form: FormData,
) {
  await requireAdminActionOrigin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/companies');
  const path = `/companies/${id}`;
  if (form.get('confirm') !== 'yes')
    redirect(`${path}?error=CONFIRMATION_REQUIRED`);
  const reason = form.get('reason');
  if (typeof reason !== 'string' || !reason.trim())
    redirect(`${path}?error=COMPANY_LIFECYCLE_REASON`);
  const response = await adminApplicationRequest(`companies/${id}/${action}`, {
    expectedStatus: form.get('expectedStatus'),
    version: form.get('version'),
    reason,
    confirmed: true,
  });
  if (response.ok) redirect(path);
  if (response.status === 403) redirect('/unauthorized');
  const problem = (await response.json().catch(() => null)) as {
    error_code?: string;
  } | null;
  redirect(
    `${path}?${new URLSearchParams({ error: problem?.error_code ?? 'COMPANY_LIFECYCLE_FAILED' })}`,
  );
}
