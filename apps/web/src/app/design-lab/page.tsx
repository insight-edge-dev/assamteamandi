import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ds from '../../components/ds/ds.module.css';
import {
  ContactPrivacy,
  DistrictRiver,
  GradeScale,
  PublishTracks,
} from '../../components/exchange/diagrams';
import x from '../../components/exchange/exchange.module.css';
import { demoIdentityTable } from '../../components/exchange/identity';
import { MethodCompare } from '../../components/exchange/method-compare';
import { Reveal } from '../../components/exchange/reveal';
import {
  kindFor,
  MotifLines,
  TeaPlate,
} from '../../components/exchange/tea-plate';
import { Plate, PLATE_STYLE } from '../../components/exchange/plate';
import {
  artLabel,
  ProcessArt,
  type ArtKey,
} from '../../components/exchange/process-art';
import { StillPlate } from '../../components/exchange/tea-still';
import { getTeas, isProduction } from '../../lib/api';
import { photoCredits } from '../../lib/photo-credits';
import lab from './lab.module.css';
import { MotionDemo } from './motion-demo';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Design Lab (S75, local only) | Assam Tea Mandi',
  robots: { index: false, follow: false },
};

const colours = [
  [
    '--x-forest',
    '#183f35',
    'Deep tea green',
    'Headlines, primary action, dark bands',
  ],
  ['--x-forest-deep', '#0f2a23', 'Night leaf', 'Panels inside dark bands'],
  [
    '--x-leaf',
    '#77a17a',
    'Botanical green',
    'Markers, rivers, guide accents (not text)',
  ],
  [
    '--x-leaf-ink',
    '#3a6644',
    'Leaf ink',
    'Guide labels and green text on paper',
  ],
  ['--x-paper', '#f6f7f0', 'Paper', 'Page ground'],
  ['--x-parchment', '#f0ebdc', 'Parchment', 'Hero and register bands'],
  ['--x-sage', '#e1ebdd', 'Sage', 'Guide panels, image placeholders'],
  ['--x-charcoal', '#1d2421', 'Charcoal', 'Body text'],
  ['--x-honey', '#f0bd62', 'Brass', 'Eyebrows and icons on dark green only'],
  ['--x-brass-ink', '#74530f', 'Brass ink', 'Brass text on light grounds'],
  ['--x-clay', '#c17b48', 'Copper', 'Record markers, illustration accents'],
  [
    '--x-clay-ink',
    '#87461d',
    'Copper ink',
    'Eyebrows, accent words, demo flags',
  ],
] as const;

const motion = [
  [
    '--m-ease-leaf',
    'cubic-bezier(0.22, 1, 0.36, 1)',
    'Reveals: settles like a leaf landing',
  ],
  [
    '--m-ease-press',
    'cubic-bezier(0.32, 0.72, 0, 1)',
    'Controls: quick response, soft stop',
  ],
  [
    '--m-ease-swap',
    'cubic-bezier(0.65, 0, 0.35, 1)',
    'Crossfades and tab panels',
  ],
  ['--m-dur-touch', '160ms', 'Hover and press feedback'],
  ['--m-dur-state', '320ms', 'Tabs, selection, card lift'],
  ['--m-dur-reveal', '720ms', 'Scroll reveals and story crossfades'],
  ['--m-dur-stage', '1100ms', 'Hero headline and mask reveal'],
  ['--m-stagger', '80ms', 'Delay between staggered items'],
] as const;

const familyKeys: ArtKey[] = [
  'pluck',
  'wither',
  'shape',
  'oxidise',
  'dry',
  'grade',
  'trade',
];

const conceptName = {
  bp: 'Broken Pekoe (BP)',
  bop: 'Broken Orange Pekoe (BOP)',
  dust: 'CTC Dust',
  'leaf-black': 'Orthodox black whole leaf',
  'leaf-green': 'Orthodox green whole leaf',
  'leaf-white': 'White tea',
} as const;

