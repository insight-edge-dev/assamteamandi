import type { ReactNode } from 'react';
import { StudioShell } from '../../components/studio/studio-shell';
import { isProduction } from '../../lib/api';

export default function StudioLayout({ children }: { children: ReactNode }) {
  return <StudioShell preview={!isProduction()}>{children}</StudioShell>;
}
