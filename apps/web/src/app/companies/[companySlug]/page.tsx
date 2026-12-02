import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  ArrowRight,
  Buildings,
  Leaf,
  MapPin,
  SealCheck,
} from '@phosphor-icons/react/ssr';
import { ApiError, getCompany } from '../../../lib/api';
import { demoCover, demoMark } from '../../../lib/demo-identities';
import {
  ContactJump,
  ContactOptions,
} from '../../../components/contact-options';
import {
  DemoTag,
  placeOf,
  ProductCard,
  SupplierMark,
} from '../../../components/ds/cards';
import {
  Crumbs,
  dt,
  EmptyBlock,
  Gallery,
  indiaDate,
} from '../../../components/ds/detail';
import ds from '../../../components/ds/ds.module.css';
import { Unavailable } from '../../../components/ui';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ companySlug: string }> };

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
  let company;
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
  return (
    <div className={ds.root}>
      <div className={`${ds.container} ${dt.page}`}>
        <Crumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Companies', href: '/companies' },
            { label: company.publicName },
          ]}
        />
        <header
          className={dt.identity}
          data-family={family}
          data-process={process}
          data-cover={cover ? '' : undefined}
          style={
            cover
              ? ({ '--cover': `url(${cover})` } as React.CSSProperties)
              : undefined
          }
        >
          <div className={dt.identityTop}>
            <span className={dt.identityMark}>
              <SupplierMark
                name={company.publicName}
                family={family}
                process={process}
                logo={demoMark(company) ?? logo?.url}
                size="lg"
              />
            </span>
            <div className={dt.badges}>
              {company.verified ? (
                <span className={ds.badge} data-tone="verified">
                  <SealCheck weight="fill" aria-hidden="true" />
                  Business verified
                </span>
              ) : (
                <span className={ds.badge}>Business not verified</span>
              )}
              {company.isDemo && <DemoTag label="Demo company" />}
            </div>
          </div>
          <div className={dt.identityName}>
            <h1>{company.publicName}</h1>
            <p className={dt.identityMeta}>
              <span>
                <Buildings size={16} aria-hidden="true" />
                {company.roles.map((role) => role.name).join(', ')}
              </span>
              <span>
                <MapPin size={16} aria-hidden="true" />
                {placeOf(company.city, company.region.name)},{' '}
                {company.region.countryCode}
              </span>
            </p>
          </div>
          <dl className={dt.facts}>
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
          <div className={dt.contactJump}>
            <ContactJump demo={company.isDemo} />
          </div>
        </header>

        <div className={dt.body}>
          <div className={dt.main}>
            <section className={dt.block} aria-labelledby="about">
              <h2 id="about" className={ds.title}>
                About the company
              </h2>
              <p className={dt.prose}>{company.description}</p>
              {company.capabilities.length > 0 && (
                <>
                  <h3 className={ds.label}>Capabilities</h3>
                  <ul className={dt.chips}>
                    {company.capabilities.map((item) => (
                      <li key={item}>
                        <Leaf size={15} aria-hidden="true" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section className={dt.block} aria-labelledby="catalog">
              <div className={dt.blockHead}>
                <h2 id="catalog">Tea catalog</h2>
                {company.products.length > 0 && (
                  <Link
                    href={`/teas?company=${company.slug}`}
                    className={ds.textLink}
                  >
                    Full supplier catalog{' '}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                )}
              </div>
              {company.products.length ? (
                <div className={dt.grid}>
                  {company.products.map((tea) => (
                    <ProductCard key={tea.id} tea={tea} />
                  ))}
                </div>
              ) : (
                <EmptyBlock title="No published teas yet">
                  No public tea products are available for this company.
                </EmptyBlock>
              )}
            </section>

            <section className={dt.block} aria-labelledby="media">
              <div className={dt.blockHead}>
                <h2 id="media">Public media</h2>
              </div>
              {/* The logo already identifies the supplier above; do not repeat it as gallery media. */}
              <Gallery
                media={company.media.filter((item) => item.purpose !== 'LOGO')}
              />
            </section>
          </div>
          <div className={dt.aside}>
            <ContactOptions demo={company.isDemo} companySlug={company.slug} />
          </div>
        </div>
      </div>
    </div>
  );
}
