import type { ReactNode } from 'react';
import a from './process-art.module.css';
import { blob, ribbon, seeded } from './art-geometry';

/**
 * S75.1 manufacturing illustration family (hand-coded SVG, not generated
 * imagery and not photographs). One frame, one ink, one palette, one line
 * weight, so the seven scenes read as a set. Machinery is drawn generically:
 * silhouettes that explain the step, with no capacities, brands or settings.
 */

const INK = '#183f35';
const LEAF = '#77a17a';
const LEAF_D = '#3a6644';
const SAGE = '#e1ebdd';
const PAPER = '#f6f7f0';
const PARCH = '#f0ebdc';
const CLAY = '#c17b48';
const HONEY = '#f0bd62';
const TEA = '#3a2416';
const STEEL = '#a9b8b1';
const BRASS = '#c9a96e';

export type ArtKey =
  'pluck' | 'wither' | 'shape' | 'oxidise' | 'dry' | 'grade' | 'trade';

export const artLabel: Record<ArtKey, string> = {
  pluck:
    'Illustration: a pruned tea bush with one shoot of two leaves and a bud picked from its top',
  wither:
    'Illustration: a withering trough, with a fan blowing air through a bed of fresh leaf and moisture rising',
  shape:
    'Illustration: on the left an orthodox rolling machine twisting leaf into strips; on the right two toothed CTC rollers turning leaf into granules',
  oxidise:
    'Illustration: broken leaf on an oxidation bed, turning from green to copper brown over time',
  dry: 'Illustration: oxidised leaf carried through a hot-air dryer on moving trays and leaving as dark, dry tea',
  grade:
    'Illustration: stacked vibrating sieves separating finished tea into larger, medium and finer particles',
  trade:
    'Illustration: tea samples compared side by side in bowls and cups on a tasting bench',
};

/* Small deterministic helpers (no randomness at render: SSR-safe). */
const wave = (i: number, k = 1) => Math.sin(i * 12.9898 * k) * 0.5 + 0.5;
const r1 = (n: number) => Math.round(n * 10) / 10;

function leaf(len: number, w: number) {
  return `M0 0C${w} ${-len * 0.25} ${w * 0.8} ${-len * 0.8} 0 ${-len}C${-w * 0.8} ${-len * 0.8} ${-w} ${-len * 0.25} 0 0Z`;
}

function Frame({
  children,
  art,
  decorative,
}: {
  children: ReactNode;
  art: ArtKey;
  decorative?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 480 360"
      className={a.art}
      data-art={art}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : artLabel[art]}
      fontFamily="var(--ds-font-ui), system-ui, sans-serif"
    >
      <rect width="480" height="360" fill={PARCH} />
      <path d="M0 300H480" stroke={INK} strokeOpacity="0.22" />
      {children}
    </svg>
  );
}

function Label({ x, y, children }: { x: number; y: number; children: string }) {
  return (
    <text x={x} y={y} fontSize="14" fill={INK} letterSpacing="0.2">
      {children}
    </text>
  );
}

