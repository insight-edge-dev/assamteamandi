import '@fontsource-variable/fraunces/opsz.css';
import Image from 'next/image';
import { preload } from 'react-dom';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from '@phosphor-icons/react/ssr';
import { HeroSearch } from '../ds/hero-search';
import { initialsOf } from '../ds/cards';
import { Unavailable } from '../ui';
import {
  getAccess,
  getCompanies,
  getReferenceRates,
  getTeas,
  teaPath,
  type Company,
  type Tea,
} from '../../lib/api';
import { demoMark } from '../../lib/demo-identities';
import { photoCredits as photos } from '../../lib/photo-credits';
import { conceptImages, type ClassImage } from '../../lib/tea-imagery';
import { PROCESS } from '../../lib/process-steps';
import { SupplierRegister, type RegisterRow } from './pilot-home-register';
import { HomeRates } from '../rates/reference-board';
import h from './pilot-home.module.css';

type StyleKey = 'ctc' | 'orthodox' | 'green' | 'white';

/** Leaf styles for the explorer. One licensed category photograph each. */
const STYLES: {
  key: StyleKey;
  label: string;
  query: string;
  photo: keyof typeof photos;
  size: [number, number];
  /** S78: generated image used instead of a licensed photo that is not Assam tea. */
  concept?: ClassImage;
  note: string;
}[] = [
  {
    key: 'ctc',
    label: 'CTC',
    query: 'processing=ctc',
    photo: 'granules',
    size: [1600, 1200],
    note: 'Leaf cut into even granules. Strong, quick-brewing cups for milk tea and blending.',
  },
  {
    key: 'orthodox',
    label: 'Orthodox',
    query: 'processing=orthodox',
    photo: 'orthodox',
    size: [900, 900],
    note: 'Rolled whole or broken leaf, graded by leaf size and tip.',
  },
  {
    key: 'green',
    label: 'Green',
    query: 'type=green',
    photo: 'green',
    size: [900, 900],
    concept: conceptImages.orthodoxGreen,
    note: 'Heated soon after plucking so the leaf stays green and fresh.',
  },
  {
    key: 'white',
    label: 'White',
    query: 'type=white',
    photo: 'white',
    size: [900, 900],
    concept: conceptImages.white,
    note: 'Minimal handling: withered and dried, often from buds.',
  },
];

const gradeName = (tea: Tea) =>
  tea.grade
    ? tea.grade.slug === 'whole-leaf'
      ? 'Whole leaf'
      : tea.grade.name
    : null;

/** API excerpts are cut at a fixed length; end them on a whole word. */
function clipped(text: string) {
  const t = text.trim();
  if (/[.!?)]$/.test(t)) return t;
  const cut = t.slice(0, t.lastIndexOf(' ')).replace(/[,;:\s]+$/, '');
  return `${cut || t}…`;
}

async function load() {
  // Reference prices are optional: the homepage renders without them.
  const ratesPromise = getReferenceRates(
    new URLSearchParams({ limit: '10', sort: 'recent' }),
  ).catch(() => null);
  const [companies, recent, ...styles] = await Promise.all([
    getCompanies('limit=50&sort=name'),
    getTeas('limit=50&sort=recent'),
    ...STYLES.map((s) => getTeas(`${s.query}&limit=50`)),
  ]);
  return { companies, recent, styles, rates: await ratesPromise };
}

/**
 * S77 Marketplace homepage pilot. Every count, supplier and tea comes from
 * the public API. Photographs are licensed and credited; category photos are
 * used once per leaf style, never as a product's own image.
 */
