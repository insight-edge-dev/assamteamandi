'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * The Marketplace header and footer wrap public routes only. Operational
 * workspaces (Manufacturer Studio) render their own shell.
 */
export function PublicChrome({ children }: { children: ReactNode }) {
  const path = usePathname() ?? '';
  if (path === '/studio' || path.startsWith('/studio/')) return null;
  return <>{children}</>;
}