/* ---------- 1. Pluck ---------- */
function Pluck() {
  const tops = Array.from({ length: 23 }, (_, i) => 40 + i * 18);
  return (
    <>
      <path
        d={`M34 300V214${tops.map((x, i) => `Q${x + 9} ${186 + wave(i) * 14} ${x + 18} 206`).join('')}V300Z`}
        fill={LEAF_D}
      />
      {tops.map((x, i) => (
        <path
          key={x}
          d={leaf(18 + wave(i, 2) * 8, 6)}
          fill={i % 3 ? LEAF : '#8fb58f'}
          transform={`translate(${x + 9} ${206 + wave(i, 3) * 8}) rotate(${-40 + wave(i, 4) * 80})`}
        />
      ))}
      {Array.from({ length: 14 }, (_, i) => (
        <path
          key={i}
          d={leaf(16, 5)}
          fill="#2f5a3c"
          transform={`translate(${60 + i * 28} ${240 + wave(i, 5) * 40}) rotate(${-60 + wave(i, 6) * 120})`}
        />
      ))}
      <g className={a.lift}>
        <path
          d="M300 214C300 190 298 160 302 128"
          stroke={INK}
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d={leaf(46, 15)}
          fill={LEAF}
          stroke={INK}
          strokeWidth="1.5"
          transform="translate(301 176) rotate(-58)"
        />
        <path d="M301 176l-30 -18" stroke={PAPER} strokeOpacity="0.8" />
        <path
          d={leaf(40, 13)}
          fill="#8fb58f"
          stroke={INK}
          strokeWidth="1.5"
          transform="translate(300 152) rotate(52)"
        />
        <path d="M300 152l26 -20" stroke={PAPER} strokeOpacity="0.8" />
        <path
          d={leaf(30, 6)}
          fill="#cfdcb8"
          stroke={INK}
          strokeWidth="1.5"
          transform="translate(302 130) rotate(4)"
        />
      </g>
      <circle
        cx="300"
        cy="138"
        r="66"
        fill="none"
        stroke={HONEY}
        strokeWidth="2"
        strokeDasharray="5 6"
      />
      <path d="M236 120H150" stroke={INK} strokeOpacity="0.6" />
      <Label x={40} y={98}>
        Two leaves
      </Label>
      <Label x={40} y={118}>
        and a bud
      </Label>
      <Label x={40} y={338}>
        Plucked from the top of the bush
      </Label>
    </>
  );
}

/* ---------- 2. Wither ---------- */
function Wither() {
  return (
    <>
      <rect
        x="70"
        y="196"
        width="370"
        height="62"
        fill={SAGE}
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M90 258V300M420 258V300M255 258V300"
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M70 196H440"
        stroke={INK}
        strokeWidth="2"
        strokeDasharray="2 4"
      />
      {Array.from({ length: 60 }, (_, i) => (
        <path
          key={i}
          d={leaf(14 + wave(i) * 6, 5)}
          fill={i % 4 === 0 ? LEAF_D : i % 2 ? LEAF : '#8fb58f'}
          transform={`translate(${78 + i * 6} ${196 - wave(i, 2) * 10}) rotate(${-80 + wave(i, 3) * 160})`}
        />
      ))}
      <rect x="22" y="206" width="48" height="46" fill={INK} />
      <g className={a.fan} style={{ transformOrigin: '46px 229px' }}>
        {[0, 120, 240].map((d) => (
          <path
            key={d}
            d="M46 229c4 -14 14 -16 14 -6s-8 8 -14 6Z"
            fill={HONEY}
            transform={`rotate(${d} 46 229)`}
          />
        ))}
      </g>
      <circle cx="46" cy="229" r="3" fill={PAPER} />
      <g stroke={HONEY} strokeWidth="2" fill="none" strokeDasharray="6 6">
        <path d="M80 236H200c30 0 40 -20 40 -52V140" />
        <path d="M80 244H300c30 0 40 -20 40 -60V132" />
      </g>
      <path
        d="M233 146l7 -10 7 10M333 138l7 -10 7 10"
        stroke={HONEY}
        strokeWidth="2"
        fill="none"
      />
      <g className={a.rise} fill="#9fbcc0">
        {[150, 196, 270, 318, 384].map((x, i) => (
          <path
            key={x}
            d={`M${x} ${150 - (i % 2) * 18}c4 6 6 10 0 12 -6 -2 -4 -6 0 -12Z`}
          />
        ))}
      </g>
      <Label x={40} y={338}>
        Air through the leaf bed carries moisture away
      </Label>
    </>
  );
}

