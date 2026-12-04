import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from '@phosphor-icons/react/ssr';
import { placeOf, SupplierMark } from '../components/ds/cards';
import ds from '../components/ds/ds.module.css';
import { HeroSearch } from '../components/ds/hero-search';
import {
  ContactPrivacy,
  DistrictRiver,
  districtOrder,
  GradeScale,
  PublishTracks,
} from '../components/exchange/diagrams';
import x from '../components/exchange/exchange.module.css';
import { identityFor } from '../components/exchange/identity';
import { MethodCompare } from '../components/exchange/method-compare';
import {
  ProcessStory,
  type StoryStep,
} from '../components/exchange/process-story';
import { Reveal } from '../components/exchange/reveal';
import { MotifLines } from '../components/exchange/tea-plate';
import { Plate } from '../components/exchange/plate';
import { Unavailable } from '../components/ui';
import { getCompanies, getTeas, teaPath } from '../lib/api';
import { demoMark } from '../lib/demo-identities';
import { getHomeShowcase } from '../lib/home-showcase';
import { photoCredits as photos } from '../lib/photo-credits';

export const dynamic = 'force-dynamic';

type Showcase = Awaited<ReturnType<typeof getHomeShowcase>>;
type Extra = Awaited<ReturnType<typeof getExchangeData>>;

/** Counts for the district river and grade scale, all from the live API. */
async function getExchangeData() {
  const total = async (path: 'companies' | 'teas', query: string) =>
    (await (path === 'companies' ? getCompanies(query) : getTeas(query))).total;
  const [districts, grades, register, shelf] = await Promise.all([
    Promise.all(
      districtOrder.map(
        async (d) =>
          [
            d.slug,
            await total('companies', `region=${d.slug}&limit=1`),
          ] as const,
      ),
    ),
    Promise.all(
      ['whole-leaf', 'bp', 'bop', 'dust'].map(
        async (g) => [g, await total('teas', `grade=${g}&limit=1`)] as const,
      ),
    ),
    getCompanies('limit=12&sort=name'),
    getTeas('limit=24'),
  ]);
  return {
    districts: Object.fromEntries(districts),
    grades: Object.fromEntries(grades),
    register: register.items,
    shelf: shelf.items,
  };
}

/*
 * Rendered in one pass, without a streaming boundary (S75.1): the page is
 * complete HTML on arrival, so it reads without JavaScript and nothing
 * shifts when content replaces a skeleton.
 */
export default function HomePage() {
  return (
    <div className={`${ds.root} ${x.root}`}>
      <Home />
    </div>
  );
}

async function Home() {
  let data: Showcase;
  let extra: Extra;
  try {
    [data, extra] = await Promise.all([getHomeShowcase(), getExchangeData()]);
  } catch {
    return <Unavailable />;
  }
  const allDemo =
    extra.register.length > 0 && extra.register.every((c) => c.isDemo);
  return (
    <>
      <Hero data={data} extra={extra} allDemo={allDemo} />
      {/* Narrative: find suppliers, explore their teas, understand the
          product, understand the terms, then start a conversation. */}
      <Register data={data} extra={extra} allDemo={allDemo} />
      <Shelf extra={extra} total={data.teaTotal} />
      <BushToBag />
      <Methods data={data} />
      <Grades extra={extra} />
      <Terms />
      <Makers />
    </>
  );
}

/* ---------- 1. Hero: the field guide opens ---------- */

