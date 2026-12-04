import type { ComponentProps } from 'react';
import { TeaPlate } from './tea-plate';
import { StillPlate } from './tea-still';

/**
 * Which grade-plate artwork the public pages use. S75.1 proposes the
 * still-life plates; the owner has not approved them yet. Rolling back to
 * the S75 plates is this one line: set it to 's75'.
 */
export const PLATE_STYLE: 'still' | 's75' = 'still';

export function Plate(props: ComponentProps<typeof TeaPlate>) {
  return PLATE_STYLE === 'still' ? (
    <StillPlate {...props} />
  ) : (
    <TeaPlate {...props} />
  );
}