/* ---------- 3. Roll or cut ---------- */
function Shape() {
  return (
    <>
      {/* Orthodox rolling machine */}
      <path d="M38 300V108H212V300" stroke={INK} strokeWidth="3" fill="none" />
      <path d="M125 108V180" stroke={INK} strokeWidth="3" />
      <rect x="104" y="258" width="42" height="42" fill={INK} />
      <ellipse
        cx="125"
        cy="256"
        rx="92"
        ry="20"
        fill={BRASS}
        stroke={INK}
        strokeWidth="2"
      />
      <g className={a.orbit} style={{ transformOrigin: '125px 230px' }}>
        <rect
          x="88"
          y="186"
          width="74"
          height="58"
          fill={STEEL}
          stroke={INK}
          strokeWidth="2"
        />
        <ellipse
          cx="125"
          cy="186"
          rx="37"
          ry="9"
          fill={TEA}
          stroke={INK}
          strokeWidth="2"
        />
        <ellipse cx="125" cy="184" rx="24" ry="5" fill={INK} />
      </g>
      <ellipse
        cx="125"
        cy="250"
        rx="70"
        ry="13"
        fill="none"
        stroke={HONEY}
        strokeWidth="2"
        strokeDasharray="5 5"
      />
      <path d="M190 246l6 6-8 3" stroke={HONEY} strokeWidth="2" fill="none" />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          d={`M${56 + i * 18} ${266 + (i % 2) * 6}q6 -7 11 -1t11 -2`}
          stroke={i === 3 ? '#c4923f' : TEA}
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />
      ))}
      <path
        d="M240 96V316"
        stroke={INK}
        strokeOpacity="0.25"
        strokeDasharray="3 5"
      />
      {/* CTC rollers */}
      <path
        d="M318 96h74l-18 46h-38Z"
        fill={SAGE}
        stroke={INK}
        strokeWidth="2"
      />
      {Array.from({ length: 7 }, (_, i) => (
        <path
          key={i}
          d={leaf(12, 4)}
          fill={i % 2 ? LEAF : LEAF_D}
          transform={`translate(${334 + i * 7} ${128 - (i % 3) * 8}) rotate(${-50 + i * 17})`}
        />
      ))}
      {[
        [326, a.spinA],
        [386, a.spinB],
      ].map(([cx, cls]) => (
        <g
          key={cx as number}
          className={cls as string}
          style={{ transformOrigin: `${cx}px 192px` }}
        >
          <circle cx={cx as number} cy="192" r="30" fill={INK} />
          {Array.from({ length: 20 }, (_, i) => (
            <rect
              key={i}
              x={(cx as number) - 2}
              y="158"
              width="4"
              height="7"
              fill={HONEY}
              transform={`rotate(${i * 18} ${cx} 192)`}
            />
          ))}
        </g>
      ))}
      <g className={a.fall} fill={TEA}>
        {Array.from({ length: 16 }, (_, i) => (
          <circle
            key={i}
            cx={r1(346 + wave(i) * 20)}
            cy={r1(236 + wave(i, 2) * 40)}
            r={2.4 + wave(i, 3) * 1.6}
          />
        ))}
      </g>
      <path d="M318 300c10 -18 24 -24 38 -24s28 6 38 24Z" fill={TEA} />
      <Label x={40} y={338}>
        Orthodox: rolled
      </Label>
      <Label x={300} y={338}>
        CTC: cut into granules
      </Label>
    </>
  );
}

/* ---------- 4. Oxidise ---------- */
const mix = (t: number) => {
  const from = [111, 143, 78];
  const to = [138, 74, 34];
  return `rgb(${from.map((f, i) => Math.round(f + (to[i]! - f) * t)).join(' ')})`;
};

