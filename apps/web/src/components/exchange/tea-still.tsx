import { r1, ribbon, seeded } from './art-geometry';
import { identityFor, type Identity } from './identity';
import {
  kindFor,
  MotifLines,
  plateAlt,
  variantFor,
  type PlateTea,
} from './tea-plate';

/**
 * S75.1 "still life" grade plates, proposed to replace the S75 diagram-style
 * plates (owner decision pending; see `PLATE_STYLE` in plate.tsx).
 *
 * Hand-coded, procedural SVG illustrations: each tea is drawn as dry leaf
 * resting on a surface (a heap, a tasting dish or a spill) with contact
 * shadows and lit particles, so grades read as material rather than as
 * technical diagrams. Particle size and form follow the listing only:
 * CTC BP medium granules, BOP small granules, dust fine particles, orthodox
 * leaf as twisted strips, green leaf flatter and olive, white leaf as downy
 * buds. They are illustrations, not photographs of any supplier's stock, and
 * print that label.
 */

const W = 480;
const H = 360;

type Scene = 'heap' | 'dish' | 'spill';
const sceneFor = (tea: PlateTea): Scene =>
  ({ sieve: 'dish', drift: 'spill', strip: 'heap' })[variantFor(tea)] as Scene;

/** Where particles sit for each scene; returns [x, y] with y used for depth. */
function placer(scene: Scene, rnd: () => number) {
  const tri = () => rnd() + rnd() - 1;
  if (scene === 'heap')
    return () => {
      const u = Math.sqrt(rnd());
      const y = 118 + u * 138;
      const half = 18 + u * 150;
      return [300 + tri() * half, y + tri() * 6] as const;
    };
  if (scene === 'dish')
    return () => {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd());
      return [300 + Math.cos(a) * d * 118, 196 + Math.sin(a) * d * 80] as const;
    };
  return () => {
    // A small heap with a trail spilling to the lower right.
    if (rnd() < 0.62) {
      const u = Math.sqrt(rnd());
      return [228 + tri() * (14 + u * 92), 150 + u * 96] as const;
    }
    const t = Math.pow(rnd(), 0.7);
    return [
      250 + t * 196 + tri() * (34 - t * 22),
      238 + t * 58 + tri() * (16 - t * 8),
    ] as const;
  };
}

const browns = ['#24150c', '#2f1c10', '#3a2416', '#47301c', '#553823'];
const lit = ['#7a5536', '#8a6440', '#6d4a2e'];
const greens = ['#4a5a2c', '#5a6b36', '#6b7a44', '#3e4c25', '#607040'];
const silvers = ['#b9b99a', '#a9ab88', '#c7c5aa', '#9ea183'];

function surface(scene: Scene, id: Identity, key: string) {
  const shadow = `still-shadow-${key}`;
  return (
    <>
      <defs>
        <radialGradient id={shadow}>
          <stop offset="0" stopColor={id.ink} stopOpacity="0.32" />
          <stop offset="0.7" stopColor={id.ink} stopOpacity="0.08" />
          <stop offset="1" stopColor={id.ink} stopOpacity="0" />
        </radialGradient>
      </defs>
      {scene === 'dish' ? (
        <g>
          <ellipse
            cx="306"
            cy="214"
            rx="168"
            ry="118"
            fill={`url(#${shadow})`}
          />
          <ellipse cx="300" cy="200" rx="150" ry="108" fill="#f7f4ea" />
          <ellipse
            cx="300"
            cy="200"
            rx="150"
            ry="108"
            fill="none"
            stroke={id.ink}
            strokeOpacity="0.28"
          />
          <ellipse cx="300" cy="198" rx="132" ry="92" fill="#ece7d6" />
        </g>
      ) : scene === 'heap' ? (
        <ellipse cx="304" cy="262" rx="190" ry="34" fill={`url(#${shadow})`} />
      ) : (
        <g>
          <ellipse
            cx="232"
            cy="252"
            rx="130"
            ry="28"
            fill={`url(#${shadow})`}
          />
          <ellipse
            cx="370"
            cy="298"
            rx="110"
            ry="16"
            fill={`url(#${shadow})`}
          />
        </g>
      )}
    </>
  );
}

/**
 * Particles are merged into a few <path> elements: one per depth band and
 * colour. Bands are painted back to front, so nearer particles still overlap
 * the ones behind, while a plate stays around 50 elements instead of
 * thousands (smaller HTML, smaller RSC payload, faster layout).
 */
const BANDS = 6;

/** An irregular six-sided granule in relative commands (compact markup). */
function granule(x: number, y: number, r: number, rnd: () => number) {
  let px = x + r;
  let py = y;
  let d = `M${r1(px)} ${r1(py)}`;
  for (let i = 1; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const k = r * (0.8 + rnd() * 0.32);
    const nx = x + Math.cos(a) * k;
    const ny = y + Math.sin(a) * k * 0.86;
    d += `l${r1(nx - px)} ${r1(ny - py)}`;
    px = nx;
    py = ny;
  }
  return `${d}z`;
}

