import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/fraunces/opsz.css';
import { isProduction } from '../../../lib/api';

export const metadata: Metadata = {
  title: 'S76 prototypes (internal) | Assam Tea Mandi',
  robots: { index: false, follow: false },
};

/**
 * S76 art-direction prototypes. Internal review only: every route under
 * /design-lab/s76 returns 404 in production, carries noindex, and renders
 * without the public Marketplace header and footer.
 */
export default function S76Layout({ children }: { children: ReactNode }) {
  if (isProduction()) notFound();
  return children;
}
