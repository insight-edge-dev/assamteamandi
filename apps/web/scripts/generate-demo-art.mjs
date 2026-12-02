// S70 demo artwork generator. Original, procedurally drawn SVG illustrations.
// Not photographs and never presented as photographs of any business.
//
//   node apps/web/scripts/generate-demo-art.mjs
//
// Tea visuals follow the record's processing and grade:
//   CTC BP   -> medium granules     CTC BOP -> small granules
//   CTC Dust -> fine particles      Orthodox black -> long twisted leaf
//   Orthodox green -> flat green leaf
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'public',
  'demo-media',
);
const manifestPath = join(root, 'manifest.json');

// Records verified against the local demo API (id | supplier | type | grade | processing).
const teas = `
4b4046ad-0ddd-48ee-b5e6-0d287b3e7829|tinsukia-tea-exchange|breakfast-black-tea|black|BP|ctc
67637fa5-98da-40a5-a938-15976a7588ca|tezpur-tea-supply|breakfast-black-tea|black|BP|ctc
77c4fadb-3401-45d0-9982-b745927c790f|borpathar-leaf-works|breakfast-black-tea|black|BP|ctc
7f3d7227-c9bd-4ecc-bbb8-76e32d00c644|upper-assam-tea-studio|breakfast-black-tea|black|Whole leaf|orthodox
adb9e92c-1ddd-434a-956c-dc4255655355|namrup-tea-collective|breakfast-black-tea|black|Whole leaf|orthodox
b2db6599-db3b-41da-b52f-4fe146763a33|jorhat-tea-traders|breakfast-black-tea|black|BP|ctc
389782f8-cf2d-4956-862f-bd8a0f7cc247|sivasagar-leaf-company|breakfast-green-tea|green|Whole leaf|orthodox
7902f040-712d-4086-afd6-e8a0233c7390|brahmaputra-tea-house|breakfast-green-tea|green|Whole leaf|orthodox
048f63f4-c8ac-463b-ad46-b512f65f0452|tinsukia-tea-exchange|everyday-black-tea|black|BOP|ctc
31130873-7fdf-4a44-aa67-21ba6def25c9|upper-assam-tea-studio|everyday-black-tea|black|Whole leaf|orthodox
6ba5ab70-51b2-417c-8769-f109b2a67696|tezpur-tea-supply|everyday-black-tea|black|BOP|ctc
7ed54345-c536-4e16-9a89-cb98728e159e|namrup-tea-collective|everyday-black-tea|black|Whole leaf|orthodox
a128819f-afd1-40a3-aad4-60278b7b2818|borpathar-leaf-works|everyday-black-tea|black|BOP|ctc
ccba37d7-cf2d-48d7-90b7-a9f2f469d4b1|jorhat-tea-traders|everyday-black-tea|black|BOP|ctc
819fc074-1267-46b7-bc98-b33901ccd96e|sivasagar-leaf-company|everyday-green-tea|green|Whole leaf|orthodox
f40bb3be-908a-481f-bfc7-7ce61656ab4c|brahmaputra-tea-house|everyday-green-tea|green|Whole leaf|orthodox
2711989d-2af8-4494-b014-381af186f5f2|jorhat-tea-traders|select-black-tea|black|Dust|ctc
58d4a4b0-d85d-4806-95fe-98bbff53544e|namrup-tea-collective|select-black-tea|black|Whole leaf|orthodox
71b66e9f-0890-425d-8371-a587ae307b5d|borpathar-leaf-works|select-black-tea|black|Dust|ctc
984e1852-f7b6-49f1-9513-45051ea57303|tezpur-tea-supply|select-black-tea|black|Dust|ctc
c2714d05-6d22-46d5-8b28-f77db846f23c|upper-assam-tea-studio|select-black-tea|black|Whole leaf|orthodox
d5eee943-bad5-4898-8281-da0cd7313d6a|tinsukia-tea-exchange|select-black-tea|black|Dust|ctc
70430e64-3cde-4466-8200-e97c38f5c3fb|sivasagar-leaf-company|select-green-tea|green|Whole leaf|orthodox
c6a09dae-b74f-4e1f-a43f-6dd2b31ffeff|brahmaputra-tea-house|select-green-tea|green|Whole leaf|orthodox`
  .trim()
  .split('\n')
  .map((line) => {
    const [id, supplier, slug, type, grade, processing] = line.split('|');
    return { id, supplier, slug, type, grade, processing };
  });