function Oxidise() {
  const bits = Array.from({ length: 120 }, (_, i) => ({
    x: 52 + (i / 120) * 376 + (wave(i) - 0.5) * 8,
    y: 214 + wave(i, 2) * 28,
    r: 3 + wave(i, 3) * 2.4,
  }));
  const dot = (b: (typeof bits)[number]) =>
    `M${r1(b.x - b.r)} ${r1(b.y)}a${r1(b.r)} ${r1(b.r * 0.7)} 0 1 0 ${r1(b.r * 2)} 0a${r1(b.r)} ${r1(b.r * 0.7)} 0 1 0 ${r1(-b.r * 2)} 0`;
  // Copper layer in eight colour steps along the bed (one path per step).
  const steps = Array.from({ length: 8 }, (_, k) =>
    bits.filter((b) => Math.min(7, Math.floor(((b.x - 52) / 376) * 8)) === k),
  );
  return (
    <>
      <rect
        x="40"
        y="206"
        width="400"
        height="44"
        fill={PAPER}
        stroke={INK}
        strokeWidth="2"
      />
      <path d="M52 250V300M428 250V300" stroke={INK} strokeWidth="2" />
      <path d={bits.map(dot).join('')} fill={mix(0)} />
      <g className={a.oxidise}>
        {steps.map((group, k) => (
          <path key={k} d={group.map(dot).join('')} fill={mix((k + 0.5) / 8)} />
        ))}
      </g>
      <g stroke={INK} strokeOpacity="0.25" fill="none">
        {[120, 220, 320].map((x) => (
          <path key={x} d={`M${x} 190c-8 -14 8 -22 0 -36s8 -22 0 -36`} />
        ))}
      </g>
      <path d="M52 276H420" stroke={INK} strokeWidth="1.5" />
      <path d="M412 270l10 6-10 6" stroke={INK} strokeWidth="1.5" fill="none" />
      <circle cx="60" cy="150" r="20" fill={mix(0)} />
      <circle cx="420" cy="150" r="20" fill={mix(1)} />
      <Label x={40} y={112}>
        Fresh
      </Label>
      <Label x={372} y={112}>
        Oxidised
      </Label>
      <Label x={40} y={338}>
        Time on the oxidation bed
      </Label>
    </>
  );
}

/* ---------- 5. Dry ---------- */
function Dry() {
  return (
    <>
      <path d="M30 104H170" stroke={INK} strokeWidth="2" />
      {Array.from({ length: 9 }, (_, i) => (
        <circle key={i} cx={40 + i * 14} cy="99" r="4" fill={mix(0.85)} />
      ))}
      <rect x="160" y="80" width="190" height="196" fill={INK} />
      <rect x="176" y="96" width="158" height="152" fill="#24584a" />
      {[120, 160, 200, 236].map((y, i) => (
        <g key={y}>
          <path d={`M186 ${y}H324`} stroke={STEEL} strokeWidth="3" />
          {Array.from({ length: 10 }, (_, j) => (
            <circle
              key={j}
              cx={192 + j * 13}
              cy={y - 4}
              r="3.4"
              fill={mix(0.85 + i * 0.05)}
              opacity={1 - i * 0.12}
            />
          ))}
        </g>
      ))}
      <path
        d="M326 120v40M184 160v40M326 200v36"
        stroke={HONEY}
        strokeWidth="2"
        strokeDasharray="4 4"
      />
      <g
        className={a.heat}
        stroke={CLAY}
        strokeWidth="2.5"
        fill="none"
        strokeLinecap="round"
      >
        {[210, 255, 300].map((x) => (
          <path key={x} d={`M${x} 296c-6 -8 6 -14 0 -22`} />
        ))}
      </g>
      <path d="M172 276V300M338 276V300" stroke={INK} strokeWidth="3" />
      <path d="M350 254l42 30" stroke={INK} strokeWidth="3" />
      <path d="M380 300c10 -18 24 -24 38 -24s28 6 38 24Z" fill="#24150c" />
      <Label x={30} y={88}>
        Oxidised leaf in
      </Label>
      <Label x={372} y={262}>
        Dry tea out
      </Label>
      <Label x={40} y={338}>
        Hot air dries the leaf on moving trays
      </Label>
    </>
  );
}

