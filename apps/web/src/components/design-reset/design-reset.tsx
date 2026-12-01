import Image from 'next/image';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { teaPath, type Company, type Tea } from '../../lib/api';
import { businessTypes } from '../../lib/business-types';
import { getHomepageDiscovery } from '../../lib/homepage-discovery';
import { ManufacturerSearch } from '../manufacturer-search';
import { MarketplaceIcon } from '../marketplace-ui';
import harvest from './assets/assam-harvest.webp';
import styles from './design-reset.module.css';

const photoSource =
  'https://commons.wikimedia.org/wiki/File:Tea_Plantation_and_workers_in_Assam_01.jpg';

const roleIcons = {
  manufacturer: 'factory',
  estate: 'leaf',
  wholesaler: 'packages',
  exporter: 'globe',
} as const;

function ArrowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={styles.arrowLink}>
      {children} <MarketplaceIcon name="arrow" />
    </Link>
  );
}

function BusinessTypes() {
  return (
    <ul className={styles.businessTypes}>
      {businessTypes.map(({ slug, label }) => (
        <li key={slug}>
          <Link href={'/companies?role=' + slug}>
            <MarketplaceIcon name={roleIcons[slug]} />
            <span>{label}</span>
            <MarketplaceIcon
              className={styles.categoryArrow ?? ''}
              name="arrow"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function CompanyMark({ company }: { company: Company }) {
  const logo = company.media.find(
    (asset) => asset.purpose === 'LOGO' && asset.mimeType.startsWith('image/'),
  );
  const initials = company.publicName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
  return (
    <div className={styles.companyMark}>
      {logo ? (
        <Image src={logo.url} alt="" fill unoptimized sizes="64px" />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </div>
  );
}

function CompanyStatus({ company }: { company: Company }) {
  return (
    <div className={styles.status}>
      {company.isDemo && <span data-demo>Demo company</span>}
      <span data-verified={company.verified}>
        {company.verified ? 'Business verified' : 'Unverified'}
      </span>
    </div>
  );
}

function SupplierCards({ companies }: { companies: Company[] }) {
  if (!companies.length) {
    return (
      <p className={styles.feedback}>Published suppliers will appear here.</p>
    );
  }
  return (
    <div className={styles.supplierCards} data-r4-suppliers>
      {companies.map((company) => (
        <article className={styles.supplier} key={company.id}>
          <CompanyMark company={company} />
          <div className={styles.supplierDetails}>
            <div className={styles.supplierTitle}>
              <h3>
                <Link href={'/companies/' + encodeURIComponent(company.slug)}>
                  {company.publicName}
                  <MarketplaceIcon name="arrow" />
                </Link>
              </h3>
              <p>
                {[...new Set([company.city, company.region.name])]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            </div>
            <p className={styles.supplierRoles}>
              {company.roles.map((role) => role.name).join(' · ')}
            </p>
            <CompanyStatus company={company} />
          </div>
        </article>
      ))}
    </div>
  );
}

function TeaCards({ teas }: { teas: Tea[] }) {
  if (!teas.length) {
    return <p className={styles.feedback}>Published teas will appear here.</p>;
  }
  return (
    <div className={styles.teaCards} data-r4-teas>
      {teas.map((tea) => {
        const photo = tea.media.find((asset) =>
          asset.mimeType.startsWith('image/'),
        );
        return (
          <article
            className={styles.teaCard}
            key={tea.id}
            data-has-photo={Boolean(photo)}
          >
            {photo && (
              <div className={styles.teaPhoto}>
                <Image src={photo.url} alt={photo.altText} fill unoptimized />
              </div>
            )}
            <div className={styles.teaDetails}>
              <div className={styles.teaType}>
                <span>{tea.teaType.name}</span>
                {tea.supplier.isDemo && <span data-demo>Demo tea</span>}
              </div>
              <h3>
                <Link href={teaPath(tea)}>
                  {tea.title}
                  <MarketplaceIcon name="arrow" />
                </Link>
              </h3>
              <p>
                {tea.supplier.publicName} · {tea.origin.name}
              </p>
              <dl>
                {tea.grade && (
                  <div>
                    <dt data-grade-label>Grade</dt>
                    <dd
                      data-long-grade={tea.grade.name.length > 5 || undefined}
                    >
                      {tea.grade.name}
                    </dd>
                  </div>
                )}
                {tea.processingMethod && (
                  <div>
                    <dt>Process</dt>
                    <dd>{tea.processingMethod.name}</dd>
                  </div>
                )}
              </dl>
            </div>
          </article>
        );
      })}
    </div>
  );
}

type Discovery = Awaited<ReturnType<typeof getHomepageDiscovery>>;

function Catalog({ teas }: { teas?: Tea[] }) {
  return (
    <section className={styles.catalog} aria-labelledby="reset-catalog">
      <div className={styles.frame}>
        <div className={styles.sectionHeading}>
          <h2 id="reset-catalog">Tea catalog</h2>
          <ArrowLink href="/teas">Browse all teas</ArrowLink>
        </div>
        {teas ? <TeaCards teas={teas} /> : <Loading kind="teas" />}
      </div>
    </section>
  );
}

function Suppliers({ companies }: { companies?: Company[] }) {
  return (
    <section
      className={styles.supplierSection}
      aria-labelledby="reset-suppliers"
    >
      <div className={styles.sectionHeading}>
        <h2 id="reset-suppliers">Explore suppliers</h2>
        <ArrowLink href="/companies">All companies</ArrowLink>
      </div>
      {companies ? (
        <SupplierCards companies={companies} />
      ) : (
        <Loading kind="suppliers" />
      )}
    </section>
  );
}

function Loading({ kind }: { kind: 'suppliers' | 'teas' }) {
  return (
    <div className={styles.loading} role="status">
      <span className="sr-only">Loading {kind}…</span>
      <div />
      <div />
      <div />
    </div>
  );
}

async function PublishedDiscovery({
  source,
  render,
}: {
  source: Promise<Discovery>;
  render: (discovery: Discovery) => ReactNode;
}) {
  let discovery;
  try {
    discovery = await source;
  } catch {
    return (
      <div className={styles.feedback} role="status">
        <p>
          Listings couldn’t be loaded. Try searching for a company or open the
          directory.
        </p>
        <ArrowLink href="/companies">Open directory</ArrowLink>
      </div>
    );
  }
  return render(discovery);
}

function PreviewFooter() {
  return (
    <div role="contentinfo" className={styles.footer}>
      <div className={styles.frame}>
        <strong>Assam Tea Mandi</strong>
        <nav aria-label="Footer navigation">
          <Link href="/rates">Wholesale rates</Link>
          <Link href="/learn">Knowledge Hub</Link>
          <Link href="/studio">Manufacturer Studio</Link>
        </nav>
      </div>
    </div>
  );
}

export function EditorialMarketplace() {
  const discovery = getHomepageDiscovery();
  return (
    <div className={styles.editorial} data-design-reset="editorial">
      <div className={styles.frame}>
        <section
          className={styles.editorialHero}
          aria-labelledby="editorial-title"
        >
          <div className={styles.editorialIntro}>
            <h1 id="editorial-title">
              Source from
              <br />
              tea country.
            </h1>
            <p>
              A wholesale discovery platform for Assam’s tea manufacturers,
              gardens and suppliers.
            </p>
          </div>
          <div className={styles.searchDock}>
            <h2>Find a tea supplier</h2>
            <ManufacturerSearch compact />
          </div>
          <figure className={styles.harvest}>
            <div className={styles.harvestImage}>
              <Image
                src={harvest}
                fill
                alt="Tea workers among rows of Assam tea bushes beneath tall shade trees"
                sizes="(min-width: 86rem) 1280px, 94vw"
                preload
              />
            </div>
            <figcaption>
              Assam tea harvest · <a href={photoSource}>Drashokk</a> ·{' '}
              <a href="https://creativecommons.org/licenses/by-sa/4.0/">
                CC BY-SA 4.0
              </a>{' '}
              · Resized and cropped
            </figcaption>
          </figure>
        </section>
        <section
          className={styles.editorialBrowse}
          aria-labelledby="editorial-browse"
        >
          <h2 id="editorial-browse">Find your sourcing partner</h2>
          <BusinessTypes />
        </section>
      </div>
      <Suspense
        fallback={
          <div className={styles.frame}>
            <Suppliers />
            <Catalog />
          </div>
        }
      >
        <PublishedDiscovery
          source={discovery}
          render={({ companies, featuredTeas }) => (
            <>
              <div className={styles.frame}>
                <Suppliers companies={companies.items} />
              </div>
              <Catalog teas={featuredTeas} />
            </>
          )}
        />
      </Suspense>
      <PreviewFooter />
    </div>
  );
}

export function TradeWorkspace() {
  const discovery = getHomepageDiscovery();
  return (
    <div className={styles.trade} data-design-reset="trade">
      <div className={styles.tradeShell}>
        <div className={styles.frame}>
          <section
            className={styles.workbench}
            aria-labelledby="workspace-title"
          >
            <div className={styles.workbenchTools}>
              <h1 id="workspace-title">Assam tea sourcing</h1>
              <p className={styles.tradeIntro}>
                Search suppliers, explore catalogs and connect with eligible
                Assam tea businesses.
              </p>
              <ManufacturerSearch compact />
              <div className={styles.tradeBrowse}>
                <h2>Browse by business type</h2>
                <BusinessTypes />
              </div>
              <div className={styles.tradeShortcuts}>
                <ArrowLink href="/rates">Wholesale rates</ArrowLink>
                <ArrowLink href="/teas">Tea catalog</ArrowLink>
              </div>
            </div>
            <Suspense fallback={<Suppliers />}>
              <PublishedDiscovery
                source={discovery}
                render={({ companies }) => (
                  <Suppliers companies={companies.items} />
                )}
              />
            </Suspense>
          </section>
        </div>
      </div>
      <Suspense fallback={<Catalog />}>
        <PublishedDiscovery
          source={discovery}
          render={({ featuredTeas }) => <Catalog teas={featuredTeas} />}
        />
      </Suspense>
      <PreviewFooter />
    </div>
  );
}