export default async function DesignLab() {
  if (isProduction()) notFound();
  const catalog = await getTeas('limit=24')
    .then((p) => p.items)
    .catch(() => null);
  const catalogError = catalog === null;
  const teas = catalog ?? [];
  const conceptTeas = (
    ['bp', 'bop', 'dust', 'leaf-black', 'leaf-green'] as const
  ).flatMap((kind) => {
    const tea = teas.find((t) => kindFor(t) === kind);
    return tea ? [tea] : [];
  });
  return (
    <div className={`${ds.root} ${x.root}`}>
      <div className={`${ds.container} ${lab.page}`}>
        <header className={lab.head}>
          <p className={x.eyebrowDark}>
            S75 Stage 1 + S75.1 · local only · not served in production
          </p>
          <h1
            className={x.heroTitle}
            style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)' }}
          >
            Design Lab: the Assam Tea <em className={x.accent}>Exchange</em>
          </h1>
          <p className={x.sectionLede}>
            The brand system behind the Stage 2 homepage, supplier profile and
            tea detail. Proposed, not approved: the owner reviews this page
            before the system is rolled out.
          </p>
          <nav aria-label="Design Lab sections" className={lab.toc}>
            {[
              'S75.1',
              'Colour',
              'Type',
              'Motion',
              'Tea plates',
              'Suppliers',
              'Diagrams',
              'Photography',
            ].map((s) => (
              <a
                key={s}
                href={`#${s.toLowerCase().replace(' ', '-').replace('.', '-')}`}
              >
                {s}
              </a>
            ))}
          </nav>
        </header>

        <section
          id="s75-1"
          className={lab.section}
          aria-labelledby="s751-title"
        >
          <p className={x.eyebrowDark}>S75.1 proposals · owner review</p>
          <h2 id="s751-title" className={x.sectionTitle}>
            Grade artwork and the making-of family
          </h2>
          <div className={lab.status} role="note">
            <strong>Generated imagery: blocked.</strong> Codex&rsquo;s built-in{' '}
            <code>image_gen</code> tool was not exposed to this account&rsquo;s
            sessions on 4 December 2026 (both catalog models listed only{' '}
            <code>view_image</code>). No generated image appears on this page or
            in the app. The API fallback needs a funded key and owner approval,
            so it was not used. Everything below is hand-coded SVG.
          </div>

          <h3 className={lab.minor}>
            Five grade concepts: S75 plate and S75.1 still life
          </h3>
          <p className={lab.note}>
            The public pages currently use{' '}
            <strong>
              {PLATE_STYLE === 'still'
                ? 'the S75.1 still life'
                : 'the S75 plates'}
            </strong>
            . Rolling back is one line: <code>PLATE_STYLE</code> in{' '}
            <code>components/exchange/plate.tsx</code>.
          </p>
          {conceptTeas.length === 0 && (
            <p className={lab.status} role="status">
              {catalogError
                ? 'The catalog API is unavailable, so the grade concepts cannot be drawn. Start the local demo API and reload.'
                : 'No demo teas match these grades yet.'}
            </p>
          )}
          <ul className={lab.compare}>
            {conceptTeas.map((tea) => (
              <li key={tea.id}>
                <div className={lab.pair}>
                  <figure>
                    <TeaPlate tea={tea} className={lab.plate} />
                    <figcaption>S75</figcaption>
                  </figure>
                  <figure>
                    <StillPlate tea={tea} className={lab.plate} />
                    <figcaption>S75.1</figcaption>
                  </figure>
                </div>
                <span>
                  {conceptName[kindFor(tea)]}
                  <small>
                    {tea.title} · {tea.supplier.publicName}
                  </small>
                </span>
              </li>
            ))}
          </ul>

          <h3 className={lab.minor}>Manufacturing illustration family</h3>
          <p className={lab.note}>
            One frame, ink, palette and line weight across seven scenes. Each
            plays one explanatory movement when it becomes active on the
            homepage (here, once on load), and nothing moves with reduced
            motion.
          </p>
          <ul className={lab.family}>
            {familyKeys.map((key) => (
              <li key={key} data-play="true">
                <ProcessArt art={key} />
                <span>{artLabel[key].replace('Illustration: ', '')}</span>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="colour"
          className={lab.section}
          aria-labelledby="colour-title"
        >
          <h2 id="colour-title" className={x.sectionTitle}>
            Colour
          </h2>
          <p className={x.sectionLede}>
            Built on the approved Forest, Leaf, Paper, Sage, Clay and Honey
            palette. Each colour has one job; ink variants exist so text always
            meets 4.5:1.
          </p>
          <ul className={lab.swatches}>
            {colours.map(([token, hex, name, job]) => (
              <li key={token}>
                <span className={lab.chip} style={{ background: hex }} />
                <strong>{name}</strong>
                <code>
                  {token} {hex}
                </code>
                <span>{job}</span>
              </li>
            ))}
          </ul>
          <p className={lab.note}>
            Semantic statuses keep their S70 tokens: mint for approved or
            published, amber for pending, copper for changes requested, stone
            for inactive.
          </p>
        </section>

        <section id="type" className={lab.section} aria-labelledby="type-title">
          <h2 id="type-title" className={x.sectionTitle}>
            Type
          </h2>
          <p className={x.sectionLede}>
            Three options for the owner. Option B is used in Stage 2. Fonts were
            not replaced: the active pair is the one kept at S65 Gate 1.
          </p>
          <div className={lab.typeGrid}>
            <article>
              <p className={lab.optionLabel}>A · current pair</p>
              <p
                className={lab.specimen}
                style={{ fontFamily: 'var(--ds-font-brand)' }}
              >
                Rooted in Assam. Built for trade.
              </p>
              <p style={{ fontFamily: 'var(--ds-font-ui)' }}>
                Bricolage Grotesque for display, Instrument Sans for interface
                and body.
              </p>
            </article>
            <article data-chosen="true">
              <p className={lab.optionLabel}>
                B · current pair plus Fraunces accent (proposed)
              </p>
              <p
                className={lab.specimen}
                style={{ fontFamily: 'var(--ds-font-brand)' }}
              >
                Rooted in <em className={x.accent}>Assam.</em> Built for trade.
              </p>
              <p>
                Fraunces italic (SIL OFL 1.1) for a single emphasised word per
                heading and pull lines. Never for body or UI.
              </p>
            </article>
            <article>
              <p className={lab.optionLabel}>
                C · Outfit and DM Sans (named in AGENTS.md)
              </p>
              <p
                className={lab.specimen}
                style={{
                  fontFamily: "'Outfit Variable', sans-serif",
                  fontWeight: 600,
                }}
              >
                Rooted in Assam. Built for trade.
              </p>
              <p style={{ fontFamily: "'DM Sans Variable', sans-serif" }}>
                The earlier brand guide pair. Calmer and rounder; less character
                at display sizes.
              </p>
            </article>
          </div>
        </section>

        <section
          id="motion"
          className={lab.section}
          aria-labelledby="motion-title"
        >
          <h2 id="motion-title" className={x.sectionTitle}>
            Motion
          </h2>
          <p className={x.sectionLede}>
            Motion explains, it does not decorate: headlines arrive line by
            line, photographs are uncovered, story images follow the step you
            read, and the CTC rollers turn when the tab opens. Transform and
            opacity only; all gated by reduced motion.
          </p>
          <MotionDemo
            photo={photoCredits.plucker.src}
            alt={photoCredits.plucker.alt}
          />
          <div
            className={lab.tokensWrap}
            tabIndex={0}
            role="region"
            aria-label="Motion tokens"
          >
            <table className={lab.tokens}>
              <caption className="sr-only">Motion tokens</caption>
              <thead>
                <tr>
                  <th scope="col">Token</th>
                  <th scope="col">Value</th>
                  <th scope="col">Use</th>
                </tr>
              </thead>
              <tbody>
                {motion.map(([t, v, u]) => (
                  <tr key={t}>
                    <th scope="row">
                      <code>{t}</code>
                    </th>
                    <td>
                      <code>{v}</code>
                    </td>
                    <td>{u}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={lab.revealRow}>
            {['rise', 'fade', 'mask'].map((k, i) => (
              <Reveal
                key={k}
                kind={k as 'rise'}
                delay={i * 80}
                className={lab.revealBox}
              >
                <span>data-reveal=&quot;{k}&quot;</span>
              </Reveal>
            ))}
          </div>
        </section>

        <section
          id="tea-plates"
          className={lab.section}
          aria-labelledby="plates-title"
        >
          <h2 id="plates-title" className={x.sectionTitle}>
            Tea plates: all {teas.length} demo teas
          </h2>
          <p className={x.sectionLede}>
            In the style the pages use now. Particle size and form follow each
            listing&rsquo;s grade; the scene (heap, tasting dish or spill)
            follows its catalog position; colour and pattern follow the supplier
            identity. Illustrations, not photographs.
          </p>
          <ul className={lab.plates}>
            {teas.map((tea) => (
              <li key={tea.id}>
                <Plate tea={tea} className={lab.plate} />
                <span>
                  {tea.title}
                  <small>{tea.supplier.publicName}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="suppliers"
          className={lab.section}
          aria-labelledby="suppliers-title"
        >
          <h2 id="suppliers-title" className={x.sectionTitle}>
            Supplier identities
          </h2>
          <p className={x.sectionLede}>
            Derived only from each demo record&rsquo;s role, district and
            processing method. No invented history, facilities, capacity or
            credentials. Real suppliers use their own approved media.
          </p>
          <ul className={lab.identities}>
            {demoIdentityTable.map(([slug, id]) => (
              <li key={slug} style={{ background: id.ground, color: id.ink }}>
                <svg
                  viewBox="0 0 320 120"
                  aria-hidden="true"
                  preserveAspectRatio="xMidYMid slice"
                >
                  <MotifLines
                    motif={id.motif}
                    ink={id.ink}
                    width={320}
                    height={120}
                    opacity={0.35}
                  />
                </svg>
                <strong>{slug.replace(/-/g, ' ')}</strong>
                <span>{id.direction}</span>
                <span className={lab.idChips}>
                  <i style={{ background: id.ink }} />
                  <i style={{ background: id.accent }} />
                  <code>{id.motif}</code>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="diagrams"
          className={lab.section}
          aria-labelledby="diagrams-title"
        >
          <h2 id="diagrams-title" className={x.sectionTitle}>
            Diagrams
          </h2>
          <div className={lab.diagramGrid}>
            <div>
              <h3 className={lab.minor}>District river</h3>
              <DistrictRiver highlight="jorhat" linked={false} />
            </div>
            <div>
              <h3 className={lab.minor}>Grade scale</h3>
              <GradeScale highlight="bop" />
            </div>
            <div
              className={x.band}
              style={{ padding: '1.5rem', borderRadius: '0.75rem' }}
            >
              <h3 className={lab.minor} style={{ color: 'var(--x-paper)' }}>
                CTC or orthodox
              </h3>
              <MethodCompare counts={{}} />
            </div>
            <div
              className={x.band}
              style={{ padding: '1.5rem', borderRadius: '0.75rem' }}
            >
              <h3 className={lab.minor} style={{ color: 'var(--x-paper)' }}>
                Contact privacy
              </h3>
              <ContactPrivacy />
            </div>
            <div>
              <h3 className={lab.minor}>Publication and verification</h3>
              <PublishTracks
                publication="published"
                verification="not-verified"
              />
            </div>
          </div>
        </section>

        <section
          id="photography"
          className={lab.section}
          aria-labelledby="photo-title"
        >
          <h2 id="photo-title" className={x.sectionTitle}>
            Photography
          </h2>
          <p className={x.sectionLede}>
            Wikimedia Commons only, licence checked against each file page.
            Places are stated as recorded; none shows a demo supplier.
          </p>
          <ul className={lab.photos}>
            {Object.entries(photoCredits).map(([key, p]) => (
              <li key={key}>
                {/* eslint-disable-next-line @next/next/no-img-element -- inventory thumbnail */}
                <img src={p.src} alt={p.alt} loading="lazy" />
                <strong>{p.title}</strong>
                <span>
                  {p.author} · <a href={p.licenseUrl}>{p.license}</a>
                </span>
                <span>
                  {'place' in p ? p.place : 'Place not stated in credits'}
                </span>
                <a href={p.source}>Source</a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
