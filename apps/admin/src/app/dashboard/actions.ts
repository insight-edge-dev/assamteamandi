'use server';
import { redirect } from 'next/navigation';
import {
  requireAdminActionOrigin,
  signOutAdmin,
} from '../../lib/admin-session';
export async function logout() {
  await requireAdminActionOrigin();
  await signOutAdmin();
  redirect('/login');
}