export async function PilotHome() {
  let data: Awaited<ReturnType<typeof load>>;
  try {
    data = await load();
  } catch {
    return <Unavailable />;
  }
  const { companies, recent, styles, rates } = data;
  // Early access: nothing is published yet, so counts and empty registers give
  // way to one honest explanation. Real listings bring the full page back.
  const early = companies.total === 0 && recent.total === 0;
  const access = await getAccess();
  const accountsClosed = access?.registrationAvailable === false;
  const contactClosed = access?.phoneVerificationAvailable === false;
  const districts = new Set(companies.items.map((c) => c.region.slug)).size;
  const gradesListed = new Set(
    recent.items.map((t) => t.grade?.slug).filter(Boolean),
  ).size;
  // Counts come from one page of results: say so when the page is partial.
  const gradesPartial = recent.items.length < recent.total;
  const demoCount = companies.items.filter((c) => c.isDemo).length;
  const companiesComplete = companies.items.length === companies.total;

  const explorer = STYLES.map((s, i) => {
    const page = styles[i]!;
    const grades = new Map<string, { name: string; slug: string; n: number }>();
    for (const t of page.items) {
      const name = gradeName(t);
      if (!name || !t.grade) continue;
      const g = grades.get(t.grade.slug) ?? { name, slug: t.grade.slug, n: 0 };
      g.n += 1;
      grades.set(t.grade.slug, g);
    }
    const suppliers = new Map<string, { name: string; slug: string }>();
    for (const t of page.items)
      suppliers.set(t.supplier.id, {
        name: t.supplier.publicName,
        slug: t.supplier.slug,
      });
    return {
      ...s,
      total: page.total,
      grades: [...grades.values()],
      suppliers: [...suppliers.values()],
    };
  });

  const ranked = [...companies.items].sort(
    (a, b) => b.productCount - a.productCount,
  );
  const lead = ranked[0];
  // "Largest catalog" only when one supplier really lists the most teas.
  const leadIsLargest =
    !!lead && (ranked[1]?.productCount ?? -1) < lead.productCount;
  const leadTeas = lead
    ? recent.items.filter((t) => t.supplier.id === lead.id).slice(0, 3)
    : [];
  const register: RegisterRow[] = companies.items
    .filter((c) => c.id !== lead?.id)
    .map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.publicName,
      district: c.region.name,
      city: c.city,
      roles: c.roles.map((r) => r.name),
      methods: c.processingMethods.map((m) => m.name),
      teas: c.productCount,
      verified: c.verified,
      demo: c.isDemo,
      mark: demoMark(c) ?? null,
      initials: initialsOf(c.publicName),
    }));
  const shelf = recent.items.slice(0, 8);

  // S78 M2: the hero is the generated trade-floor concept (owner-run image
  // pack, design/assets/s78/manifest.json), labelled "Concept visual".
  // Pre-sized static WebP (phone crop about 13 KB) with a preload, so it
  // starts before CSS and fonts. The licensed pluckers photograph it replaced
  // stays in lib/photo-credits.ts and public/images/s78/hero-*.
  const heroTallSet =
    '/images/s78/gen/hero-trade-floor-mobile-520.webp 520w, /images/s78/gen/hero-trade-floor-mobile-780.webp 780w';
  const heroWideSet =
    '/images/s78/gen/hero-trade-floor-desktop-1100.webp 1100w, /images/s78/gen/hero-trade-floor-desktop-1520.webp 1520w';
  preload('/images/s78/gen/hero-trade-floor-mobile-520.webp', {
    as: 'image',
    imageSrcSet: heroTallSet,
    imageSizes: '40vw',
    fetchPriority: 'high',
    media: '(max-width: 47.99rem)',
  });
  preload('/images/s78/gen/hero-trade-floor-desktop-1100.webp', {
    as: 'image',
    imageSrcSet: heroWideSet,
    imageSizes: '100vw',
    fetchPriority: 'high',
    media: '(min-width: 48rem)',
  });

  return (
    <div className={h.root}>
      {/* 1 · Opening */}
      <section className={h.hero} aria-labelledby="home-title">
        <picture className={h.heroPhoto}>
          {/* A smaller sizes hint keeps 2-3x phones on the 520 px crop; the
              scrim and type sit over it, so the softness is not visible. */}
          <source
            media="(max-width: 47.99rem)"
            srcSet={heroTallSet}
            sizes="40vw"
            width={520}
            height={600}
          />
          <img
            src="/images/s78/gen/hero-trade-floor-desktop-1100.webp"
            srcSet={heroWideSet}
            sizes="100vw"
            width={1520}
            height={988}
            alt="An imagined tea tasting room: white bowls of graded black tea on a long timber bench by rain-streaked windows"
            fetchPriority="high"
            decoding="async"
          />
        </picture>
        <div className={h.heroScrim} aria-hidden="true" />
        <div className={h.heroInner}>
          <p className={h.kicker}>Assam tea · business directory</p>
          <h1 id="home-title" className={h.title}>
            <span className={h.titleLine}>Rooted in Assam.</span>{' '}
            <span className={`${h.titleLine} ${h.titleSerif}`}>
              Built for trade.
            </span>
          </h1>
          <p className={h.lede}>
            {early
              ? 'A directory for the Assam tea trade, now in early access. Explore leaf styles and growing districts. Every supplier is reviewed before it is listed.'
              : 'Find tea manufacturers, estates and traders, compare the grades they publish, and contact them directly once you sign in and verify.'}
          </p>
          <div className={h.searchWrap}>
            <HeroSearch />
          </div>
        </div>
        <p className={h.heroCredit}>
          <span className={h.heroCreditTag}>Concept visual</span>
        </p>
      </section>

      {/* 2 · Wholesale rates, directly below the opening */}
      <HomeRates data={rates} />

      {/* 3 · Discovery tool */}
      <section className={h.explore} aria-labelledby="explore-title">
        <header className={h.sectionHead}>
          <p className={h.eyebrow}>Explore</p>
          <h2 id="explore-title" className={h.h2}>
            Start from the leaf
          </h2>
          <p className={h.sectionLede}>
            {early
              ? 'Choose a style to see how the leaf is made and what it is used for.'
              : 'Choose a style to see the grades on offer, who lists them and how many teas are published.'}
          </p>
        </header>
        <fieldset className={h.explorer}>
          <legend className="sr-only">Leaf style</legend>
          <div className={h.styleTabs}>
            {explorer.map((s, i) => (
              <label key={s.key} className={h.styleTab}>
                <input
                  type="radio"
                  name="home-style"
                  value={s.key}
                  defaultChecked={i === 0}
                />
                <span className={h.styleName}>{s.label}</span>
                {!early && (
                  <span className={h.styleCount}>
                    {s.total} {s.total === 1 ? 'tea' : 'teas'}
                  </span>
                )}
              </label>
            ))}
          </div>
          {explorer.map((s, i) => (
            <div key={s.key} className={h.stylePanel} data-style={s.key}>
              <figure className={h.styleFigure}>
                {s.concept ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static derivative */}
                    <img
                      src={s.concept.src.small}
                      srcSet={`${s.concept.src.small} 560w, ${s.concept.src.large} 960w`}
                      sizes="(min-width: 64rem) 40vw, 100vw"
                      width={960}
                      height={720}
                      alt={s.concept.alt}
                      loading="lazy"
                      decoding="async"
                    />
                    <figcaption data-generated="">Concept visual</figcaption>
                  </>
                ) : (
                  <>
                    <Image
                      src={photos[s.photo].src}
                      alt={photos[s.photo].alt}
                      width={s.size[0]}
                      height={s.size[1]}
                      sizes="(min-width: 64rem) 40vw, 100vw"
                      quality={70}
                      loading={i === 0 ? 'eager' : 'lazy'}
                    />
                    <figcaption>Representative image</figcaption>
                  </>
                )}
              </figure>
              <div className={h.styleBody}>
                <h3 className={h.styleTitle}>{s.label}</h3>
                <p className={h.styleNote}>{s.note}</p>
                {s.grades.length > 0 ? (
                  <div>
                    <p className={h.miniLabel}>Grades listed</p>
                    <ul className={h.gradeChips}>
                      {s.grades.map((g) => (
                        <li key={g.slug}>
                          <Link href={`/teas?${s.query}&grade=${g.slug}`}>
                            {g.name}
                            <span>{g.n}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className={h.styleEmpty}>
                    {early
                      ? `Reviewed suppliers will list their ${s.key === 'ctc' ? 'CTC' : s.label.toLowerCase()} teas here.`
                      : `No ${s.label.toLowerCase()} teas are listed yet. Suppliers add them from Manufacturer Studio.`}
                  </p>
                )}
                {s.suppliers.length > 0 && (
                  <div>
                    <p className={h.miniLabel}>
                      Listed by {s.suppliers.length}{' '}
                      {s.suppliers.length === 1 ? 'supplier' : 'suppliers'}
                    </p>
                    <ul className={h.supplierLinks}>
                      {s.suppliers.slice(0, 4).map((sp) => (
                        <li key={sp.slug}>
                          <Link href={`/companies/${sp.slug}`}>{sp.name}</Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {!early && (
                  <Link href={`/teas?${s.query}`} className={h.panelCta}>
                    {s.total
                      ? `See all ${s.label} teas`
                      : `Open the ${s.label} catalog`}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          ))}
        </fieldset>
      </section>

      {early && <EarlyAccess />}

      {/* 4 · Suppliers */}
      {!early && (
        <section className={h.suppliers} aria-labelledby="suppliers-title">
          <header className={h.sectionHead}>
            <p className={h.eyebrow}>Suppliers</p>
            <h2 id="suppliers-title" className={h.h2}>
              Who makes and trades it
            </h2>
            <Link href="/companies" className={h.headLink}>
              All {companies.total} suppliers
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </header>
          <div className={h.supplierGrid}>
            {lead && (
              <LeadSupplier
                company={lead}
                teas={leadTeas}
                largest={leadIsLargest}
              />
            )}
            <SupplierRegister
              rows={register}
              districts={[...new Set(register.map((r) => r.district))].sort()}
            />
          </div>
        </section>
      )}

      {/* 5 · Recently listed teas */}
      {!early && (
        <section className={h.shelf} aria-labelledby="shelf-title">
          <header className={h.sectionHead}>
            <p className={h.eyebrow}>Catalog</p>
            <h2 id="shelf-title" className={h.h2}>
              Recently listed teas
            </h2>
            <Link href="/teas" className={h.headLink}>
              Full catalog · {recent.total} teas
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </header>
          <ul className={h.teaTable} aria-label="Recently listed teas">
            <li className={h.teaHead} aria-hidden="true">
              <span>Grade</span>
              <span>Tea</span>
              <span>Supplier</span>
              <span>Style</span>
              <span>Origin</span>
            </li>
            {shelf.map((t) => (
              <li key={t.id}>
                <Link href={teaPath(t)} className={h.teaRow}>
                  <span className={h.teaGrade}>
                    {gradeName(t) ?? t.teaType.name}
                  </span>
                  <span className={h.teaTitle}>{t.title}</span>
                  <span className={h.teaCell}>{t.supplier.publicName}</span>
                  <span className={h.teaCell}>
                    {[t.processingMethod?.name, t.teaType.name]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <span className={h.teaCell}>{t.origin.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 6 · Who it serves, with the live register counts */}
      <section className={h.audience} aria-label="Who Assam Tea Mandi serves">
        <dl className={h.audienceList}>
          <div>
            <dt>Buyers</dt>
            <dd>
              Browse approved suppliers and their published grades. No account
              needed to look.
            </dd>
          </div>
          <div>
            <dt>Manufacturers and traders</dt>
            <dd>
              Publish one standard profile and catalog after an independent
              review.
            </dd>
          </div>
          <div>
            <dt>Direct contact</dt>
            <dd>
              Signed-in, verified buyers reach suppliers on their own channels.
              No orders or payments run here.
            </dd>
          </div>
        </dl>
        {!early && (
          <div className={h.ledgerBlock}>
            <dl className={h.ledger} aria-label="The register today, live">
              <div>
                <dt>Suppliers</dt>
                <dd>{companies.total}</dd>
              </div>
              <div>
                <dt>Teas</dt>
                <dd>{recent.total}</dd>
              </div>
              <div>
                <dt>Districts</dt>
                <dd>{districts}</dd>
              </div>
              <div>
                <dt>Grades</dt>
                <dd>
                  {gradesListed}
                  {gradesPartial && (
                    <>
                      +<span className="sr-only"> or more</span>
                    </>
                  )}
                </dd>
              </div>
            </dl>
            {demoCount > 0 && (
              <p className={h.ledgerNote}>
                {companiesComplete
                  ? `${demoCount === companies.total ? 'All' : demoCount} of ${companies.total}`
                  : `At least ${demoCount}`}{' '}
                supplier listings are demo records with fictional details, and
                are labelled as demo wherever they appear.
              </p>
            )}
          </div>
        )}
      </section>

      {/* 7 · How tea is made */}
      <ProcessStory />

      {/* 8 · How contact works */}
      <section className={h.contact} aria-labelledby="contact-title">
        <figure className={h.contactPhoto}>
          <Image
            src={photos.river.src}
            alt={photos.river.alt}
            width={1200}
            height={780}
            sizes="(min-width: 64rem) 50vw, 100vw"
            quality={70}
          />
          <figcaption>
            {photos.river.title} · {photos.river.author} ·{' '}
            {photos.river.license}
          </figcaption>
        </figure>
        <div className={h.contactBody}>
          <p className={h.eyebrow}>
            Direct B2B contact{contactClosed && ' · not open yet'}
          </p>
          <h2 id="contact-title" className={h.h2}>
            From listing to conversation
          </h2>
          <ol className={h.steps}>
            <li>
              <span className={h.stepNum}>01</span>
              <div>
                <h3>Compare in the open</h3>
                <p>
                  Profiles, grades and any published INR/kg quotes are public. A
                  quote is informational, never a checkout.
                </p>
              </div>
            </li>
            <li>
              <span className={h.stepNum}>02</span>
              <div>
                <h3>Sign in and verify once</h3>
                <p>
                  Confirm your email and phone, then state your purpose before
                  your first contact.
                </p>
              </div>
            </li>
            <li>
              <span className={h.stepNum}>03</span>
              <div>
                <h3>Talk to the supplier directly</h3>
                <p>
                  Use the channel the supplier has approved. Your phone and
                  email are never sent to them because you clicked.
                </p>
              </div>
            </li>
          </ol>
          <Link
            href={accountsClosed ? '/regions/assam' : '/register'}
            className={h.contactCta}
          >
            {accountsClosed
              ? 'Explore Assam’s tea districts'
              : 'Create a buyer account'}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* 9 · Manufacturers */}
      <section className={h.join} aria-labelledby="join-title">
        <Image
          className={h.joinPhoto}
          src={photos.lakhimpur.src}
          alt=""
          width={1440}
          height={810}
          sizes="100vw"
          quality={65}
        />
        <div className={h.joinScrim} aria-hidden="true" />
        <div className={h.joinInner}>
          <p className={h.eyebrow}>For manufacturers, estates and traders</p>
          <h2 id="join-title" className={h.joinTitle}>
            Put your grades in front of buyers.
          </h2>
          <ol className={h.pipeline} aria-label="How a listing goes live">
            <li>
              <strong>Draft</strong>
              <span>Private to your team</span>
            </li>
            <li>
              <strong>Review</strong>
              <span>An administrator checks it</span>
            </li>
            <li>
              <strong>Public</strong>
              <span>Buyers can find and contact you</span>
            </li>
          </ol>
          {contactClosed ? (
            <p className={h.joinSoon}>
              New listings are not open during early access.
            </p>
          ) : (
            <Link href="/studio" prefetch={false} className={h.joinCta}>
              Open Manufacturer Studio
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          )}
          <p className={h.joinCredit}>
            Photograph: {photos.lakhimpur.title} · {photos.lakhimpur.author} ·{' '}
            {photos.lakhimpur.license}
          </p>
        </div>
      </section>
    </div>
  );
}

/** Stands in for the supplier register and tea shelf until the first listing. */
function EarlyAccess() {
  return (
    <section className={h.suppliers} aria-labelledby="early-title">
      <header className={h.sectionHead}>
        <p className={h.eyebrow}>Early access</p>
        <h2 id="early-title" className={h.h2}>
          Reviewed first, listed second
        </h2>
        <p className={h.sectionLede}>
          No supplier or tea is published yet. We would rather show an empty
          register than an unchecked one, so each business is reviewed before it
          appears.
        </p>
        <Link href="/regions/assam" className={h.headLink}>
          Explore the districts
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </header>
    </section>
  );
}

function ProcessStory() {
  return (
    <section className={h.process} aria-labelledby="process-title">
      <header className={h.sectionHead}>
        <p className={h.eyebrow}>How black tea is made</p>
        <h2 id="process-title" className={h.h2}>
          From garden to grade
        </h2>
        <p className={h.sectionLede}>
          The grade on a listing comes from the last step: sorting. Knowing the
          steps before it helps you ask a supplier the right questions.
        </p>
        <Link href="/learn" className={h.headLink}>
          Knowledge Hub
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </header>
      <p className={h.processHint} aria-hidden="true">
        Swipe for all six steps →
      </p>
      <ol
        className={h.processRail}
        tabIndex={0}
        aria-label="Six steps from garden to grade"
      >
        {PROCESS.map((step, i) => (
          <li key={step.file} className={h.processStep}>
            <figure className={h.processArt}>
              {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static derivative */}
              <img
                src={`/images/s78/ill/${step.file}-640.webp`}
                srcSet={`/images/s78/ill/${step.file}-640.webp 640w, /images/s78/ill/${step.file}-1200.webp 1200w`}
                sizes="(min-width: 64rem) 15vw, (min-width: 48rem) 30vw, 70vw"
                width={640}
                height={427}
                alt={step.alt}
                loading="lazy"
                decoding="async"
              />
            </figure>
            <p className={h.processNum} aria-hidden="true">
              {String(i + 1).padStart(2, '0')}
            </p>
            <h3 className={h.processName}>{step.name}</h3>
            <p className={h.processText}>{step.text}</p>
          </li>
        ))}
      </ol>
      <p className={h.processNote}>
        Editorial illustrations, simplified. Equipment and order vary between
        factories; green and white tea skip or shorten some steps.
      </p>
    </section>
  );
}

function LeadSupplier({
  company,
  teas,
  largest,
}: {
  company: Company;
  teas: Tea[];
  largest: boolean;
}) {
  const mark = demoMark(company);
  return (
    <article className={h.lead} aria-labelledby="lead-name">
      <div className={h.leadTop}>
        <span className={h.leadMark} aria-hidden="true">
          {mark ? (
            <Image src={mark} alt="" width={88} height={88} unoptimized />
          ) : (
            initialsOf(company.publicName)
          )}
        </span>
        <div>
          <p className={h.miniLabel}>
            {largest ? 'Largest catalog on the register' : 'From the register'}
          </p>
          <h3 id="lead-name" className={h.leadName}>
            <Link href={`/companies/${company.slug}`}>
              {company.publicName}
            </Link>
          </h3>
          <p className={h.leadMeta}>
            {company.city && company.city !== company.region.name
              ? `${company.city}, `
              : ''}
            {company.region.name} ·{' '}
            {company.roles.map((r) => r.name).join(', ')}
          </p>
        </div>
      </div>
      {company.excerpt && (
        <p className={h.leadExcerpt}>{clipped(company.excerpt)}</p>
      )}
      {teas.length > 0 && (
        <ul
          className={h.leadTeas}
          aria-label={`Teas from ${company.publicName}`}
        >
          {teas.map((t) => (
            <li key={t.id}>
              <Link href={teaPath(t)}>
                <span className={h.leadGrade}>
                  {gradeName(t) ?? t.teaType.name}
                </span>
                <span>{t.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className={h.leadFoot}>
        <span>
          {company.productCount} {company.productCount === 1 ? 'tea' : 'teas'}
        </span>
        <span>
          {company.verified ? 'Business verified' : 'Business not verified'}
        </span>
        {company.isDemo && <span>Demo listing · fictional</span>}
      </p>
    </article>
  );
}