// Supplier palettes match their S70 marks.
const palettes = {
  'borpathar-leaf-works': {
    base: '#16382b',
    accent: '#e6b98a',
    soft: '#8fc27a',
    role: 'factory',
  },
  'brahmaputra-tea-house': {
    base: '#1d6b54',
    accent: '#e4f2ea',
    soft: '#3c9a70',
    role: 'brand',
  },
  'jorhat-tea-traders': {
    base: '#1f2f3a',
    accent: '#f0c069',
    soft: '#4b6476',
    role: 'distributor',
  },
  'namrup-tea-collective': {
    base: '#2d5f1a',
    accent: '#e0a83a',
    soft: '#9fcf7e',
    role: 'estate',
  },
  'sivasagar-leaf-company': {
    base: '#0f4d3a',
    accent: '#f2d680',
    soft: '#7fc49b',
    role: 'botanical',
  },
  'tezpur-tea-supply': {
    base: '#3c4842',
    accent: '#b3623a',
    soft: '#cdd5d0',
    role: 'logistics',
  },
  'tinsukia-tea-exchange': {
    base: '#7a4a14',
    accent: '#f6d79a',
    soft: '#a9d18e',
    role: 'export',
  },
  'upper-assam-tea-studio': {
    base: '#141c18',
    accent: '#e2b03c',
    soft: '#5d6a62',
    role: 'editorial',
  },
};

function rng(seedText) {
  let h = 2166136261;
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
const f = (n) => Math.round(n * 10) / 10;

function teaSvg(tea) {
  const r = rng(tea.id);
  const W = 500;
  const H = 400;
  const parts = [];
  const ctc = tea.processing === 'ctc';
  const green = tea.type === 'green';
  const bg = green ? '#e9efd8' : '#efe4d6';
  parts.push(`<rect width="${W}" height="${H}" fill="${bg}"/>`);
  if (ctc) {
    const size = tea.grade === 'Dust' ? 1.6 : tea.grade === 'BOP' ? 3.2 : 4.6;
    const count = tea.grade === 'Dust' ? 2600 : tea.grade === 'BOP' ? 620 : 360;
    const tones = ['#2a170d', '#3b2213', '#4a2c17', '#5b3a1e', '#6e4825'];
    // A heap: denser toward the lower centre, with a soft shadow.
    parts.push(
      `<ellipse cx="${W / 2}" cy="${H * 0.82}" rx="${W * 0.42}" ry="${H * 0.07}" fill="#000" opacity=".08"/>`,
    );
    // One round-capped path per tone keeps hundreds of particles light.
    const paths = tones.map(() => []);
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r());
      const x = W / 2 + Math.cos(a) * d * W * 0.4;
      const y = H * 0.6 + Math.sin(a) * d * H * 0.26 - (1 - d) * H * 0.12;
      const len = tea.grade === 'Dust' ? 0 : size * (0.3 + r() * 0.5);
      const turn = r() * Math.PI;
      paths[(r() * 5) | 0].push(
        `M${f(x)} ${f(y)}l${f(Math.cos(turn) * len)} ${f(Math.sin(turn) * len)}`,
      );
    }
    paths.forEach((d, i) =>
      parts.push(
        `<path d="${d.join('')}" stroke="${tones[i]}" stroke-width="${f(size * 1.5)}" stroke-linecap="round" fill="none"/>`,
      ),
    );
  } else {
    const tones = green
      ? ['#5f7a2e', '#6f8a35', '#7f9a44', '#55702a', '#8aa552']
      : ['#24150c', '#33200f', '#422914', '#2c1a0e', '#4d3018'];
    const count = green ? 46 : 70;
    for (let i = 0; i < count; i++) {
      const x = 40 + r() * (W - 80);
      const y = 60 + r() * (H - 120);
      const len = (green ? 60 : 70) + r() * 50;
      const rot = (r() * 180) | 0;
      const bend = (r() - 0.5) * 28;
      const width = green ? 9 + r() * 6 : 4 + r() * 3;
      const tone = tones[(r() * 5) | 0];
      if (green) {
        parts.push(
          `<path d="M0 0 Q${f(len / 2)} ${f(-width + bend / 3)} ${f(len)} 0 Q${f(len / 2)} ${f(width + bend / 3)} 0 0Z" fill="${tone}" opacity=".92" transform="translate(${f(x)} ${f(y)}) rotate(${rot})"/>`,
        );
      } else {
        parts.push(
          `<path d="M0 0 C${f(len * 0.3)} ${f(bend)} ${f(len * 0.6)} ${f(-bend)} ${f(len)} ${f(bend / 2)}" stroke="${tone}" stroke-width="${f(width)}" stroke-linecap="round" fill="none" transform="translate(${f(x)} ${f(y)}) rotate(${rot})"/>`,
        );
        // Occasional golden tip on whole-leaf black tea.
        if (r() < 0.18)
          parts.push(
            `<circle cx="0" cy="0" r="${f(width * 0.7)}" fill="#c99a3e" transform="translate(${f(x)} ${f(y)}) rotate(${rot}) translate(${f(len)} ${f(bend / 2)})"/>`,
          );
      }
    }
  }
  const label = ctc
    ? `CTC ${tea.grade}`
    : green
      ? 'Orthodox green'
      : 'Orthodox black';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Illustration of ${label} tea">${parts.join('')}</svg>\n`;
}

