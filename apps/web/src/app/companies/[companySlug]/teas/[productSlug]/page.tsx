import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ApiError, getTea, getTeas, teaPath } from '../../../../../lib/api';
import { demoMark } from '../../../../../lib/demo-identities';
import {
  ContactJump,
  ContactOptions,
} from '../../../../../components/contact-options';
import { ArrowRight } from '@phosphor-icons/react/ssr';
import { placeOf, SupplierMark } from '../../../../../components/ds/cards';
import { Crumbs, Gallery } from '../../../../../components/ds/detail';
import { GradeScale } from '../../../../../components/exchange/diagrams';
import { processGuides } from '../../../../../components/exchange/guides';
import { Plate } from '../../../../../components/exchange/plate';
import { LeafImage } from '../../../../../components/mk/media';
import { GradeMark, Verified } from '../../../../../components/mk/records';
import m from '../../../../../components/mk/market.module.css';
import p from '../../../../../components/mk/detail.module.css';
import { Unavailable } from '../../../../../components/ui';
import {
  classImageFor,
  gradeLongName,
  imageLabel,
  liquorImageFor,
} from '../../../../../lib/tea-imagery';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ companySlug: string; productSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const p = await params;
    const tea = await getTea(p.companySlug, p.productSlug);
    return {
      title: `${tea.title} - ${tea.supplier.publicName} | Assam Tea Mandi`,
      description: tea.excerpt,
      alternates: { canonical: teaPath(tea) },
      ...(tea.supplier.isDemo
        ? { robots: { index: false, follow: false } }
        : {}),
    };
  } catch {
    return {
      title: 'Tea unavailable | Assam Tea Mandi',
      robots: { index: false, follow: false },
    };
  }
}

/** Editorial illustration for the shaping step that made this tea. */
function shapingArt(tea: {
  teaType: { slug: string };
  processingMethod?: { slug: string } | null;
}) {
  if (tea.processingMethod?.slug === 'orthodox')
    return {
      file: 'process-03-orthodox-rolling',
      alt: 'Illustration: an orthodox rolling table twisting withered leaf under a pressure cap',
      title: 'Orthodox rolling',
      text: 'A rolling table twists withered leaf under pressure. The leaf keeps its long, wiry shape, which is why orthodox grades describe leaf size and tip.',
    };
  if (tea.processingMethod?.slug === 'ctc')
    return {
      file: 'process-07-grading',
      alt: 'Illustration: vibrating sorting screens separating made tea into three trays',
      title: 'Sorting into grades',
      text: 'After CTC rollers crush, tear and curl the leaf into granules, vibrating screens sort the dried tea by particle size. BP, BOP and Dust are names for those sizes.',
    };
  return null;
}