/* ---------- 6. Sort and grade ---------- */
function Grade() {
  const decks = [
    { y: 128, size: 5.2, n: 14 },
    { y: 184, size: 3.4, n: 20 },
    { y: 240, size: 1.8, n: 34 },
  ];
  return (
    <>
      <path
        d="M62 64h76l-22 36h-32Z"
        fill={SAGE}
        stroke={INK}
        strokeWidth="2"
      />
      <g className={a.shake}>
        {decks.map((d, k) => (
          <g key={d.y}>
            <path
              d={`M70 ${d.y}L318 ${d.y + 26}`}
              stroke={INK}
              strokeWidth="3"
            />
            <path
              d={`M70 ${d.y + 6}L318 ${d.y + 32}`}
              stroke={INK}
              strokeWidth="1.5"
              strokeDasharray="2 4"
            />
            {Array.from({ length: d.n }, (_, i) => {
              const t = (i + 0.5) / d.n;
              return (
                <circle
                  key={i}
                  cx={r1(80 + t * 228)}
                  cy={r1(d.y - d.size + t * 26 - wave(i + k * 7) * 2)}
                  r={d.size}
                  fill={TEA}
                />
              );
            })}
          </g>
        ))}
      </g>
      <g fill={TEA} opacity="0.75">
        {Array.from({ length: 10 }, (_, i) => (
          <circle
            key={i}
            cx={r1(110 + i * 20)}
            cy={r1(152 + (i % 3) * 10 + i * 2)}
            r="2"
          />
        ))}
        {Array.from({ length: 12 }, (_, i) => (
          <circle
            key={i}
            cx={r1(100 + i * 18)}
            cy={r1(210 + (i % 3) * 8 + i * 2)}
            r="1.2"
          />
        ))}
      </g>
      {decks.map((d, k) => (
        <g key={k}>
          <path
            d={`M318 ${d.y + 26}l${30 + k * 0} 0`}
            stroke={INK}
            strokeWidth="2"
          />
          <path
            d={`M${352 + k * 0} ${d.y + 30}h28v${12}h-28Z`}
            fill={k === 0 ? BRASS : k === 1 ? '#b8956b' : '#a07f5c'}
            stroke={INK}
            strokeWidth="1.5"
          />
          <text x="392" y={d.y + 41} fontSize="14" fill={INK}>
            {['Larger', 'Medium', 'Finer'][k]}
          </text>
        </g>
      ))}
      <Label x={40} y={338}>
        Sieves separate finished tea by particle size
      </Label>
    </>
  );
}

/* ---------- 7. Trade (samples) ---------- */
function Trade() {
  return (
    <>
      <path d="M30 252H450" stroke={INK} strokeWidth="3" />
      <path d="M50 252V300M430 252V300" stroke={INK} strokeWidth="3" />
      {[0, 1, 2].map((i) => {
        const x = 100 + i * 140;
        return (
          <g key={i}>
            <path
              d={`M${x - 58} 238q24 16 48 0Z`}
              fill={PAPER}
              stroke={INK}
              strokeWidth="1.5"
            />
            <path d={`M${x - 56} 238q22 10 44 0`} fill="none" />
            {Array.from({ length: 12 }, (_, j) => (
              <circle
                key={j}
                cx={r1(x - 52 + wave(j + i * 20) * 36)}
                cy={r1(236 - wave(j, 2) * 6)}
                r={i === 0 ? 3.2 : i === 1 ? 2.2 : 1.3}
                fill={TEA}
              />
            ))}
            <path
              d={`M${x} 214h44l-5 38h-34Z`}
              fill={PAPER}
              stroke={INK}
              strokeWidth="1.5"
            />
            <ellipse
              cx={x + 22}
              cy="216"
              rx="20"
              ry="4"
              fill={i === 2 ? '#7a3d17' : '#9a5422'}
            />
            <rect x={x - 22} y="262" width="24" height="18" fill={HONEY} />
            <text x={x - 14} y="276" fontSize="13" fill={INK}>
              {i + 1}
            </text>
          </g>
        );
      })}
      <Label x={40} y={338}>
        Samples compared side by side
      </Label>
    </>
  );
}