function coverSvg(slug, p) {
  const r = rng(slug);
  const W = 1600;
  const H = 600;
  const parts = [`<rect width="${W}" height="${H}" fill="${p.base}"/>`];
  const line = (d, o = 0.35, w = 2) =>
    parts.push(
      `<path d="${d}" fill="none" stroke="${p.accent}" stroke-width="${w}" opacity="${o}"/>`,
    );
  if (p.role === 'estate' || p.role === 'botanical') {
    for (let i = 0; i < 9; i++) {
      const y = 260 + i * 42;
      line(
        `M0 ${y} C400 ${y - 60 - r() * 40} 800 ${y + 40} 1200 ${y - 30} S1600 ${y - 10} 1600 ${y - 10}`,
        0.18 + i * 0.04,
        3,
      );
    }
    parts.push(
      `<circle cx="${1240 + r() * 120}" cy="150" r="70" fill="${p.accent}" opacity=".35"/>`,
    );
  } else if (p.role === 'factory') {
    for (let x = 0; x <= W; x += 80) line(`M${x} 0V${H}`, 0.08, 1);
    for (let y = 0; y <= H; y += 80) line(`M0 ${y}H${W}`, 0.08, 1);
    for (let i = 0; i < 5; i++)
      parts.push(
        `<circle cx="${1050 + i * 90}" cy="${300 + (i % 2) * 60}" r="${46 + r() * 30}" fill="none" stroke="${p.accent}" stroke-width="10" stroke-dasharray="14 10" opacity=".3"/>`,
      );
  } else if (p.role === 'distributor' || p.role === 'logistics') {
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 7; col++)
        parts.push(
          `<rect x="${900 + col * 96}" y="${120 + row * 96}" width="80" height="80" rx="8" fill="${p.accent}" opacity="${f(0.08 + r() * 0.25)}"/>`,
        );
    for (let i = 0; i < 6; i++)
      line(`M${100 + i * 120} 420 l60 -60 l-60 -60`, 0.25, 6);
  } else if (p.role === 'export') {
    for (let i = 0; i < 7; i++)
      parts.push(
        `<ellipse cx="1240" cy="300" rx="${40 + i * 40}" ry="260" fill="none" stroke="${p.accent}" stroke-width="2" opacity=".25"/>`,
      );
    for (let i = -3; i <= 3; i++) line(`M960 ${300 + i * 70} H1520`, 0.2, 2);
  } else {
    // brand and editorial
    parts.push(
      `<circle cx="1250" cy="300" r="220" fill="${p.accent}" opacity=".85"/>`,
    );
    parts.push(
      `<path d="M1250 470c-90-50-110-180-20-300 90 50 110 180 20 300Z" fill="${p.base}"/>`,
    );
    for (let i = 0; i < 4; i++) line(`M0 ${120 + i * 110} H760`, 0.12, 1);
  }
  // Soft gradient so overlaid text stays legible on the left.
  parts.unshift(
    `<defs><linearGradient id="fade" x1="0" x2="1"><stop offset="0" stop-color="${p.base}"/><stop offset=".55" stop-color="${p.base}" stop-opacity="0"/></linearGradient></defs>`,
  );
  parts.push(`<rect width="${W}" height="${H}" fill="url(#fade)"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${parts.join('')}</svg>\n`;
}

mkdirSync(join(root, 'teas'), { recursive: true });
mkdirSync(join(root, 'covers'), { recursive: true });
const teaEntries = teas.map((tea) => {
  const file = `demo-media/teas/${tea.id}.svg`;
  writeFileSync(join(root, 'teas', `${tea.id}.svg`), teaSvg(tea));
  return {
    productId: tea.id,
    supplier: tea.supplier,
    slug: tea.slug,
    depicts:
      tea.processing === 'ctc'
        ? `CTC ${tea.grade}`
        : `orthodox ${tea.type} whole leaf`,
    file,
  };
});
const coverEntries = Object.entries(palettes).map(([slug, palette]) => {
  writeFileSync(join(root, 'covers', `${slug}.svg`), coverSvg(slug, palette));
  return { slug, motif: palette.role, file: `demo-media/covers/${slug}.svg` };
});
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
manifest.version = 's70-2';
manifest.generated = '2026-12-02';
manifest.products = {
  source:
    'Procedural original SVG (apps/web/scripts/generate-demo-art.mjs); illustrations, not photographs',
  items: teaEntries,
};
manifest.covers = {
  source: 'Procedural original SVG (same generator)',
  items: coverEntries,
};
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
// Typed list so the app only references files that exist.
const generated = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'src',
  'lib',
  'demo-art.generated.ts',
);
writeFileSync(
  generated,
  [
    '// Generated by apps/web/scripts/generate-demo-art.mjs. Do not edit.',
    `export const demoTeaArtIds: ReadonlySet<string> = new Set(${JSON.stringify(teaEntries.map((e) => e.productId))});`,
    `export const demoCoverSlugs: ReadonlySet<string> = new Set(${JSON.stringify(coverEntries.map((e) => e.slug))});`,
    '',
  ].join('\n'),
);
console.log(`teas ${teaEntries.length}, covers ${coverEntries.length}`);
