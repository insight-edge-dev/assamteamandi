import type { ReactNode } from 'react';
import { identityFor, type Identity, type Motif } from './identity';

/**
 * S75 grade plates: original, procedural, deliberately graphic illustrations
 * of a tea's processing style and grade. They are not product photographs
 * and never pretend to be (flat colour, engraved linework, a printed
 * "Illustration" label). Particle size follows the wording of the listing
 * (CTC BP medium granules, BOP small granules, dust fine particles; orthodox
 * leaf as twisted strands). Composition varies by catalog position and
 * colour by supplier identity, so no two of the 24 demo teas share a plate.
 */
export type PlateTea = {
  id: string;
  slug: string;
  title: string;
  teaType: { slug: string; name: string };
  processingMethod?: { slug: string; name: string } | null;
  grade?: { slug: string; name: string } | null;
  supplier: { slug: string; isDemo: boolean };
};

type Variant = 'sieve' | 'strip' | 'drift';
const W = 480;
const H = 360;

function seeded(text: string) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Composition: a supplier's three teas always use three different
 * compositions, and the starting composition rotates by supplier, so the same
 * grade from different suppliers is drawn differently.
 */
export function variantFor(
  tea: Pick<PlateTea, 'slug'> & { supplier?: { slug: string } },
): Variant {
  const all: Variant[] = ['sieve', 'drift', 'strip'];
  const tier = /^(everyday|daily|classic)/.test(tea.slug)
    ? 0
    : /^(breakfast|morning)/.test(tea.slug)
      ? 1
      : /^select/.test(tea.slug)
        ? 2
        : Math.floor(seeded(tea.slug)() * 3);
  const offset = tea.supplier ? Math.floor(seeded(tea.supplier.slug)() * 3) : 0;
  return all[(tier + offset) % 3]!;
}

type Kind = 'bp' | 'bop' | 'dust' | 'leaf-black' | 'leaf-green' | 'leaf-white';

export function kindFor(tea: PlateTea): Kind {
  if (tea.processingMethod?.slug === 'ctc') {
    if (tea.grade?.slug === 'dust') return 'dust';
    if (tea.grade?.slug === 'bop') return 'bop';
    return 'bp';
  }
  if (tea.teaType.slug === 'green') return 'leaf-green';
  if (tea.teaType.slug === 'white') return 'leaf-white';
  return 'leaf-black';
}

const browns = ['#2b1a10', '#3a2416', '#47301c', '#583a22', '#341f12'];
const greens = ['#46542a', '#56653a', '#677646', '#3b4724', '#5f6a34'];
const whites = ['#cfcdb8', '#bfc0a6', '#dad7c2', '#b3b597'];

/** A point inside the composition's particle area. */
function sampler(variant: Variant, rnd: () => number) {
  if (variant === 'sieve')
    return () => {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * 118;
      return [292 + Math.cos(a) * d, 186 + Math.sin(a) * d] as const;
    };
  if (variant === 'strip')
    return () => [36 + rnd() * 408, 132 + rnd() * 96] as const;
  return () => {
    // Gaussian drift on a diagonal, denser at its centre.
    const g = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
    const t = g();
    const s = g();
    return [290 + t * 170 + s * 30, 196 - t * 52 + s * 52] as const;
  };
}

