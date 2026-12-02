/**
 * Original S70 workspace illustrations. Line art in the approved palette:
 * forest strokes, leaf and gold fills. No people, seals or certification marks.
 * All are decorative; the surrounding text carries the meaning.
 */
import type { ReactNode } from 'react';

const ink = 'var(--ds-forest-800)';
const leaf = 'var(--ds-leaf-100)';
const leafMid = 'var(--ds-leaf-200)';
const gold = 'var(--ds-gold-100)';
const goldMid = 'var(--ds-gold-400)';

function Frame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 160 120"
      fill="none"
      stroke={ink}
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  );
}

function Sprig({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 0c0-10 3-19 9-26" />
      <path d="M2-9c-7-1-11-6-11-12 6 0 11 4 11 12Z" fill={leafMid} />
      <path d="M5-17c6-3 11-2 14 2-5 3-10 3-14-2Z" fill={leaf} />
      <path d="M9-26c-1-5 1-9 5-11 1 5-1 9-5 11Z" fill={goldMid} />
    </g>
  );
}

/** Empty tea catalog: an open sample crate with a single sprig. */
export function CatalogEmptyArt({ className }: { className?: string }) {
  return (
    <Frame className={className}>
      <ellipse cx="80" cy="104" rx="52" ry="5" fill={leaf} stroke="none" />
      <path d="M42 62h76l-6 40H48z" fill="#fff" />
      <path d="M42 62l10-14h56l10 14" fill={gold} />
      <path d="M58 76h44M60 88h40" opacity=".55" />
      <Sprig x={80} y={62} />
    </Frame>
  );
}

/** Pending review: a sheet with a calm clock. */
export function PendingReviewArt({ className }: { className?: string }) {
  return (
    <Frame className={className}>
      <ellipse cx="80" cy="106" rx="46" ry="5" fill={leaf} stroke="none" />
      <rect x="46" y="18" width="56" height="78" rx="6" fill="#fff" />
      <path d="M56 34h30M56 44h36M56 54h24" opacity=".55" />
      <circle cx="102" cy="78" r="18" fill={gold} />
      <path d="M102 68v10l7 5" />
    </Frame>
  );
}

/** Changes requested: a sheet with an annotation mark and a pencil. */
export function ChangesArt({ className }: { className?: string }) {
  return (
    <Frame className={className}>
      <ellipse cx="80" cy="106" rx="46" ry="5" fill={leaf} stroke="none" />
      <rect x="44" y="18" width="58" height="78" rx="6" fill="#fff" />
      <path d="M54 34h32M54 44h38M54 64h26" opacity=".55" />
      <path d="M52 52c8-4 18-4 30 0" stroke="var(--ds-copper-500)" />
      <path d="M96 92l22-30 8 6-22 30-10 3z" fill={gold} />
      <path d="M114 67l8 6" />
    </Frame>
  );
}

/** Media: a framed landscape of tea rows with an upload arrow. */
export function MediaArt({ className }: { className?: string }) {
  return (
    <Frame className={className}>
      <ellipse cx="80" cy="106" rx="50" ry="5" fill={leaf} stroke="none" />
      <rect x="34" y="22" width="78" height="62" rx="7" fill="#fff" />
      <path
        d="M34 70c14-10 28-10 42-2s26 6 36-4v13a7 7 0 0 1-7 7H41a7 7 0 0 1-7-7z"
        fill={leafMid}
      />
      <path d="M40 76c10-6 22-6 32 0M70 74c10-6 22-6 32 0" opacity=".6" />
      <circle cx="94" cy="40" r="7" fill={goldMid} />
      <circle cx="116" cy="88" r="14" fill={gold} />
      <path d="M116 95V81M110 87l6-6 6 6" />
    </Frame>
  );
}

/** Submitted: a sealed envelope with a check. */
export function SubmittedArt({ className }: { className?: string }) {
  return (
    <Frame className={className}>
      <ellipse cx="80" cy="106" rx="48" ry="5" fill={leaf} stroke="none" />
      <rect x="36" y="38" width="80" height="54" rx="6" fill="#fff" />
      <path d="M36 44l40 26 40-26" />
      <circle cx="114" cy="40" r="16" fill={leafMid} />
      <path d="M107 40l5 5 9-10" />
    </Frame>
  );
}

/** Onboarding: a small factory roofline with a sprig growing beside it. */
export function OnboardingArt({ className }: { className?: string }) {
  return (
    <Frame className={className}>
      <ellipse cx="80" cy="104" rx="58" ry="5" fill={leaf} stroke="none" />
      <path d="M34 100V60l18 10V60l18 10V48h22v52z" fill="#fff" />
      <path d="M78 48V34h8v14" fill={gold} />
      <path d="M44 82h8M60 82h8M80 70h6M80 84h6" opacity=".6" />
      <Sprig x={116} y={100} scale={1.4} />
    </Frame>
  );
}

/** Rates: a quote card with a rupee mark and a calendar corner. */
export function RatesArt({ className }: { className?: string }) {
  return (
    <Frame className={className}>
      <ellipse cx="80" cy="106" rx="48" ry="5" fill={leaf} stroke="none" />
      <rect x="38" y="24" width="72" height="72" rx="8" fill="#fff" />
      <path d="M52 44h22M52 52h22M60 44c8 0 8 12 0 12h-8l14 14" />
      <path d="M52 82h40" opacity=".55" />
      <rect x="96" y="56" width="30" height="30" rx="5" fill={gold} />
      <path d="M96 66h30M104 52v8M118 52v8" />
    </Frame>
  );
}
