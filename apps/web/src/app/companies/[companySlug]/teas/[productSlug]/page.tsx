import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { MapPin, SealCheck } from '@phosphor-icons/react/ssr';
import { ApiError, getTea, getTeas, teaPath } from '../../../../../lib/api';
import { demoMark, demoTeaArt } from '../../../../../lib/demo-identities';
import {
  ContactJump,
  ContactOptions,
} from '../../../../../components/contact-options';
import {
  DemoTag,
  placeOf,
  ProductCard,
  SupplierMark,
} from '../../../../../components/ds/cards';
import cards from '../../../../../components/ds/cards.module.css';
import { Crumbs, dt, Gallery } from '../../../../../components/ds/detail';
import ds from '../../../../../components/ds/ds.module.css';
import { Unavailable } from '../../../../../components/ui';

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

export default async function TeaProfile({ params }: Props) {
  const p = await params;
  let tea;
  try {
    tea = await getTea(p.companySlug, p.productSlug);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return <Unavailable />;
  }
  if (p.companySlug !== tea.supplier.slug || p.productSlug !== tea.slug)
    permanentRedirect(teaPath(tea));
  const photo = tea.media.find((item) => item.mimeType.startsWith('image/'));
  const art = photo ? undefined : demoTeaArt(tea);
  const supplierPath = `/companies/${tea.supplier.slug}`;
  const specifications = Object.entries(tea.specifications);
  const related = await getTeas(
    `company=${encodeURIComponent(tea.supplier.slug)}&limit=4`,
  )
    .then((page) => page.items.filter((item) => item.id !== tea.id).slice(0, 3))
    .catch(() => []);
  return (
    <div className={ds.root}>
      <div className={`${ds.container} ${dt.page}`}>
        <Crumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Teas', href: '/teas' },
            { label: tea.supplier.publicName, href: supplierPath },
            { label: tea.title },
          ]}
        />
        <div className={dt.product}>
          <figure
            className={dt.specimen}
            data-family={tea.teaType.slug}
            data-process={tea.processingMethod?.slug}
          >
            {photo ? (
              <Image
                src={photo.url}
                alt={photo.altText}
                fill
                sizes="(min-width: 52rem) 42vw, 100vw"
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
                sizes="(min-width: 52rem) 42vw, 100vw"
                unoptimized
              />
            ) : (
              tea.grade && (
                <span className={dt.specimenGrade} aria-hidden="true">
                  <small>Grade</small>
                  {tea.grade.name}
                </span>
              )
            )}
            <div className={dt.specimenTags}>
              <span className={ds.badge}>{tea.teaType.name}</span>
              {tea.processingMethod && (
                <span className={ds.badge}>{tea.processingMethod.name}</span>
              )}
            </div>
            {!photo && (
              <figcaption className={dt.specimenNote}>
                {art
                  ? 'Illustrative artwork · not a product photo'
                  : 'No product photo supplied'}
              </figcaption>
            )}
          </figure>
          <div className={dt.productInfo}>
            {tea.supplier.isDemo && (
              <div className={dt.badges}>
                <DemoTag label="Demo company" />
              </div>
            )}
            <h1>{tea.title}</h1>
            <p className={dt.byline}>
              <SupplierMark
                name={tea.supplier.publicName}
                family={tea.teaType.slug}
                logo={demoMark(tea.supplier)}
                size="xs"
              />
              <span>
                By <Link href={supplierPath}>{tea.supplier.publicName}</Link>
              </span>
            </p>
            {tea.description && <p className={dt.prose}>{tea.description}</p>}
            <dl className={dt.keyFacts}>
              <div>
                <dt>Tea type</dt>
                <dd>{tea.teaType.name}</dd>
              </div>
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
            <div className={dt.contactJump}>
              <ContactJump demo={tea.supplier.isDemo} />
            </div>
          </div>
        </div>

        <div className={dt.body}>
          <div className={dt.main}>
            <section className={dt.block} aria-labelledby="specifications">
              <div className={dt.blockHead}>
                <h2 id="specifications">Product specifications</h2>
              </div>
              {specifications.length ? (
                <dl className={dt.specs}>
                  {specifications.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className={dt.meta}>
                  The supplier has not published further specifications.
                </p>
              )}
            </section>
            <section className={dt.block} aria-labelledby="media">
              <div className={dt.blockHead}>
                <h2 id="media">Product media</h2>
              </div>
              <Gallery media={tea.media} />
            </section>
            {related.length > 0 && (
              <section className={dt.block} aria-labelledby="related">
                <div className={dt.blockHead}>
                  <h2 id="related">More from {tea.supplier.publicName}</h2>
                  <Link href={supplierPath} className={ds.textLink}>
                    Supplier profile
                  </Link>
                </div>
                <div className={dt.relatedTeas}>
                  {related.map((item) => (
                    <ProductCard key={item.id} tea={item} />
                  ))}
                </div>
              </section>
            )}
          </div>
          <div className={dt.aside}>
            <aside className={dt.panel} aria-labelledby="supplier">
              <h2 id="supplier">The supplier</h2>
              <div className={dt.supplierCard}>
                <SupplierMark
                  name={tea.supplier.publicName}
                  family={tea.teaType.slug}
                  logo={demoMark(tea.supplier)}
                  size="md"
                />
                <div className="min-w-0">
                  <strong>
                    <Link href={supplierPath} className={cards.stretch}>
                      {tea.supplier.publicName}
                    </Link>
                  </strong>
                  <p className={dt.meta}>
                    <MapPin
                      size={13}
                      aria-hidden="true"
                      className="mr-1 inline"
                    />
                    {placeOf(tea.supplier.city, tea.supplier.region.name)}
                  </p>
                </div>
              </div>
              <p className={dt.meta}>
                {tea.supplier.verified ? (
                  <span className={ds.badge} data-tone="verified">
                    <SealCheck weight="fill" aria-hidden="true" />
                    Business verified
                  </span>
                ) : (
                  'Business not verified'
                )}
              </p>
            </aside>
            <ContactOptions
              demo={tea.supplier.isDemo}
              companySlug={tea.supplier.slug}
              productId={tea.id}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