function particles(kind: Kind, variant: Variant, tea: PlateTea, id: Identity) {
  const rnd = seeded(tea.id);
  const at = sampler(variant, rnd);
  const out: ReactNode[] = [];
  if (kind === 'bp' || kind === 'bop' || kind === 'dust') {
    const [count, lo, hi] =
      kind === 'bp'
        ? [230, 3.6, 5.2]
        : kind === 'bop'
          ? [330, 2.5, 3.7]
          : [900, 0.8, 1.6];
    for (let i = 0; i < count; i++) {
      const [x, y] = at();
      const rx = lo + rnd() * (hi - lo);
      const ry = rx * (0.68 + rnd() * 0.3);
      const fill = browns[Math.floor(rnd() * browns.length)];
      out.push(
        kind === 'dust' ? (
          <circle key={i} cx={r1(x)} cy={r1(y)} r={r1(rx)} fill={fill} />
        ) : (
          <ellipse
            key={i}
            cx={r1(x)}
            cy={r1(y)}
            rx={r1(rx)}
            ry={r1(ry)}
            fill={fill}
            transform={`rotate(${Math.round(rnd() * 180)} ${r1(x)} ${r1(y)})`}
          />
        ),
      );
    }
    // A highlight on the larger granules gives them form without realism.
    if (kind !== 'dust')
      out.push(
        <g key="hl" fill={id.ground} opacity="0.35">
          {Array.from({ length: Math.round(count / 6) }, (_, i) => {
            const [x, y] = at();
            return <circle key={i} cx={r1(x)} cy={r1(y)} r={r1(lo * 0.32)} />;
          })}
        </g>,
      );
    return out;
  }
  const palette =
    kind === 'leaf-green' ? greens : kind === 'leaf-white' ? whites : browns;
  const tipColour = kind === 'leaf-green' ? '#c9cdae' : id.accent;
  const count = variant === 'strip' ? 70 : 96;
  for (let i = 0; i < count; i++) {
    const [x, y] = at();
    const tip = rnd() < 0.12;
    const len = (tip ? 14 : 24) + rnd() * (tip ? 10 : 22);
    const a = rnd() * Math.PI * 2;
    const ex = x + Math.cos(a) * len;
    const ey = y + Math.sin(a) * len;
    const bend = (rnd() - 0.5) * len * 0.9;
    const cx = (x + ex) / 2 - Math.sin(a) * bend;
    const cy = (y + ey) / 2 + Math.cos(a) * bend;
    const flat = kind === 'leaf-green' && rnd() < 0.35;
    out.push(
      <path
        key={i}
        d={`M${r1(x)} ${r1(y)}Q${r1(cx)} ${r1(cy)} ${r1(ex)} ${r1(ey)}`}
        stroke={tip ? tipColour : palette[Math.floor(rnd() * palette.length)]}
        strokeWidth={r1(flat ? 4.4 : tip ? 1.8 : 2.2 + rnd() * 1.4)}
        strokeLinecap="round"
        fill="none"
      />,
    );
  }
  return out;
}

export function MotifLines({
  motif,
  ink,
  width = W,
  height = H,
  opacity = 0.14,
}: {
  motif: Motif;
  ink: string;
  width?: number;
  height?: number;
  opacity?: number;
}) {
  const lines: ReactNode[] = [];
  const step = 18;
  if (motif === 'rollers')
    for (let x = -height; x < width; x += step / 1.5)
      lines.push(<path key={x} d={`M${x} ${height}L${x + height * 0.3} 0`} />);
  if (motif === 'rows')
    for (let y = 0; y < height + 40; y += step)
      lines.push(
        <path
          key={y}
          d={`M0 ${y}C${width * 0.3} ${y - 22} ${width * 0.6} ${y + 22} ${width} ${y}`}
        />,
      );
  if (motif === 'ledger') {
    for (let y = step; y < height; y += step)
      lines.push(<path key={`h${y}`} d={`M0 ${y}H${width}`} />);
    lines.push(<path key="m" d={`M${width * 0.18} 0V${height}`} />);
  }
  if (motif === 'river')
    for (let y = 0; y < height + 40; y += step * 1.2)
      lines.push(
        <path
          key={y}
          d={`M0 ${y}Q${width * 0.25} ${y - 14} ${width * 0.5} ${y}T${width} ${y}`}
        />,
      );
  if (motif === 'meridian')
    for (let i = 0; i < 12; i++)
      lines.push(
        <ellipse
          key={i}
          cx={width * 0.8}
          cy={height * 0.5}
          rx={i * 26}
          ry={height * 0.9}
          fill="none"
        />,
      );
  if (motif === 'veins') {
    lines.push(
      <path key="mid" d={`M0 ${height * 0.85}L${width} ${height * 0.15}`} />,
    );
    for (let i = 0; i < 16; i++) {
      const t = i / 16;
      const x = t * width;
      const y = height * 0.85 - t * height * 0.7;
      lines.push(
        <path key={i} d={`M${x} ${y}q30 -60 90 -70M${x} ${y}q60 30 70 90`} />,
      );
    }
  }
  if (motif === 'chevrons')
    for (let y = -step; y < height + step; y += step)
      lines.push(
        <path
          key={y}
          d={`M0 ${y}l${width / 2} ${step}l${width / 2} -${step}`}
        />,
      );
  if (motif === 'strands')
    for (let i = 0; i < 22; i++)
      lines.push(
        <path
          key={i}
          d={`M${i * 26 - 40} ${height}C${i * 26} ${height * 0.6} ${i * 26 - 30} ${height * 0.4} ${i * 26 + 10} 0`}
        />,
      );
  return (
    <g stroke={ink} strokeWidth="1" fill="none" opacity={opacity}>
      {lines}
    </g>
  );
}

