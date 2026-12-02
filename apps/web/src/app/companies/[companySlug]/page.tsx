import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  ArrowRight,
  Buildings,
  Check,
  MapPin,
  SealCheck,
} from '@phosphor-icons/react/ssr';
import { ApiError, getCompany, teaPath } from '../../../lib/api';
import { demoCover, demoMark, demoTeaArt } from '../../../lib/demo-identities';
import {
  ContactJump,
  ContactOptions,
} from '../../../components/contact-options';
import { DemoTag, placeOf, SupplierMark } from '../../../components/ds/cards';
import {
  Crumbs,
  EmptyBlock,
  Gallery,
  indiaDate,
} from '../../../components/ds/detail';
import ds from '../../../components/ds/ds.module.css';
import pf from '../../../components/marketplace/supplier-profile.module.css';
import { Unavailable } from '../../../components/ui';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ companySlug: string }> };
type Company = Awaited<ReturnType<typeof getCompany>>;
type Product = Company['products'][number];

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

/** One commercial catalog entry: image, name, classification and specs. */
function CatalogEntry({ tea }: { tea: Product }) {
  const photo = tea.media.find((item) => item.mimeType.startsWith('image/'));
  const art = photo ? undefined : demoTeaArt(tea);
  return (
    <li className={pf.entry}>
      <div
        className={pf.entryMedia}
        data-family={tea.teaType.slug}
        data-process={tea.processingMethod?.slug}
      >
        {photo ? (
          <Image
            src={photo.url}
            alt={photo.altText}
            fill
            sizes="10rem"
            unoptimized
          />
        ) : art ? (
          <Image
            src={art}
            alt={`Illustration of ${tea.processingMethod?.name ?? ''} ${tea.grade?.name ?? ''} ${tea.teaType.name.toLowerCase()} (demo artwork, not a product photo)`.replace(
              /\s+/g,
              ' ',
            )}
            fill
            sizes="10rem"
            unoptimized
          />
        ) : (
          <span className={pf.entryGrade} aria-hidden="true">
            {tea.grade?.name ?? tea.teaType.name}
          </span>
        )}
      </div>
      <div className={pf.entryBody}>
        <div className={pf.entryTags}>
          <span>{tea.teaType.name}</span>
          {tea.supplier.isDemo && <DemoTag />}
        </div>
        <h3 className={pf.entryTitle}>
          <Link href={teaPath(tea)} className={pf.stretch}>
            {tea.title}
          </Link>
        </h3>
        <dl className={pf.entrySpecs}>
          <div>
            <dt>Grade</dt>
            <dd>{tea.grade?.name ?? 'Not specified'}</dd>
          </div>
          <div>
            <dt>Processing</dt>
            <dd>{tea.processingMethod?.name ?? 'Not specified'}</dd>
          </div>
          <div>
            <dt>Origin</dt>
            <dd>{tea.origin.name}</dd>
          </div>
        </dl>
      </div>
      <ArrowRight className={pf.entryArrow} size={18} aria-hidden="true" />
    </li>
  );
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
  const family = company.teaTypes[0]?.slug;
  const process = company.processingMethods[0]?.slug;
  const cover = demoCover(company);
  const gallery = company.media.filter((item) => item.purpose !== 'LOGO');
  return (
    <div className={ds.root}>
      <div
        className={pf.cover}
        data-family={family}
        data-process={process}
        aria-hidden="true"
      >
        {cover && (
          <Image src={cover} alt="" fill unoptimized priority sizes="100vw" />
        )}
      </div>
      <div className={`${ds.container} ${pf.page}`}>
        <header className={pf.identity}>
          <span className={pf.mark}>
            <SupplierMark
              name={company.publicName}
              family={family}
              process={process}
              logo={demoMark(company) ?? logo?.url}
              size="lg"
            />
          </span>
          <div className={pf.identityText}>
            <Crumbs
              items={[
                { label: 'Home', href: '/' },
                { label: 'Companies', href: '/companies' },
                { label: company.publicName },
              ]}
            />
            <h1 className={pf.name}>{company.publicName}</h1>
            <p className={pf.classification}>
              <span>
                <Buildings size={16} aria-hidden="true" />
                {company.roles.map((role) => role.name).join(' · ')}
              </span>
              <span>
                <MapPin size={16} aria-hidden="true" />
                {placeOf(company.city, company.region.name)},{' '}
                {company.region.countryCode}
              </span>
            </p>
          </div>
          <div className={pf.status}>
            {company.verified ? (
              <span className={pf.verified}>
                <SealCheck weight="fill" aria-hidden="true" />
                Business verified
              </span>
            ) : (
              <span className={pf.unverified}>Business not verified</span>
            )}
            {company.isDemo && <DemoTag label="Demo company" />}
          </div>
        </header>

        <dl className={pf.ledger}>
          <div>
            <dt>Tea specializations</dt>
            <dd>
              {company.teaTypes.map((t) => t.name).join(', ') || 'Not listed'}
            </dd>
          </div>
          <div>
            <dt>Processing</dt>
            <dd>
              {company.processingMethods.map((p) => p.name).join(', ') ||
                'Not listed'}
            </dd>
          </div>
          <div>
            <dt>Published teas</dt>
            <dd className={ds.num}>{company.productCount}</dd>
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
        <div className={pf.jump}>
          <ContactJump demo={company.isDemo} />
        </div>

        <div className={pf.body}>
          <div className={pf.main}>
            <section className={pf.section} aria-labelledby="about">
              <h2 id="about" className={pf.sectionTitle}>
                About the company
              </h2>
              <div className={pf.aboutGrid}>
                <p className={pf.prose}>{company.description}</p>
                {company.capabilities.length > 0 && (
                  <div className={pf.capabilities}>
                    <h3>Capabilities</h3>
                    <ul>
                      {company.capabilities.map((item) => (
                        <li key={item}>
                          <Check size={15} weight="bold" aria-hidden="true" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>

            <section className={pf.section} aria-labelledby="catalog">
              <div className={pf.sectionHead}>
                <h2 id="catalog" className={pf.sectionTitle}>
                  Tea catalog
                  <span className={pf.count}>
                    {company.productCount}{' '}
                    {company.productCount === 1 ? 'listing' : 'listings'}
                  </span>
                </h2>
                {company.products.length > 0 && (
                  <Link
                    href={`/teas?company=${company.slug}`}
                    className={pf.textLink}
                  >
                    Full supplier catalog{' '}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                )}
              </div>
              {company.products.length ? (
                <ul className={pf.catalog}>
                  {company.products.map((tea) => (
                    <CatalogEntry key={tea.id} tea={tea} />
                  ))}
                </ul>
              ) : (
                <EmptyBlock title="No published teas yet">
                  No public tea products are available for this company.
                </EmptyBlock>
              )}
              {company.isDemo && (
                <p className={pf.note}>
                  Tea images on demo profiles are illustrations of each grade,
                  not product photographs.
                </p>
              )}
            </section>

            <section className={pf.section} aria-labelledby="media">
              <h2 id="media" className={pf.sectionTitle}>
                Public media
              </h2>
              {/* The logo already identifies the supplier above; do not repeat it as gallery media. */}
              <Gallery media={gallery} />
            </section>
          </div>
          <div className={pf.aside}>
            <ContactOptions demo={company.isDemo} companySlug={company.slug} />
          </div>
        </div>
      </div>
    </div>
  );
}
