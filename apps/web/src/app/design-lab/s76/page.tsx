import type { Metadata } from 'next';
import Link from 'next/link';
import ix from '../../../components/s76/s76.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'S76 art-direction concepts (local only) | Assam Tea Mandi',
};

const concepts = [
  {
    id: 'A',
    href: '/design-lab/s76/a',
    name: 'Cinematic Assam',
    direction: 'A · Modern editorial',
    type: 'Outfit 800 display, Fraunces italic accent, DM Sans text',
    specimen: { font: 'var(--ix-outfit)', weight: 800, italic: false },
    palette: ['#0c1f19', '#f6f3ea', '#efe9da', '#f0bd62', '#c17b48'],
    signature:
      'Full-bleed estate photography; a scroll-masked “statement” band with live counts.',
    interaction: 'District filter over supplier “credits”; swipeable tea rail.',
    mobile: 'Tall photo crop, stacked search, credits list as big type.',
  },
  {
    id: 'B',
    href: '/design-lab/s76/b',
    name: 'Modern Tea Exchange',
    direction: 'B · Premium heritage',
    type: 'Fraunces roman (optical size) display, Instrument Sans text',
    specimen: { font: 'var(--ix-fraunces)', weight: 400, italic: false },
    palette: ['#f2ede0', '#fbf8f0', '#18221e', '#0f2a23', '#a85f2c'],
    signature:
      'A dark “grade sheet”: every listed grade, its teas and suppliers, open in place.',
    interaction:
      'Role filter over supplier identities; keyboard tabs over the catalog.',
    mobile:
      'Masthead strip, collage then live index; shelf becomes a snap rail.',
  },
  {
    id: 'C',
    href: '/design-lab/s76/c',
    name: 'Interactive Tea Industry',
    direction: 'C · Industrial modern',
    type: 'Bricolage Grotesque at 75% width display, DM Sans text',
    specimen: { font: 'var(--ix-bricolage)', weight: 760, italic: false },
    palette: ['#0e231d', '#15322a', '#ece8da', '#f0bd62', '#77a17a'],
    signature:
      'A supplier × grade matrix built from the live catalog; “leaf to lot” process stepper.',
    interaction:
      'Leaf-style explorer and process stepper are native radio groups (work without JS); grade filter on the matrix.',
    mobile:
      'Explorer first; the matrix turns into supplier cards showing only carried grades.',
  },
] as const;

/** Side-by-side index of the three S76 art-direction prototypes. */
export default function S76Index() {
  return (
    <div className={ix.index}>
      <header className={ix.indexHead}>
        <p className={ix.eyebrow}>S76 · Local prototypes · not production</p>
        <h1>Three art directions for review</h1>
        <p>
          Each concept runs on the local demo catalog (read-only). The owner
          chooses; nothing here is a final selection. Photographs are licensed
          Wikimedia Commons works with credits on the page; generated concept
          images are still pending and are not used.
        </p>
      </header>

      <ol className={ix.compare}>
        {concepts.map((c) => (
          <li key={c.id} className={ix.card}>
            <p className={ix.letter} aria-hidden="true">
              {c.id}
            </p>
            <h2>
              <Link href={c.href}>
                Concept {c.id} · {c.name}
              </Link>
            </h2>
            <p
              className={ix.specimen}
              style={{
                fontFamily: c.specimen.font,
                fontWeight: c.specimen.weight,
                fontStretch: c.id === 'C' ? '75%' : undefined,
                textTransform: c.id === 'C' ? 'uppercase' : undefined,
              }}
              aria-hidden="true"
            >
              Assam BOP
            </p>
            <ul className={ix.swatches} aria-label="Palette">
              {c.palette.map((hex) => (
                <li key={hex} style={{ background: hex }}>
                  <span className={ix.srOnly}>{hex}</span>
                </li>
              ))}
            </ul>
            <dl className={ix.facts}>
              <div>
                <dt>Typography</dt>
                <dd>
                  {c.direction}. {c.type}.
                </dd>
              </div>
              <div>
                <dt>Signature</dt>
                <dd>{c.signature}</dd>
              </div>
              <div>
                <dt>Interaction</dt>
                <dd>{c.interaction}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{c.mobile}</dd>
              </div>
            </dl>
            <Link href={c.href} className={ix.open}>
              Open Concept {c.id}
            </Link>
          </li>
        ))}
      </ol>

      <section className={ix.more} aria-labelledby="ix-more">
        <h2 id="ix-more">Operational prototypes</h2>
        <ul>
          <li>
            <Link href="/design-lab/s76/studio">
              Manufacturer Studio dashboard
            </Link>{' '}
            — real demo teas, synthetic review states, empty and error samples.
          </li>
          <li>
            <Link href="/design-lab/s76/admin">Admin review companion</Link> —
            queue, revision diff, decision and audit (synthetic).
          </li>
        </ul>
      </section>
    </div>
  );
}
