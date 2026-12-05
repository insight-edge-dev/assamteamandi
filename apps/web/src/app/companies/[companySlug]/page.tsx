import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ArrowRight, MapPin, SealCheck } from '@phosphor-icons/react/ssr';
import { ApiError, getCompany, teaPath } from '../../../lib/api';
import { demoMark } from '../../../lib/demo-identities';
import {
  ContactJump,
  ContactOptions,
} from '../../../components/contact-options';
import { placeOf, SupplierMark } from '../../../components/ds/cards';
import { Crumbs, Gallery, indiaDate } from '../../../components/ds/detail';
import {
  DistrictRiver,
  districtOrder,
} from '../../../components/exchange/diagrams';
import { processGuides, roleGuides } from '../../../components/exchange/guides';
import { Plate } from '../../../components/exchange/plate';
import { LeafImage, StateArt } from '../../../components/mk/media';
import { GradeMark } from '../../../components/mk/records';
import m from '../../../components/mk/market.module.css';
import p from '../../../components/mk/detail.module.css';
import { Unavailable } from '../../../components/ui';
import { classImageFor } from '../../../lib/tea-imagery';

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
  const galleryImages = gallery.filter((item) =>
    item.mimeType.startsWith('image/'),
  );
  const inRiver = districtOrder.some((r) => r.slug === company.region.slug);
  const guides = company.roles.map((r) => roleGuides[r.slug]).filter(Boolean);
  const processes = [
    ...company.processingMethods.map((pm) => processGuides[pm.slug]),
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
      ['Processing', company.processingMethods.map((pm) => pm.name).join(', ')],
      ['Tea types', company.teaTypes.map((t) => t.name).join(', ')],
      ['Grades listed', grades.join(', ')],
    ] as const
  ).filter(([, value]) => value);
  const anyGenerated = company.products.some(
    (tea) =>
      !tea.media.some((md) => md.mimeType.startsWith('image/')) &&
      classImageFor(tea)?.generated,
  );
  return (
    <div className={`${m.root} ${p.page}`}>
      <header className={p.profileHead}>
        <div className={`${m.wrap} ${p.profileHeadInner}`}>
          <Crumbs
            items={[
              { label: 'Home', href: '/' },
              { label: 'Companies', href: '/companies' },
              { label: company.publicName },
            ]}
          />
          <div className={p.profileGrid}>
            <div className={p.profileId}>
              <span className={p.profileMark}>
                <SupplierMark
                  name={company.publicName}
                  family={company.teaTypes[0]?.slug}
                  process={company.processingMethods[0]?.slug}
                  logo={demoMark(company) ?? logo?.url}
                  size="lg"
                />
              </span>
              <div className={p.profileName}>
                <p className={p.kicker}>
                  {company.roles.map((role) => role.name).join(' · ') ||
                    'Tea business'}
                </p>
                <h1 className={p.title}>{company.publicName}</h1>
                <p className={p.place}>
                  <MapPin size={16} aria-hidden="true" />
                  {placeOf(company.city, company.region.name)},{' '}
                  {company.region.countryCode}
                </p>
              </div>
            </div>
            <dl className={p.ledger} aria-label="Listing status">
              <div>
                <dt>Publication</dt>
                <dd data-tone="on">Approved and public</dd>
              </div>
              <div>
                <dt>Business verification</dt>
                <dd data-tone={company.verified ? 'on' : 'off'}>
                  {company.verified ? (
                    <>
                      <SealCheck weight="fill" size={16} aria-hidden="true" />
                      Business verified
                    </>
                  ) : (
                    'Business not verified'
                  )}
                </dd>
              </div>
              <div>
                <dt>Teas published</dt>
                <dd className={m.num}>{company.productCount}</dd>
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
          {(worksWith.length > 0 || company.isDemo) && (
            <div className={p.profileFoot}>
              {worksWith.length > 0 && (
                <dl className={p.worksWith}>
                  {worksWith.map(([term, value]) => (
                    <div key={term}>
                      <dt>{term}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {company.isDemo && (
                <p className={p.demoBanner}>
                  <strong>Demo company.</strong> A fictional profile used to
                  show how listings work. It does not exist and cannot be
                  contacted.
                </p>
              )}
            </div>
          )}
        </div>
      </header>

      <div className={`${m.wrap} ${p.layout}`}>
        <div className={p.main}>
          {/* Demo profiles already say "cannot be contacted" in the header
              banner and the contact panel; the jump link is for real ones. */}
          {!company.isDemo && (
            <div className={p.jumpMobile}>
              <ContactJump demo={false} />
            </div>
          )}

          <section className={p.block} aria-labelledby="catalog">
            <div className={p.blockHead}>
              <div>
                <p className={p.eyebrow}>Grade sheet</p>
                <h2 id="catalog" className={p.blockTitle}>
                  {company.productCount}{' '}
                  {company.productCount === 1 ? 'tea' : 'teas'} in the catalog
                </h2>
              </div>
              {company.products.length > 0 && (
                <Link
                  prefetch={false}
                  href={`/teas?company=${company.slug}`}
                  className={p.textLink}
                >
                  Open in the catalog{' '}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
            </div>
            {company.products.length ? (
              <ul className={p.sheet}>
                {company.products.map((tea) => {
                  const photo = tea.media.find((md) =>
                    md.mimeType.startsWith('image/'),
                  );
                  const category = photo ? null : classImageFor(tea);
                  return (
                    <li key={tea.id} className={p.sheetItem}>
                      <div className={p.sheetMedia}>
                        {photo ? (
                          // eslint-disable-next-line @next/next/no-img-element -- supplier-approved media URL
                          <img
                            src={photo.url}
                            alt={photo.altText}
                            loading="lazy"
                          />
                        ) : category ? (
                          <LeafImage
                            image={category}
                            sizes="(min-width: 64rem) 16rem, (min-width: 40rem) 45vw, 92vw"
                            caption=""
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
                            decorative
                          />
                        )}
                      </div>
                      <div className={p.sheetBody}>
                        <GradeMark
                          grade={tea.grade}
                          process={tea.processingMethod?.slug}
                          size="sm"
                        />
                        <h3 className={p.sheetTitle}>
                          <Link href={teaPath(tea)} className={m.stretch}>
                            {tea.title}
                          </Link>
                        </h3>
                        <p className={p.sheetMeta}>
                          {[
                            tea.processingMethod?.name,
                            tea.teaType.name,
                            tea.origin.name,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <StateArt name="no-matching-teas" title="No published teas yet">
                No public tea products are available for this company.
              </StateArt>
            )}
            {company.products.length > 0 && (
              <p className={p.footnote}>
                {anyGenerated
                  ? '“Category photo” images are licensed photographs of the kind of leaf; “Illustrative image” pictures are generated. Neither shows this supplier’s own tea.'
                  : 'Images show the kind of leaf, not this supplier’s own tea, unless the supplier published a photo.'}
              </p>
            )}
          </section>

          <section className={p.block} aria-labelledby="record">
            <div className={p.split}>
              <div>
                <p className={p.provenance} data-kind="record">
                  Supplier record{company.isDemo ? ' · demo' : ''}
                </p>
                <h2 id="record" className={p.blockTitle}>
                  About {company.publicName}
                </h2>
                <p className={p.prose}>{company.description}</p>
                {company.capabilities.length > 0 && (
                  <>
                    <h3 className={p.minorTitle}>Listed by the supplier</h3>
                    <ul className={p.tags}>
                      {company.capabilities.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
              {(guides.length > 0 || processes.length > 0) && (
                <aside className={p.guide} aria-labelledby="guide-title">
                  <p className={p.provenance} data-kind="guide">
                    General guide · not about this supplier
                  </p>
                  <h2 id="guide-title" className={p.guideTitle}>
                    What these listings usually mean
                  </h2>
                  {guides.map((g) => (
                    <div key={g!.title} className={p.guideItem}>
                      <h3>{g!.title}</h3>
                      <p>{g!.text}</p>
                      <p className={p.ask}>{g!.ask}</p>
                    </div>
                  ))}
                  {processes.map((pr) => (
                    <div key={pr!.title} className={p.guideItem}>
                      <h3>{pr!.title}</h3>
                      <ul>
                        {pr!.points.map((pt) => (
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
            <section className={p.block} aria-labelledby="where">
              <p className={p.eyebrow}>Where</p>
              <h2 id="where" className={p.blockTitle}>
                {company.region.name} district
              </h2>
              <DistrictRiver
                highlight={company.region.slug}
                label={`${company.region.name} among Assam tea districts`}
              />
            </section>
          )}

          <section className={p.block} aria-labelledby="media">
            <h2 id="media" className={p.blockTitle}>
              Photos and documents
            </h2>
            {gallery.length === 0 || galleryImages.length === 0 ? (
              <StateArt
                name="missing-supplier-photo"
                title="No photos or documents published"
              >
                {company.isDemo
                  ? 'Demo companies have no photographs or documents. Generated images are never shown as a supplier’s premises.'
                  : 'This supplier has not published photographs yet.'}
              </StateArt>
            ) : (
              <Gallery media={gallery} />
            )}
          </section>
        </div>
        <div className={p.aside}>
          <ContactOptions demo={company.isDemo} companySlug={company.slug} />
        </div>
      </div>
    </div>
  );
}