function leaves(
  kind: ReturnType<typeof kindFor>,
  scene: Scene,
  tea: PlateTea,
  density = 1,
) {
  const rnd = seeded(`${tea.id}:still`);
  const at = placer(scene, rnd);
  // band -> layer key -> path data; layer keys keep paint order within a band.
  const bands = Array.from({ length: BANDS }, () => new Map<string, string>());
  const bandOf = (y: number) =>
    Math.max(0, Math.min(BANDS - 1, Math.floor(((y - 100) / 200) * BANDS)));
  const add = (y: number, key: string, d: string) => {
    const band = bands[bandOf(y)]!;
    band.set(key, (band.get(key) ?? '') + d);
  };
  if (kind === 'bp' || kind === 'bop' || kind === 'dust') {
    const [count, lo, hi] =
      kind === 'bp'
        ? [460, 3.6, 5.4]
        : kind === 'bop'
          ? [640, 2.3, 3.4]
          : [1400, 0.8, 1.5];
    const total = Math.round(count * density);
    for (let i = 0; i < total; i++) {
      const [x, y] = at();
      const r = lo + rnd() * (hi - lo);
      const fill = browns[Math.floor(rnd() * browns.length)]!;
      if (kind === 'dust') {
        add(
          y,
          `0|fill|${fill}`,
          `M${r1(x)} ${r1(y)}h${r1(r)}v${r1(r)}h${r1(-r)}z`,
        );
        continue;
      }
      add(y, `0|fill|${fill}`, granule(x, y, r, rnd));
      if (rnd() < 0.55)
        add(
          y,
          `1|glint|${lit[Math.floor(rnd() * lit.length)]}`,
          `M${r1(x - r * 0.55)} ${r1(y - r * 0.32)}l${r1(r * 0.45)} -${r1(r * 0.1)}`,
        );
    }
  } else {
    const green = kind === 'leaf-green';
    const white = kind === 'leaf-white';
    const count = Math.round((white ? 64 : green ? 110 : 140) * density);
    for (let i = 0; i < count; i++) {
      const [x, y] = at();
      const tip = !green && !white && rnd() < 0.14;
      const len = white
        ? 26 + rnd() * 16
        : tip
          ? 13 + rnd() * 9
          : 16 + rnd() * (green ? 22 : 14);
      const width = white
        ? 8
        : green
          ? 8 + rnd() * 3
          : tip
            ? 3.6
            : 6 + rnd() * 2.6;
      const angle = rnd() * Math.PI * 2;
      const bend = (rnd() - 0.5) * len * (green ? 0.35 : 1.1);
      const shape = ribbon(
        x,
        y,
        len,
        width,
        angle,
        bend,
        white ? 0.2 : green ? 0.8 : 1.2 + rnd() * 1.2,
      );
      const fill = white
        ? silvers[Math.floor(rnd() * silvers.length)]!
        : tip
          ? '#c4923f'
          : (green ? greens : browns)[Math.floor(rnd() * 5)]!;
      const spine = white
        ? '#ffffff'
        : tip
          ? '#e6c27a'
          : green
            ? '#8e9c62'
            : '#7a5536';
      add(y, `0|fill|${fill}`, shape.body);
      add(y, `1|spine|${spine}`, shape.spine);
    }
  }
  const white = kind === 'leaf-white';
  return bands.flatMap((band, b) =>
    [...band.entries()]
      .sort(([k1], [k2]) => k1.localeCompare(k2))
      .map(([key, d]) => {
        const [, role, colour] = key.split('|');
        if (role === 'fill')
          return (
            <path
              key={`${b}${key}`}
              d={d}
              fill={colour}
              stroke={white ? '#6f7356' : undefined}
              strokeWidth={white ? 0.6 : undefined}
            />
          );
        if (role === 'glint')
          return (
            <path
              key={`${b}${key}`}
              d={d}
              fill="none"
              stroke={colour}
              strokeWidth={kind === 'bp' ? 1.8 : 1.2}
              strokeLinecap="round"
              opacity="0.75"
            />
          );
        return (
          <path
            key={`${b}${key}`}
            d={d}
            fill="none"
            stroke={colour}
            strokeOpacity={white ? 0.9 : 0.55}
            strokeWidth={white ? 1.2 : 0.8}
            strokeLinecap="round"
          />
        );
      }),
  );
}

const kindLabel = {
  bp: 'CTC · medium granules',
  bop: 'CTC · small granules',
  dust: 'CTC · fine particles',
  'leaf-black': 'Orthodox · twisted leaf',
  'leaf-green': 'Orthodox green · rolled leaf',
  'leaf-white': 'White · buds and leaf',
} as const;

export function StillPlate({
  tea,
  className,
  compact = false,
  decorative = false,
  fit = 'slice',
}: {
  tea: PlateTea;
  className?: string;
  compact?: boolean;
  decorative?: boolean;
  fit?: 'slice' | 'meet';
}) {
  const id = identityFor(tea.supplier);
  const scene = sceneFor(tea);
  const kind = kindFor(tea);
  const code =
    tea.grade?.slug === 'whole-leaf'
      ? 'WL'
      : (tea.grade?.name ?? tea.teaType.name.slice(0, 2));
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : plateAlt(tea)}
      preserveAspectRatio={`xMidYMid ${fit}`}
      style={{ background: id.ground }}
      data-art="still"
      data-scene={scene}
    >
      <rect width={W} height={H} fill={id.ground} />
      <MotifLines motif={id.motif} ink={id.ink} opacity={0.07} />
      {surface(scene, id, tea.id)}
      <g>{leaves(kind, scene, tea, compact ? 0.5 : 1)}</g>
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
        </g>
      )}
    </svg>
  );
}