const scenes: Record<ArtKey, () => ReactNode> = {
  pluck: Pluck,
  wither: Wither,
  shape: Shape,
  oxidise: Oxidise,
  dry: Dry,
  grade: Grade,
  trade: Trade,
};

export function ProcessArt({
  art,
  decorative = false,
}: {
  art: ArtKey;
  decorative?: boolean;
}) {
  const Scene = scenes[art];
  return (
    <Frame art={art} decorative={decorative}>
      <Scene />
    </Frame>
  );
}

/* ---------- Method comparison scenes (CTC / orthodox) ---------- */

function Loupe({
  children,
  label,
  id,
}: {
  children: ReactNode;
  label: string;
  id: string;
}) {
  return (
    <g>
      <defs>
        <clipPath id={`loupe-${id}`}>
          <circle cx="352" cy="164" r="92" />
        </clipPath>
      </defs>
      <circle
        cx="352"
        cy="164"
        r="100"
        fill={PAPER}
        stroke={INK}
        strokeWidth="2"
      />
      <g clipPath={`url(#loupe-${id})`}>{children}</g>
      <path
        d="M282 236l-30 30"
        stroke={INK}
        strokeWidth="2"
        strokeOpacity="0.5"
      />
      <text x="290" y="292" fontSize="14" fill={INK}>
        {label}
      </text>
    </g>
  );
}

function CtcMethod() {
  const rnd = seeded('ctc-loupe');
  const grains = Array.from({ length: 150 }, () => {
    const ang = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * 96;
    return [
      352 + Math.cos(ang) * d,
      164 + Math.sin(ang) * d,
      6 + rnd() * 4,
    ] as const;
  }).sort((p, q) => p[1] - q[1]);
  return (
    <>
      <path
        d="M62 52h112l-24 50h-64Z"
        fill={SAGE}
        stroke={INK}
        strokeWidth="2"
      />
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          d={leaf(14, 5)}
          fill={i % 2 ? LEAF : LEAF_D}
          transform={`translate(${88 + i * 8} ${88 - (i % 3) * 10}) rotate(${-60 + i * 15})`}
        />
      ))}
      {[
        [78, a.spinA],
        [160, a.spinB],
      ].map(([cx, cls]) => (
        <g
          key={cx as number}
          className={cls as string}
          style={{ transformOrigin: `${cx}px 156px` }}
        >
          <circle cx={cx as number} cy="156" r="40" fill={INK} />
          <circle cx={cx as number} cy="156" r="8" fill={STEEL} />
          {Array.from({ length: 24 }, (_, i) => (
            <rect
              key={i}
              x={(cx as number) - 2.5}
              y="112"
              width="5"
              height="9"
              fill={HONEY}
              transform={`rotate(${i * 15} ${cx} 156)`}
            />
          ))}
        </g>
      ))}
      <g className={a.fall} fill={TEA}>
        {Array.from({ length: 18 }, (_, i) => (
          <circle
            key={i}
            cx={r1(104 + wave(i) * 30)}
            cy={r1(214 + wave(i, 2) * 46)}
            r={2.6 + wave(i, 3) * 1.8}
          />
        ))}
      </g>
      <path d="M70 300c14 -24 32 -32 50 -32s36 8 50 32Z" fill={TEA} />
      <Loupe id="ctc" label="Small, hard granules">
        <rect x="250" y="60" width="210" height="210" fill="#efe6d2" />
        {grains.map(([gx, gy, gr], i) => (
          <g key={i}>
            <path
              d={blob(gx, gy, gr, rnd)}
              fill={['#2f1c10', '#3a2416', '#47301c'][i % 3]}
            />
            <ellipse
              cx={r1(gx - gr * 0.3)}
              cy={r1(gy - gr * 0.35)}
              rx={r1(gr * 0.4)}
              ry={r1(gr * 0.22)}
              fill="#8a6440"
              opacity="0.7"
            />
          </g>
        ))}
      </Loupe>
      <Label x={40} y={338}>
        Toothed rollers crush, tear and curl the leaf
      </Label>
    </>
  );
}

