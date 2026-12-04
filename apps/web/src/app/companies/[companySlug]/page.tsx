import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ArrowRight } from '@phosphor-icons/react/ssr';
import { ApiError, getCompany, teaPath } from '../../../lib/api';
import { demoMark } from '../../../lib/demo-identities';
import {
  ContactJump,
  ContactOptions,
} from '../../../components/contact-options';
import { placeOf, SupplierMark } from '../../../components/ds/cards';
import {
  Crumbs,
  EmptyBlock,
  Gallery,
  indiaDate,
} from '../../../components/ds/detail';
import ds from '../../../components/ds/ds.module.css';
import {
  DistrictRiver,
  districtOrder,
} from '../../../components/exchange/diagrams';
import x from '../../../components/exchange/exchange.module.css';
import d from '../../../components/exchange/detail.module.css';
import { processGuides, roleGuides } from '../../../components/exchange/guides';
import { identityFor } from '../../../components/exchange/identity';
import { Reveal } from '../../../components/exchange/reveal';
import { MotifLines } from '../../../components/exchange/tea-plate';
import { Plate } from '../../../components/exchange/plate';
import { Unavailable } from '../../../components/ui';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ companySlug: string }> };
type Company = Awaited<ReturnType<typeof getCompany>>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const company = await getCompany((await params).companySlug);
    return {
      title: `${company.publicName} | Assam Tea Mandi`,
      description: company.excerpt,
      alternates: { canonical: `/companies/${company.slug}` },
      ...(company.isDemo ? { robots: { index: false, follow: false } } : {}),
    };
  } catch {
    return {
      title: 'Company unavailable | Assam Tea Mandi',
      robots: { index: false, follow: false },
    };
  }
}

