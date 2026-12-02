import type { ComponentType } from 'react';
import {
  AddressBook,
  Buildings,
  ChatCircleText,
  ClipboardText,
  Coins,
  Factory,
  FilePdf,
  FunnelSimple,
  IdentificationBadge,
  ImagesSquare,
  Leaf,
  LockSimple,
  MagnifyingGlass,
  MapTrifold,
  PencilLine,
  SealCheck,
  ShieldCheck,
  SquaresFour,
  Tag,
} from '@phosphor-icons/react/ssr';
import type { IconProps } from '@phosphor-icons/react';

/**
 * Semantic icon vocabulary (S70). Pick icons by meaning, never by look, so the
 * same concept uses the same glyph in the Marketplace, Studio and Admin.
 */
export const glyphs = {
  // Marketplace
  suppliers: Buildings,
  teas: Leaf,
  rates: Coins,
  regions: MapTrifold,
  verification: SealCheck,
  processing: Factory,
  search: MagnifyingGlass,
  filters: FunnelSimple,
  contact: LockSimple,
  // Manufacturer Studio
  overview: SquaresFour,
  profile: IdentificationBadge,
  specializations: Tag,
  contacts: AddressBook,
  revision: PencilLine,
  media: ImagesSquare,
  brochures: FilePdf,
  evidence: ShieldCheck,
  applications: ClipboardText,
  feedback: ChatCircleText,
} satisfies Record<string, ComponentType<IconProps>>;

export type GlyphName = keyof typeof glyphs;

/** Standard sizes: 16 inline with text, 20 in navigation and controls, 24 in headers. */
const sizes = { sm: 16, md: 20, lg: 24 } as const;

export function Glyph({
  name,
  size = 'md',
  active = false,
}: {
  name: GlyphName;
  size?: keyof typeof sizes;
  active?: boolean;
}) {
  const Icon = glyphs[name];
  return (
    <Icon
      size={sizes[size]}
      weight={active ? 'fill' : 'regular'}
      aria-hidden="true"
    />
  );
}