export default async function TeaProfile({ params }: Props) {
  const route = await params;
  let tea;
  try {
    tea = await getTea(route.companySlug, route.productSlug);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return <Unavailable />;
  }
  if (route.companySlug !== tea.supplier.slug || route.productSlug !== tea.slug)
    permanentRedirect(teaPath(tea));
  const photo = tea.media.find((item) => item.mimeType.startsWith('image/'));
  const category = photo ? null : classImageFor(tea);
  const liquor = liquorImageFor(tea);
  const shaping = shapingArt(tea);
  const supplierPath = `/companies/${tea.supplier.slug}`;
  const specifications = Object.entries(tea.specifications);
  const siblings = await getTeas(
    `company=${encodeURIComponent(tea.supplier.slug)}&limit=6`,
  )
    .then((page) => page.items.filter((item) => item.id !== tea.id).slice(0, 4))
    .catch(() => []);
  const guide =
    tea.teaType.slug === 'green'
      ? processGuides.green
      : tea.processingMethod
        ? processGuides[tea.processingMethod.slug]
        : undefined;
  const gradeLabel = gradeLongName(tea.grade);
  return (
    <div className={`${m.root} ${p.page}`}>
      <div className={`${m.wrap} ${p.teaPage}`}>
        <Crumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Teas', href: '/teas' },
            { label: tea.supplier.publicName, href: supplierPath },
            { label: tea.title },
          ]}
        />
        <div className={p.teaHero}>
          <div className={p.teaVisual}>
            {photo ? (
              <figure className={p.leaf}>
                <div className={p.leafFrame}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- supplier-approved media URL */}
                  <img src={photo.url} alt={photo.altText} />
                </div>
                <figcaption className={p.leafCaption}>
                  Photo published by the supplier.
                </figcaption>
              </figure>
            ) : category ? (
              <LeafImage
                image={category}
                notThisTea
                priority
                sizes="(min-width: 64rem) 46vw, 100vw"
              />
            ) : (
              <figure className={p.leaf}>
                <div className={p.leafFrame}>
                  <Plate tea={tea} />
                </div>
                <figcaption className={p.leafCaption}>
                  Original illustration of this grade and processing style. No
                  product photo has been published.
                </figcaption>
              </figure>
            )}
          </div>
          <div className={p.teaInfo}>
            <p className={p.kicker}>
              {[tea.processingMethod?.name, tea.teaType.name]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <h1 className={p.teaTitle}>{tea.title}</h1>
            <p className={p.byline}>
              <SupplierMark
                name={tea.supplier.publicName}
                family={tea.teaType.slug}
                logo={demoMark(tea.supplier)}
                size="sm"
              />
              <span>
                <Link href={supplierPath}>{tea.supplier.publicName}</Link>
                <span className={p.bylineMeta}>
                  {placeOf(tea.supplier.city, tea.supplier.region.name)} ·{' '}
                  <Verified verified={tea.supplier.verified} />
                </span>
              </span>
            </p>
            <dl className={p.facts}>
              <div className={p.factGrade}>
                <dt>Grade</dt>
                <dd>
                  <GradeMark
                    grade={tea.grade}
                    process={tea.processingMethod?.slug}
                    size="lg"
                  />
                  <span>{gradeLabel ?? 'Not specified'}</span>
                </dd>
              </div>
              <div>
                <dt>Processing</dt>
                <dd>{tea.processingMethod?.name ?? 'Not specified'}</dd>
              </div>
              <div>
                <dt>Tea type</dt>
                <dd>{tea.teaType.name}</dd>
              </div>
              <div>
                <dt>Origin</dt>
                <dd>{tea.origin.name}</dd>
              </div>
              <div>
                <dt>Publication</dt>
                <dd>Approved and public</dd>
              </div>
            </dl>
            {tea.supplier.isDemo ? (
              <p className={p.demoBanner}>
                <strong>Demo listing.</strong> Fictional supplier: it cannot be
                contacted, and no prices, stock, tasting or laboratory results
                are claimed.
              </p>
            ) : (
              <div className={p.teaJump}>
                <ContactJump demo={false} />
              </div>
            )}
          </div>
        </div>

        <div className={p.layout}>
          <div className={p.main}>
            <section className={p.block} aria-labelledby="record">
              <p className={p.provenance} data-kind="record">
                Supplier record{tea.supplier.isDemo ? ' · demo' : ''}
              </p>
              <h2 id="record" className={p.blockTitle}>
                Product specifications
              </h2>
              <p className={p.mutedLine}>
                As listed by {tea.supplier.publicName}.
              </p>
              {tea.description && <p className={p.prose}>{tea.description}</p>}
              {specifications.length ? (
                <dl className={p.specs}>
                  {specifications.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{String(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className={p.mutedLine}>
                  The supplier has not published further specifications.
                </p>
              )}
            </section>

            {tea.grade && (
              <section className={p.block} aria-labelledby="scale">
                <div className={p.split}>
                  <div>
                    <p className={p.provenance} data-kind="guide">
                      General guide · not about this listing
                    </p>
                    <h2 id="scale" className={p.blockTitle}>
                      Where {tea.grade.name} sits
                    </h2>
                    <p className={p.prose}>
                      Grades sort finished tea by particle size and appearance.
                      Exact sizes vary by factory: confirm the specification
                      with the supplier.
                    </p>
                    {guide && (
                      <div className={p.guideItem}>
                        <h3>{guide.title}</h3>
                        <ul>
                          {guide.points.map((pt) => (
                            <li key={pt}>{pt}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                  <GradeScale highlight={tea.grade.slug} />
                </div>
              </section>
            )}

            {(shaping || liquor) && (
              <section className={p.block} aria-labelledby="method">
                <p className={p.provenance} data-kind="guide">
                  General guide · illustrative images
                </p>
                <h2 id="method" className={p.blockTitle}>
                  How this style is made and tasted
                </h2>
                <div className={p.method}>
                  {shaping && (
                    <figure className={p.methodFig}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static derivative */}
                      <img
                        src={`/images/s78/ill/${shaping.file}-640.webp`}
                        srcSet={`/images/s78/ill/${shaping.file}-640.webp 640w, /images/s78/ill/${shaping.file}-1200.webp 1200w`}
                        sizes="(min-width: 64rem) 22rem, 92vw"
                        width={640}
                        height={427}
                        alt={shaping.alt}
                        loading="lazy"
                        decoding="async"
                      />
                      <figcaption>
                        <strong>{shaping.title}.</strong> {shaping.text}
                        <span className={p.methodNote}>
                          Editorial illustration, simplified.
                        </span>
                      </figcaption>
                    </figure>
                  )}
                  {liquor && (
                    <LeafImage
                      image={liquor}
                      className={p.methodFig}
                      sizes="(min-width: 64rem) 22rem, 92vw"
                      caption={`${liquor.caption}, as a taster lays it out: the brewed cup beside its infused leaf. Generated illustrative image; colour and strength vary by lot, so ask the supplier for a sample.`}
                    />
                  )}
                </div>
              </section>
            )}

            {tea.media.length > 0 && (
              <section className={p.block} aria-labelledby="media">
                <h2 id="media" className={p.blockTitle}>
                  Product media
                </h2>
                <Gallery media={tea.media} />
              </section>
            )}

            {siblings.length > 0 && (
              <section className={p.block} aria-labelledby="siblings">
                <div className={p.blockHead}>
                  <h2 id="siblings" className={p.blockTitle}>
                    Other grades from {tea.supplier.publicName}
                  </h2>
                  <Link
                    prefetch={false}
                    href={supplierPath}
                    className={p.textLink}
                  >
                    Supplier profile <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
                <ul className={p.siblings}>
                  {siblings.map((item) => {
                    const own = item.media.find((md) =>
                      md.mimeType.startsWith('image/'),
                    );
                    const img = own ? null : classImageFor(item);
                    return (
                      <li key={item.id}>
                        <Link
                          prefetch={false}
                          href={teaPath(item)}
                          className={p.sibling}
                        >
                          <span className={p.siblingArt}>
                            {own ? (
                              // eslint-disable-next-line @next/next/no-img-element -- supplier-approved media URL
                              <img src={own.url} alt="" loading="lazy" />
                            ) : img ? (
                              // eslint-disable-next-line @next/next/no-img-element -- pre-sized static derivative
                              <img
                                src={img.src.small}
                                alt=""
                                width={560}
                                height={420}
                                loading="lazy"
                              />
                            ) : (
                              <Plate tea={item} compact decorative />
                            )}
                          </span>
                          <span className={p.siblingText}>
                            <GradeMark
                              grade={item.grade}
                              process={item.processingMethod?.slug}
                              size="sm"
                            />
                            <span className={p.siblingTitle}>{item.title}</span>
                            <span className={p.siblingMeta}>
                              {[item.processingMethod?.name, item.teaType.name]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                            {img && (
                              <span
                                className={p.siblingTag}
                                data-generated={img.generated || undefined}
                              >
                                {imageLabel(img)}
                              </span>
                            )}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
          <div className={p.aside}>
            <ContactOptions
              demo={tea.supplier.isDemo}
              companySlug={tea.supplier.slug}
              productId={tea.id}
            />
            {/* The hero byline already names the supplier and its
                verification; this panel adds the profile link on wide
                screens only, so nothing repeats on phones. */}
            <aside
              className={`${p.supplierPanel} ${p.wideOnly}`}
              aria-labelledby="supplier"
            >
              <h2 id="supplier">The supplier</h2>
              <Link href={supplierPath} className={p.supplierLink}>
                <SupplierMark
                  name={tea.supplier.publicName}
                  family={tea.teaType.slug}
                  logo={demoMark(tea.supplier)}
                  size="md"
                />
                <span>
                  <strong>{tea.supplier.publicName}</strong>
                  <span>
                    {placeOf(tea.supplier.city, tea.supplier.region.name)}
                  </span>
                </span>
              </Link>
              <dl className={p.panelStates}>
                <div>
                  <dt>Publication</dt>
                  <dd>Approved and public</dd>
                </div>
                <div>
                  <dt>Business verification</dt>
                  <dd>
                    {tea.supplier.verified
                      ? 'Business verified'
                      : 'Business not verified'}
                  </dd>
                </div>
              </dl>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