function Hero({
  data,
  extra,
  allDemo,
}: {
  data: Showcase;
  extra: Extra;
  allDemo: boolean;
}) {
  const plateTea =
    extra.shelf.find((t) => t.processingMethod?.slug === 'orthodox') ??
    extra.shelf[0];
  return (
    <section className={x.hero} aria-labelledby="hero-title">
      <div className={`${ds.container} ${x.heroGrid}`}>
        <div className={x.heroCopy}>
          <p className={x.eyebrowDark}>The Assam Tea Exchange</p>
          <h1 id="hero-title" className={x.heroTitle}>
            <span className={x.line}>
              <span>Rooted in</span>
            </span>{' '}
            <span className={x.line}>
              <span>
                <em className={x.accent}>Assam.</em>
              </span>
            </span>{' '}
            <span className={x.line}>
              <span>Built for trade.</span>
            </span>
          </h1>
          <p className={x.heroLede}>
            Compare Assam tea suppliers, read each listing&rsquo;s grade,
            process and district at a glance, and contact makers directly once
            your account is verified.
          </p>
          <div className={x.heroSearch}>
            <HeroSearch />
          </div>
          <dl className={x.heroFacts}>
            <div>
              <dt>Supplier profiles</dt>
              <dd>{data.companyTotal}</dd>
            </div>
            <div>
              <dt>Teas listed</dt>
              <dd>{data.teaTotal}</dd>
            </div>
            <div>
              <dt>Checkout</dt>
              <dd>None. You trade directly.</dd>
            </div>
          </dl>
          {allDemo && (
            <p className={x.demoNote}>
              Every profile listed today is a fictional demonstration. Real
              suppliers appear after review.
            </p>
          )}
        </div>
        <div className={x.heroMedia}>
          <Reveal kind="mask" className={x.heroPhoto}>
            {/* Phones get a 640/960 px file (78/163 KB) instead of the
                1440 px master (342 KB); the hero is the page's LCP image. */}
            <picture>
              <source
                media="(max-width: 63.99rem)"
                srcSet={`${photos.lakhimpur.src.replace('.webp', '-640.webp')} 1x, ${photos.lakhimpur.src.replace('.webp', '-960.webp')} 2x`}
              />
              <img
                src={photos.lakhimpur.src}
                alt={photos.lakhimpur.alt}
                width={1440}
                height={810}
                fetchPriority="high"
                decoding="async"
              />
            </picture>
          </Reveal>
          <p className={x.heroCredit}>
            {photos.lakhimpur.place}. Photo:{' '}
            <a href={photos.lakhimpur.source}>{photos.lakhimpur.author}</a>,{' '}
            {photos.lakhimpur.license}
          </p>
          {plateTea && (
            <Link href={teaPath(plateTea)} className={x.heroPlate}>
              <Plate
                tea={plateTea}
                compact
                decorative
                className={x.heroPlateArt}
              />
              <span>
                <small>From the catalog</small>
                <strong>{plateTea.title}</strong>
                <span>
                  {plateTea.grade?.name} · {plateTea.processingMethod?.name} ·{' '}
                  {plateTea.origin.name}
                </span>
              </span>
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
      <div className={`${ds.container} ${x.heroRiver}`}>
        <DistrictRiver counts={extra.districts} />
      </div>
    </section>
  );
}

/* ---------- 2. Bush to bag: how black tea is made ---------- */

function BushToBag() {
  const credit = (p: (typeof photos)[keyof typeof photos]) => ({
    src: p.src,
    alt: p.alt,
    credit: `${p.author}, ${p.license}`,
    place: 'place' in p ? p.place : 'Wikimedia Commons',
    href: p.source,
  });
  const steps: StoryStep[] = [
    {
      id: 'pluck',
      title: 'Pluck',
      text: 'Leaf is plucked from the tea bush. Assam tea comes from Camellia sinensis var. assamica, grown in the Brahmaputra valley, mostly at or near sea level, and harvested in a first and a second flush.',
      art: 'pluck',
      photo: credit(photos.plucker),
    },
    {
      id: 'wither',
      title: 'Wither',
      text: 'Fresh leaf is spread out to wither, with air moving through it. This reduces its moisture and leaves it soft enough to roll.',
      art: 'wither',
      photo: credit(photos.withering),
    },
    {
      id: 'shape',
      title: 'Roll or cut',
      text: 'Orthodox leaf is rolled into wrinkled strips. CTC leaf passes through toothed rollers that crush, tear and curl it into small, hard pellets. The photograph shows finished CTC pellets.',
      art: 'shape',
      photo: credit(photos.granules),
    },
    {
      id: 'oxidise',
      title: 'Oxidise',
      text: 'The broken or rolled leaf is left to oxidise, and darkens as it does.',
      art: 'oxidise',
    },
    {
      id: 'dry',
      title: 'Dry',
      text: 'The oxidised leaf is dried with hot air. Dryers differ between factories; the photograph shows CTC tea inside a drying drum.',
      art: 'dry',
      photo: credit(photos.ctc),
    },
    {
      id: 'grade',
      title: 'Sort and grade',
      text: 'Finished tea is sorted by particle size into grades. Grade names describe the size and appearance of the leaf, which is why a listing names its grade.',
      art: 'grade',
      photo: credit(photos.sifter),
    },
  ];
  return (
    <section
      className={`${ds.container} ${x.section} ${x.ruleTop}`}
      aria-labelledby="bush-title"
    >
      <Reveal className={x.sectionHead}>
        <p className={x.eyebrowDark}>How black tea is made</p>
        <h2 id="bush-title" className={x.sectionTitle}>
          From bush to <em className={x.accent}>bag</em>
        </h2>
        <p className={x.sectionLede}>
          Six steps between a tea garden and a grade sheet, each drawn as an
          illustration. Photographs, where shown, are from gardens and factories
          in Assam and Kerala, not suppliers listed here.
        </p>
      </Reveal>
      <ProcessStory steps={steps} />
      <p className={x.footnote}>
        General information, checked against public references.
      </p>
    </section>
  );
}

/* ---------- 3. Two methods ---------- */

function Methods({ data }: { data: Showcase }) {
  const counts = Object.fromEntries(
    data.counts
      .filter((c) => c.key === 'processing')
      .map((c) => [c.term.slug, c.total]),
  );
  return (
    <section className={x.band} aria-labelledby="methods-title">
      <div className={`${ds.container} ${x.section}`}>
        <Reveal className={x.sectionHead}>
          <p className={x.eyebrow}>Two ways to make black tea</p>
          <h2 id="methods-title" className={x.sectionTitle}>
            CTC or orthodox?
          </h2>
          <p className={x.bandLede}>
            Black tea listings here use one of two methods. The method decides
            what the leaf looks like and how a supplier grades it.
          </p>
        </Reveal>
        <MethodCompare counts={counts} />
      </div>
    </section>
  );
}

/* ---------- 4. Read a grade ---------- */

function Grades({ extra }: { extra: Extra }) {
  return (
    <section
      className={`${ds.container} ${x.section}`}
      aria-labelledby="grades-title"
    >
      <div className={x.split}>
        <Reveal className={x.sectionHead}>
          <p className={x.eyebrowDark}>Read a grade</p>
          <h2 id="grades-title" className={x.sectionTitle}>
            Largest leaf to finest dust
          </h2>
          <p className={x.sectionLede}>
            Grades sort finished tea by particle size and appearance. Exact
            sizes vary by factory, so confirm the specification with the
            supplier before you buy.
          </p>
          <Link href="/learn" className={x.textLink} prefetch={false}>
            Tea guides in the Knowledge Hub{' '}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Reveal>
        <Reveal delay={120}>
          <GradeScale counts={extra.grades} />
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- 5. The register: who is trading ---------- */

function Register({
  data,
  extra,
  allDemo,
}: {
  data: Showcase;
  extra: Extra;
  allDemo: boolean;
}) {
  const lead = data.spotlight;
  if (!lead || !extra.register.length) return null;
  const leadId = identityFor(lead);
  const leadTeas = data.spotlightTeas;
  return (
    <section className={x.registerBand} aria-labelledby="register-title">
      <div className={`${ds.container} ${x.section}`}>
        <Reveal className={x.sectionHead}>
          <p className={x.eyebrowDark}>The register</p>
          <h2 id="register-title" className={x.sectionTitle}>
            Who trades here
          </h2>
          <p className={x.sectionLede}>
            Factories, estates, wholesalers and brands, each listed by its role,
            district and the teas it publishes. Profiles appear only after
            review.
            {allDemo && ' All current entries are fictional demonstrations.'}
          </p>
        </Reveal>
        <div className={x.registerGrid}>
          <Reveal
            as="article"
            className={x.tradeCard}
            aria-labelledby="lead-name"
          >
            <div
              className={x.tradeCardHead}
              style={{ background: leadId.ground, color: leadId.ink }}
            >
              <svg
                viewBox="0 0 480 160"
                aria-hidden="true"
                preserveAspectRatio="xMidYMid slice"
                className={x.tradeMotif}
              >
                <MotifLines
                  motif={leadId.motif}
                  ink={leadId.ink}
                  width={480}
                  height={160}
                  opacity={0.22}
                />
              </svg>
              <SupplierMark
                name={lead.publicName}
                family={lead.teaTypes[0]?.slug}
                process={lead.processingMethods[0]?.slug}
                logo={demoMark(lead)}
                size="md"
              />
              <div>
                <p className={x.tradeRole}>
                  {lead.roles.map((r) => r.name).join(' · ')}
                </p>
                <h3 id="lead-name" className={x.tradeName}>
                  <Link href={`/companies/${encodeURIComponent(lead.slug)}`}>
                    {lead.publicName}
                  </Link>
                </h3>
                <p className={x.tradePlace}>
                  {placeOf(lead.city, lead.region.name)}
                </p>
              </div>
              {lead.isDemo && <span className={x.demoFlag}>Demo</span>}
            </div>
            <dl className={x.tradeFacts}>
              <div>
                <dt>Processing</dt>
                <dd>
                  {lead.processingMethods.map((p) => p.name).join(', ') ||
                    'Not listed'}
                </dd>
              </div>
              <div>
                <dt>Tea types</dt>
                <dd>
                  {lead.teaTypes.map((t) => t.name).join(', ') || 'Not listed'}
                </dd>
              </div>
              <div>
                <dt>Business verification</dt>
                <dd>{lead.verified ? 'Verified' : 'Not verified'}</dd>
              </div>
            </dl>
            {leadTeas.length > 0 && (
              <ul
                className={x.tradeTeas}
                aria-label={`Teas from ${lead.publicName}`}
              >
                {leadTeas.map((tea) => (
                  <li key={tea.id}>
                    <Link href={teaPath(tea)}>
                      <Plate
                        tea={tea}
                        compact
                        decorative
                        className={x.tradeTeaArt}
                      />
                      <span className={x.tradeTeaGrade}>
                        {tea.grade?.name ?? tea.teaType.name}
                      </span>
                      <span className={x.tradeTeaName}>{tea.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Reveal>
          <Reveal delay={120} className={x.registerList}>
            <table className={x.registerTable}>
              <caption className="sr-only">Supplier register</caption>
              <thead>
                <tr>
                  <th scope="col">Supplier</th>
                  <th scope="col">Role</th>
                  <th scope="col">District</th>
                  <th scope="col">Method</th>
                  <th scope="col">
                    <span className="sr-only">Teas listed</span>
                    <span aria-hidden="true">Teas</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {extra.register.map((c) => {
                  const id = identityFor(c);
                  return (
                    <tr key={c.id}>
                      <th scope="row">
                        <span
                          className={x.swatch}
                          style={{ background: id.ground, color: id.accent }}
                          aria-hidden="true"
                        >
                          <svg viewBox="0 0 40 40">
                            <MotifLines
                              motif={id.motif}
                              ink={id.ink}
                              width={40}
                              height={40}
                              opacity={0.5}
                            />
                          </svg>
                        </span>
                        <Link href={`/companies/${encodeURIComponent(c.slug)}`}>
                          {c.publicName}
                        </Link>
                        {c.isDemo && <span className={x.demoFlag}>Demo</span>}
                      </th>
                      <td>{c.roles.map((r) => r.name).join(', ')}</td>
                      <td>{c.region.name}</td>
                      <td>
                        {c.processingMethods.map((p) => p.name).join(', ')}
                      </td>
                      <td className={x.num}>{c.productCount}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Link href="/companies" className={x.textLink}>
              Browse all {data.companyTotal} suppliers{' '}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ---------- 6. The catalog shelf: distinct plates, not repeated bowls ---------- */

function Shelf({ extra, total }: { extra: Extra; total: number }) {
  // One tea per supplier, so the shelf shows eight different identities.
  const seen = new Set<string>();
  const teas = extra.shelf
    .filter((t) => !seen.has(t.supplier.slug) && seen.add(t.supplier.slug))
    .slice(0, 5);
  if (!teas.length) return null;
  return (
    <section
      className={`${ds.container} ${x.section}`}
      aria-labelledby="shelf-title"
    >
      <Reveal className={x.rowHead}>
        <div>
          <p className={x.eyebrowDark}>From the catalog</p>
          <h2 id="shelf-title" className={x.sectionTitle}>
            Grade, process, district
          </h2>
        </div>
        <Link href="/teas" className={x.textLink}>
          All {total} teas <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </Reveal>
      <ul className={x.shelf}>
        {teas.map((tea, i) => (
          <Reveal as="li" key={tea.id} delay={i * 80} className={x.shelfItem}>
            <Link href={teaPath(tea)} className={x.shelfLink}>
              <Plate
                tea={tea}
                className={x.shelfArt}
                decorative
                fit={i === 0 ? 'meet' : 'slice'}
              />
              <span className={x.shelfBody}>
                <span className={x.shelfGrade}>
                  {tea.grade?.name ?? tea.teaType.name}
                  <small>{tea.processingMethod?.name}</small>
                </span>
                <strong className={x.shelfTitle}>{tea.title}</strong>
                <span className={x.shelfMeta}>
                  {tea.supplier.publicName} · {tea.origin.name}
                </span>
              </span>
            </Link>
          </Reveal>
        ))}
      </ul>
      <p className={x.footnote}>
        Plates are original illustrations of each listing&rsquo;s grade and
        processing style, not product photographs.
      </p>
    </section>
  );
}

/* ---------- 7. Terms of trade: prices and protected contact ---------- */

function Terms() {
  return (
    <section className={x.band} aria-labelledby="terms-title">
      <div className={`${ds.container} ${x.section} ${x.terms}`}>
        <Reveal className={x.sectionHead}>
          <p className={x.eyebrow}>Terms of trade</p>
          <h2 id="terms-title" className={x.sectionTitle}>
            Prices start a conversation. You finish it.
          </h2>
          <p className={x.bandLede}>
            Published rates show a supplier&rsquo;s INR per kg quote, minimum
            quantity and validity. Expired quotes are never shown as current.
            There is no cart, checkout or payment: terms are agreed with the
            supplier.
          </p>
          <Link href="/rates" className={x.textLinkLight}>
            Current wholesale rates <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Reveal>
        <Reveal delay={120}>
          <ContactPrivacy />
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- 8. For makers and traders ---------- */

function Makers() {
  return (
    <section
      className={`${ds.container} ${x.section}`}
      aria-labelledby="makers-title"
    >
      <div className={x.split}>
        <Reveal className={x.sectionHead}>
          <p className={x.eyebrowDark}>For manufacturers and traders</p>
          <h2 id="makers-title" className={x.sectionTitle}>
            Put your teas on the register
          </h2>
          <p className={x.sectionLede}>
            Build a private profile with your catalog, media and contact
            channels. It goes public only after an administrator approves it.
            Business verification is a separate review of your documents.
          </p>
          <Link href="/studio" prefetch={false} className={x.cta}>
            <span>Open Manufacturer Studio</span>
            <span className={x.ctaIcon} aria-hidden="true">
              <ArrowRight size={16} />
            </span>
          </Link>
        </Reveal>
        <Reveal delay={120}>
          <PublishTracks />
        </Reveal>
      </div>
    </section>
  );
}