function OrthodoxMethod() {
  const rnd = seeded('ortho-loupe');
  const strips = Array.from({ length: 34 }, (_, i) => {
    const ang = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * 80;
    const shape = ribbon(
      352 + Math.cos(ang) * d - 4,
      164 + Math.sin(ang) * d,
      44 + rnd() * 26,
      11 + rnd() * 4,
      rnd() * Math.PI * 2,
      (rnd() - 0.5) * 40,
      1.4 + rnd(),
    );
    return { ...shape, tip: i % 7 === 3, y: 164 + Math.sin(ang) * d };
  }).sort((p, q) => p.y - q.y);
  return (
    <>
      <path d="M30 300V92H230V300" stroke={INK} strokeWidth="3" fill="none" />
      <path d="M130 92V150" stroke={INK} strokeWidth="3" />
      <rect x="106" y="252" width="48" height="48" fill={INK} />
      <ellipse
        cx="130"
        cy="250"
        rx="104"
        ry="24"
        fill={BRASS}
        stroke={INK}
        strokeWidth="2"
      />
      {Array.from({ length: 7 }, (_, i) => (
        <path
          key={i}
          d={`M${48 + i * 28} ${246 + (i % 2) * 4}l14 6`}
          stroke={INK}
          strokeOpacity="0.35"
          strokeWidth="2"
        />
      ))}
      <g className={a.orbit} style={{ transformOrigin: '130px 220px' }}>
        <rect
          x="86"
          y="160"
          width="88"
          height="76"
          fill={STEEL}
          stroke={INK}
          strokeWidth="2"
        />
        <ellipse
          cx="130"
          cy="160"
          rx="44"
          ry="10"
          fill={TEA}
          stroke={INK}
          strokeWidth="2"
        />
        <ellipse cx="130" cy="156" rx="30" ry="6" fill={INK} />
      </g>
      <ellipse
        cx="130"
        cy="244"
        rx="80"
        ry="15"
        fill="none"
        stroke={HONEY}
        strokeWidth="2"
        strokeDasharray="5 5"
      />
      <path d="M204 240l7 7-9 3" stroke={HONEY} strokeWidth="2" fill="none" />
      <Loupe id="orthodox" label="Long, twisted strips">
        <rect x="250" y="60" width="210" height="210" fill="#efe6d2" />
        {strips.map((s, i) => (
          <g key={i}>
            <path
              d={s.body}
              fill={
                s.tip ? '#c4923f' : ['#2f1c10', '#3a2416', '#47301c'][i % 3]
              }
            />
            <path
              d={s.spine}
              fill="none"
              stroke={s.tip ? '#e6c27a' : '#7a5536'}
              strokeWidth="1"
              strokeOpacity="0.6"
            />
          </g>
        ))}
      </Loupe>
      <Label x={40} y={338}>
        A rolling table twists the leaf under pressure
      </Label>
    </>
  );
}

export function MethodArt({ method }: { method: 'ctc' | 'orthodox' }) {
  return (
    <svg
      viewBox="0 0 480 360"
      className={a.art}
      aria-hidden="true"
      fontFamily="var(--ds-font-ui), system-ui, sans-serif"
    >
      <rect width="480" height="360" fill={PARCH} />
      <path d="M0 300H480" stroke={INK} strokeOpacity="0.22" />
      {method === 'ctc' ? <CtcMethod /> : <OrthodoxMethod />}
    </svg>
  );
}
