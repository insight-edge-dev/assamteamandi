/** Pure SVG geometry shared by the grade plates and process art (no server imports). */

export const r1 = (n: number) => Math.round(n * 10) / 10;

export function seeded(text: string) {
  let h = 2166136261 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function blob(x: number, y: number, r: number, rnd: () => number) {
  const n = 6;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const d = r * (0.78 + rnd() * 0.36);
    return [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86];
  });
  const mid = (p: number[], q: number[]) => [
    (p[0]! + q[0]!) / 2,
    (p[1]! + q[1]!) / 2,
  ];
  let d = '';
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % n]!;
    const m = mid(p, q);
    d +=
      i === 0
        ? `M${r1(mid(pts[n - 1]!, p)[0]!)} ${r1(mid(pts[n - 1]!, p)[1]!)}`
        : '';
    d += `Q${r1(p[0]!)} ${r1(p[1]!)} ${r1(m[0]!)} ${r1(m[1]!)}`;
  }
  return `${d}Z`;
}

/** A tapering, twisting ribbon along a quadratic curve: one rolled leaf. */
export function ribbon(
  x: number,
  y: number,
  len: number,
  width: number,
  angle: number,
  bend: number,
  twists: number,
) {
  const ex = x + Math.cos(angle) * len;
  const ey = y + Math.sin(angle) * len;
  const cx = (x + ex) / 2 - Math.sin(angle) * bend;
  const cy = (y + ey) / 2 + Math.cos(angle) * bend;
  const N = 9;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * cx + t * t * ex;
    const py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * cy + t * t * ey;
    const dx = 2 * (1 - t) * (cx - x) + 2 * t * (ex - cx);
    const dy = 2 * (1 - t) * (cy - y) + 2 * t * (ey - cy);
    const l = Math.hypot(dx, dy) || 1;
    const w =
      (width / 2) *
      Math.pow(Math.sin(Math.PI * t), 0.6) *
      (0.35 + 0.65 * Math.abs(Math.cos(t * twists * Math.PI)));
    left.push(`${r1(px - (dy / l) * w)} ${r1(py + (dx / l) * w)}`);
    right.unshift(`${r1(px + (dy / l) * w)} ${r1(py - (dx / l) * w)}`);
  }
  return {
    body: `M${left.join('L')}L${right.join('L')}Z`,
    spine: `M${r1(x)} ${r1(y)}Q${r1(cx)} ${r1(cy)} ${r1(ex)} ${r1(ey)}`,
  };
}
