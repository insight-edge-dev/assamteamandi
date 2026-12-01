'use server';
import { redirect } from 'next/navigation';
import {
  adminApplicationRequest,
  requireAdminActionOrigin,
} from '../../../lib/admin-session';

export async function decideProduct(id: string, form: FormData) {
  await requireAdminActionOrigin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/product-reviews');
  const path = `/product-reviews/${id}`;
  if (form.get('confirm') !== 'yes')
    redirect(`${path}?error=CONFIRMATION_REQUIRED`);
  const version = Number(form.get('version'));
  if (!Number.isInteger(version) || version < 1)
    redirect(`${path}?error=PRODUCT_REVIEW_CONFLICT`);
  const response = await adminApplicationRequest(
    `product-reviews/${id}/decision`,
    {
      version,
      confirmed: true,
      reason: form.get('reason'),
      decision: form.get('decision'),
    },
  );
  if (response.ok) redirect(path);
  if (response.status === 401) redirect('/login');
  if (response.status === 403) {
    const problem = (await response.json().catch(() => null)) as {
      error_code?: string;
    } | null;
    if (problem?.error_code === 'REVIEW_CONFLICT_OF_INTEREST')
      redirect(`${path}?error=REVIEW_CONFLICT_OF_INTEREST`);
    redirect('/unauthorized');
  }
  const problem = (await response.json().catch(() => null)) as {
    error_code?: string;
  } | null;
  redirect(
    `${path}?${new URLSearchParams({ error: problem?.error_code ?? 'REVIEW_UNAVAILABLE' })}`,
  );
}
