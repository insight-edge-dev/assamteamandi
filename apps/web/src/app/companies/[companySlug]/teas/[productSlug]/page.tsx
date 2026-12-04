import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ApiError, getTea, getTeas, teaPath } from '../../../../../lib/api';
import { demoMark } from '../../../../../lib/demo-identities';
import {
  ContactJump,
  ContactOptions,
} from '../../../../../components/contact-options';
import { placeOf, SupplierMark } from '../../../../../components/ds/cards';
import { Crumbs, Gallery } from '../../../../../components/ds/detail';
import ds from '../../../../../components/ds/ds.module.css';
import { GradeScale } from '../../../../../components/exchange/diagrams';
import d from '../../../../../components/exchange/detail.module.css';
import x from '../../../../../components/exchange/exchange.module.css';
import { processGuides } from '../../../../../components/exchange/guides';
import { identityFor } from '../../../../../components/exchange/identity';
import { Reveal } from '../../../../../components/exchange/reveal';
import { Plate } from '../../../../../components/exchange/plate';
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
  const supplierPath = `/companies/${tea.supplier.slug}`;
  const specifications = Object.entries(tea.specifications);
  const siblings = await getTeas(
    `company=${encodeURIComponent(tea.supplier.slug)}&limit=6`,
  )
    .then((page) => page.items.filter((item) => item.id !== tea.id).slice(0, 4))
    .catch(() => []);
  const id = identityFor(tea.supplier);
  const guide =
    tea.teaType.slug === 'green'
      ? processGuides.green
      : tea.processingMethod
        ? processGuides[tea.processingMethod.slug]
        : undefined;
  return (
    <div className={`${ds.root} ${x.root}`}>
      <div className={`${ds.container} ${d.teaPage}`}>
        <Crumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Teas', href: '/teas' },
            { label: tea.supplier.publicName, href: supplierPath },
            { label: tea.title },
          ]}
        />
        <div className={d.teaHero}>
          <figure className={d.teaFigure}>
            <Reveal kind="mask" className={d.teaArtFrame}>
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- supplier-approved media URL
                <img src={photo.url} alt={photo.altText} className={d.teaArt} />
              ) : (
                <Plate tea={tea} className={d.teaArt} />
              )}
            </Reveal>
            <figcaption className={d.teaCaption}>
              {photo
                ? 'Photo published by the supplier.'
                : 'Original illustration of this grade and processing style. No product photo has been published.'}
            </figcaption>
          </figure>
          <div className={d.teaInfo}>
            <p className={x.eyebrowDark}>
              {[tea.processingMethod?.name, tea.teaType.name]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <h1 className={d.teaTitle}>{tea.title}</h1>
            <p className={d.byline}>
              <SupplierMark
                name={tea.supplier.publicName}
                family={tea.teaType.slug}
                logo={demoMark(tea.supplier)}
                size="xs"
              />
              <span>
                <Link href={supplierPath}>{tea.supplier.publicName}</Link> ·{' '}
                {placeOf(tea.supplier.city, tea.supplier.region.name)}
              </span>
            </p>
            <dl className={d.gradeBlock}>
              <div className={d.gradeMain}>
                <dt>Grade</dt>
                <dd style={{ color: id.demo ? id.accent : undefined }}>
                  {tea.grade?.name ?? 'Not specified'}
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
            </dl>
            {tea.supplier.isDemo && (
              <p className={d.demoInline}>
                <strong>Demo listing.</strong> Fictional supplier: it cannot be
                contacted, and no prices, stock, tasting or laboratory results
                are claimed.
              </p>
            )}
            {!tea.supplier.isDemo && (
              <div className={d.teaJump}>
                <ContactJump demo={false} />
              </div>
            )}
          </div>
        </div>

        <div className={d.layout}>
          <div className={d.main}>
            <section className={d.block} aria-labelledby="record">
              <p className={d.provenance} data-kind="record">
                Supplier record{tea.supplier.isDemo ? ' · demo' : ''}
              </p>
              <h2 id="record" className={d.blockTitle}>
                Product specifications
              </h2>
              <p className={d.muted}>As listed by {tea.supplier.publicName}.</p>
              {tea.description && <p className={d.prose}>{tea.description}</p>}
              {specifications.length ? (
                <dl className={d.specs}>
                  {specifications.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{String(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className={d.muted}>
                  The supplier has not published further specifications.
                </p>
              )}
            </section>

            {tea.grade && (
              <section className={d.block} aria-labelledby="scale">
                <div className={d.split}>
                  <div>
                    <p className={d.provenance} data-kind="guide">
                      General guide
                    </p>
                    <h2 id="scale" className={d.blockTitle}>
                      Where {tea.grade.name} sits
                    </h2>
                    <p className={d.prose}>
                      Grades sort finished tea by particle size and appearance.
                      Exact sizes vary by factory: confirm the specification
                      with the supplier.
                    </p>
                    {guide && (
                      <div className={d.guideItem}>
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

            {tea.media.length > 0 && (
              <section className={d.block} aria-labelledby="media">
                <h2 id="media" className={d.blockTitle}>
                  Product media
                </h2>
                <Gallery media={tea.media} />
              </section>
            )}

            {siblings.length > 0 && (
              <section className={d.block} aria-labelledby="siblings">
                <div className={d.blockHead}>
                  <h2 id="siblings" className={d.blockTitle}>
                    Other grades from {tea.supplier.publicName}
                  </h2>
                  <Link href={supplierPath} className={x.textLink}>
                    Supplier profile
                  </Link>
                </div>
                <ul className={d.siblings}>
                  {siblings.map((item) => (
                    <li key={item.id}>
                      <Link href={teaPath(item)} className={d.sibling}>
                        <Plate
                          tea={item}
                          compact
                          decorative
                          className={d.siblingArt}
                        />
                        <span className={d.siblingGrade}>
                          {item.grade?.name ?? item.teaType.name}
                        </span>
                        <span className={d.siblingTitle}>{item.title}</span>
                        <span className={d.siblingMeta}>
                          {item.processingMethod?.name}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
          <div className={d.aside}>
            <ContactOptions
              demo={tea.supplier.isDemo}
              companySlug={tea.supplier.slug}
              productId={tea.id}
            />
            <aside className={d.supplierPanel} aria-labelledby="supplier">
              <h2 id="supplier">The supplier</h2>
              {/* The hero byline already names the supplier; on phones this
                  panel keeps only the two states, so nothing repeats. */}
              <Link
                href={supplierPath}
                className={`${d.supplierLink} ${d.wideOnly}`}
              >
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
              <dl className={`${d.panelStates} ${d.panelStatesTea}`}>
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
