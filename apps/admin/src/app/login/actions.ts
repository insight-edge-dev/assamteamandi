'use server';
import { redirect } from 'next/navigation';
import { requireAdminActionOrigin, signInAdmin } from '../../lib/admin-session';

export async function login(form: FormData): Promise<void> {
  await requireAdminActionOrigin();
  const email = form.get('email');
  const password = form.get('password');
  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    email.length > 254 ||
    password.length > 128
  )
    redirect('/login?error=1');
  const result = await signInAdmin(email, password).catch(() => 'unavailable');
  if (result === 'authenticated') redirect('/dashboard');
  if (result === 'unavailable') redirect('/login?unavailable=1');
  redirect('/login?error=1');
}