export default async function CompanyProfile({ params }: Props) {
  const { companySlug } = await params;
  let company: Company;
  try {
    company = await getCompany(companySlug);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return <Unavailable />;
  }
  if (companySlug !== company.slug)
    permanentRedirect(`/companies/${company.slug}`);
  const logo = company.media.find(
    (item) => item.purpose === 'LOGO' && item.mimeType.startsWith('image/'),
  );
  const gallery = company.media.filter((item) => item.purpose !== 'LOGO');
  const id = identityFor(company);
  const inRiver = districtOrder.some((r) => r.slug === company.region.slug);
  const guides = company.roles.map((r) => roleGuides[r.slug]).filter(Boolean);
  const processes = [
    ...company.processingMethods.map((p) => processGuides[p.slug]),
    ...(company.teaTypes.some((t) => t.slug === 'green')
      ? [processGuides.green]
      : []),
  ].filter(Boolean);
  // "Works with": only what the published record and catalog already say.
  const grades = [
    ...new Set(company.products.map((t) => t.grade?.name).filter(Boolean)),
  ];
  const worksWith = (
    [
      ['Processing', company.processingMethods.map((m) => m.name).join(', ')],
      ['Tea types', company.teaTypes.map((t) => t.name).join(', ')],
      ['Grades listed', grades.join(', ')],
    ] as const
  ).filter(([, value]) => value);
  return (
    <div className={`${ds.root} ${x.root}`}>
      <header
        className={d.profileHead}
        style={{ background: id.ground, color: id.ink }}
      >
        <svg
          viewBox="0 0 1440 420"
          aria-hidden="true"
          preserveAspectRatio="xMidYMid slice"
          className={d.headMotif}
        >
          <MotifLines
            motif={id.motif}
            ink={id.ink}
            width={1440}
            height={420}
            opacity={0.16}
          />
        </svg>
        <div className={`${ds.container} ${d.profileHeadInner}`}>
          <Crumbs
            items={[
              { label: 'Home', href: '/' },
              { label: 'Companies', href: '/companies' },
              { label: company.publicName },
            ]}
          />
          <div className={d.headGrid}>
            <div className={d.identity}>
              <span className={d.mark}>
                <SupplierMark
                  name={company.publicName}
                  family={company.teaTypes[0]?.slug}
                  process={company.processingMethods[0]?.slug}
                  logo={demoMark(company) ?? logo?.url}
                  size="lg"
                />
              </span>
              <div className={d.identityText}>
                <p className={d.roles}>
                  {company.roles.map((role) => role.name).join(' · ')}
                </p>
                <h1 className={d.name}>{company.publicName}</h1>
                <p className={d.place}>
                  {placeOf(company.city, company.region.name)},{' '}
                  {company.region.countryCode}
                </p>
              </div>
              {worksWith.length > 0 && (
                <dl className={d.worksWith}>
                  {worksWith.map(([term, value]) => (
                    <div key={term}>
                      <dt>{term}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {company.isDemo && (
                <p className={d.demoBanner}>
                  <strong>Demo company.</strong> A fictional profile used to
                  show how listings work. It does not exist and cannot be
                  contacted.
                </p>
              )}
            </div>
            {company.products.length > 0 && (
              <figure className={d.headPlates}>
                <div className={d.headPlateStack}>
                  {company.products.slice(0, 3).map((tea) => (
                    <Plate
                      key={tea.id}
                      tea={{
                        ...tea,
                        supplier: {
                          slug: company.slug,
                          isDemo: company.isDemo,
                        },
                      }}
                      className={d.headPlate}
                      compact
                      decorative
                    />
                  ))}
                </div>
                <figcaption>
                  Illustrations of the grades this{' '}
                  {company.isDemo ? 'demo ' : ''}
                  supplier lists. Not product photographs.
                </figcaption>
              </figure>
            )}
          </div>
          <dl className={d.states}>
            <div>
              <dt>Publication</dt>
              <dd data-tone="on">Approved and public</dd>
            </div>
            <div>
              <dt>Business verification</dt>
              <dd data-tone={company.verified ? 'on' : 'off'}>
                {company.verified
                  ? 'Business verified'
                  : 'Business not verified'}
              </dd>
            </div>
            <div>
              <dt>Teas published</dt>
              <dd>{company.productCount}</dd>
            </div>
            <div>
              <dt>Profile updated</dt>
              <dd>
                <time dateTime={company.updatedAt}>
                  {indiaDate.format(new Date(company.updatedAt))}
                </time>
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <div className={`${ds.container} ${d.layout}`}>
        <div className={d.main}>
          {/* Demo profiles already say "cannot be contacted" in the header
              banner and the contact panel; the jump link is for real ones. */}
          {!company.isDemo && (
            <div className={d.jumpMobile}>
              <ContactJump demo={false} />
            </div>
          )}

          <section className={d.block} aria-labelledby="catalog">
            <div className={d.blockHead}>
              <div>
                <p className={x.eyebrowDark}>Grade sheet</p>
                <h2 id="catalog" className={d.blockTitle}>
                  {company.productCount}{' '}
                  {company.productCount === 1 ? 'tea' : 'teas'} in the catalog
                </h2>
              </div>
              {company.products.length > 0 && (
                <Link
                  href={`/teas?company=${company.slug}`}
                  className={x.textLink}
                >
                  Open in the catalog{' '}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
            </div>
            {company.products.length ? (
              <ul className={d.sheet}>
                {company.products.map((tea, i) => {
                  const photo = tea.media.find((m) =>
                    m.mimeType.startsWith('image/'),
                  );
                  return (
                    <Reveal
                      as="li"
                      key={tea.id}
                      delay={i * 90}
                      className={d.sheetItem}
                    >
                      <div className={d.sheetLink}>
                        {photo ? (
                          // eslint-disable-next-line @next/next/no-img-element -- supplier-approved media URL
                          <img
                            src={photo.url}
                            alt={photo.altText}
                            className={d.sheetArt}
                            loading="lazy"
                          />
                        ) : (
                          <Plate
                            tea={{
                              ...tea,
                              supplier: {
                                slug: company.slug,
                                isDemo: company.isDemo,
                              },
                            }}
                            className={d.sheetArt}
                            decorative
                          />
                        )}
                        <span className={d.sheetGrade}>
                          {tea.grade?.name ?? tea.teaType.name}
                        </span>
                        <h3 className={d.sheetTitle}>
                          <Link href={teaPath(tea)} className={d.stretch}>
                            {tea.title}
                          </Link>
                        </h3>
                        <span className={d.sheetMeta}>
                          {[
                            tea.processingMethod?.name,
                            tea.teaType.name,
                            tea.origin.name,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                    </Reveal>
                  );
                })}
              </ul>
            ) : (
              <EmptyBlock title="No published teas yet">
                No public tea products are available for this company.
              </EmptyBlock>
            )}
            {company.isDemo && (
              <p className={x.footnote}>
                Plates are original illustrations of each grade, not product
                photographs.
              </p>
            )}
          </section>

          <section className={d.block} aria-labelledby="record">
            <div className={d.split}>
              <div>
                <p className={d.provenance} data-kind="record">
                  Supplier record{company.isDemo ? ' · demo' : ''}
                </p>
                <h2 id="record" className={d.blockTitle}>
                  About {company.publicName}
                </h2>
                <p className={d.prose}>{company.description}</p>
                {company.capabilities.length > 0 && (
                  <>
                    <h3 className={d.minorTitle}>Listed by the supplier</h3>
                    <ul className={d.tags}>
                      {company.capabilities.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
              {(guides.length > 0 || processes.length > 0) && (
                <aside className={d.guide} aria-labelledby="guide-title">
                  <p className={d.provenance} data-kind="guide">
                    General guide · not about this supplier
                  </p>
                  <h2 id="guide-title" className={d.guideTitle}>
                    What these listings usually mean
                  </h2>
                  {guides.map((g) => (
                    <div key={g!.title} className={d.guideItem}>
                      <h3>{g!.title}</h3>
                      <p>{g!.text}</p>
                      <p className={d.ask}>{g!.ask}</p>
                    </div>
                  ))}
                  {processes.map((p) => (
                    <div key={p!.title} className={d.guideItem}>
                      <h3>{p!.title}</h3>
                      <ul>
                        {p!.points.map((pt) => (
                          <li key={pt}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </aside>
              )}
            </div>
          </section>

          {inRiver && (
            <section className={d.block} aria-labelledby="where">
              <p className={x.eyebrowDark}>Where</p>
              <h2 id="where" className={d.blockTitle}>
                {company.region.name} district
              </h2>
              <DistrictRiver
                highlight={company.region.slug}
                label={`${company.region.name} among Assam tea districts`}
              />
            </section>
          )}

          <section className={d.block} aria-labelledby="media">
            <h2 id="media" className={d.blockTitle}>
              Photos and documents
            </h2>
            <Gallery media={gallery} />
          </section>
        </div>
        <div className={d.aside}>
          <ContactOptions demo={company.isDemo} companySlug={company.slug} />
        </div>
      </div>
    </div>
  );
}