const kindLabel: Record<Kind, string> = {
  bp: 'CTC · medium granules',
  bop: 'CTC · small granules',
  dust: 'CTC · fine particles',
  'leaf-black': 'Orthodox · twisted leaf',
  'leaf-green': 'Orthodox green · rolled leaf',
  'leaf-white': 'White · buds and leaf',
};

export function plateAlt(tea: PlateTea) {
  return `Illustration of ${tea.grade?.name ?? tea.teaType.name} ${kindLabel[kindFor(tea)].toLowerCase()} (graphic artwork, not a product photograph)`;
}

export function TeaPlate({
  tea,
  className,
  compact = false,
  decorative = false,
  fit = 'slice',
}: {
  tea: PlateTea;
  className?: string;
  /** Hide text labels for thumbnails, where the grade is printed beside it. */
  compact?: boolean;
  decorative?: boolean;
  /** `meet` keeps every label visible in containers that are not 4:3. */
  fit?: 'slice' | 'meet';
}) {
  const id = identityFor(tea.supplier);
  const variant = variantFor(tea);
  const kind = kindFor(tea);
  const code =
    tea.grade?.slug === 'whole-leaf'
      ? 'WL'
      : (tea.grade?.name ?? tea.teaType.name.slice(0, 2));
  const clip = `plate-${tea.id}`;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : plateAlt(tea)}
      preserveAspectRatio={`xMidYMid ${fit}`}
      style={{ background: id.ground }}
      data-variant={variant}
      data-kind={kind}
    >
      <rect width={W} height={H} fill={id.ground} />
      <MotifLines motif={id.motif} ink={id.ink} />
      {variant === 'sieve' && (
        <g>
          <defs>
            <clipPath id={clip}>
              <circle cx="292" cy="186" r="130" />
            </clipPath>
          </defs>
          <circle
            cx="292"
            cy="186"
            r="142"
            fill={id.ground}
            stroke={id.ink}
            strokeWidth="2"
          />
          <circle
            cx="292"
            cy="186"
            r="130"
            fill="none"
            stroke={id.ink}
            strokeOpacity="0.5"
          />
          <g clipPath={`url(#${clip})`} stroke={id.ink} strokeOpacity="0.16">
            {Array.from({ length: 30 }, (_, i) => (
              <path
                key={i}
                d={`M${162 + i * 9} 50V320M150 ${56 + i * 9}H440`}
              />
            ))}
          </g>
        </g>
      )}
      {variant === 'strip' && (
        <g>
          <rect
            x="24"
            y="120"
            width="432"
            height="120"
            fill={id.ground}
            stroke={id.ink}
            strokeOpacity="0.5"
          />
          {Array.from({ length: 28 }, (_, i) => (
            <path
              key={i}
              d={`M${24 + i * 16} 240v${i % 5 === 0 ? 12 : 6}`}
              stroke={id.ink}
              strokeOpacity="0.6"
            />
          ))}
        </g>
      )}
      <g>{particles(kind, variant, tea, id)}</g>
      {variant === 'drift' && !compact && (
        <g stroke={id.ink} strokeOpacity="0.7" fill="none">
          <path d="M290 196l60-110h70" />
          <circle cx="290" cy="196" r="4" fill={id.accent} stroke="none" />
        </g>
      )}
      {!compact && (
        <g fontFamily="var(--ds-font-ui), system-ui, sans-serif" fill={id.ink}>
          <text
            x="26"
            y="64"
            fontSize="46"
            fontWeight="650"
            fill={id.accent}
            fontFamily="var(--ds-font-brand), system-ui, sans-serif"
            letterSpacing="-1"
          >
            {code}
          </text>
          <text x="28" y="88" fontSize="13" letterSpacing="0.4">
            {kindLabel[kind]}
          </text>
          <text
            x="28"
            y={H - 22}
            fontSize="11"
            letterSpacing="1.4"
            opacity="0.8"
          >
            ILLUSTRATION · NOT A PRODUCT PHOTO
          </text>
          {variant === 'drift' && (
            <text x="356" y="80" fontSize="12">
              {tea.grade?.name ?? tea.teaType.name}
            </text>
          )}
        </g>
      )}
    </svg>
  );
}
