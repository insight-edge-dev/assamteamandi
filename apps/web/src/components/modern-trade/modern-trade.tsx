import Image from 'next/image';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { teaPath, type Company, type Tea } from '../../lib/api';
import { businessTypes } from '../../lib/business-types';
import { getHomepageDiscovery } from '../../lib/homepage-discovery';
import { ManufacturerSearch } from '../manufacturer-search';
import { MarketplaceIcon, marketplaceContainer } from '../marketplace-ui';
import estate from '../concept-preview/assets/dibrugarh.jpg';
import { OfficialBrandLogo } from './brand-lockup';
import styles from './modern-trade.module.css';

const photoSource =
  'https://commons.wikimedia.org/wiki/File:A_tea_estate_in_Dibrugarh_district,_Assam.jpg';

function Action({
  href,
  children,
  primary = false,
}: {
  href: string;
  children: ReactNode;
  primary?: boolean;
}) {
  return (
    <Link href={href} className={primary ? styles.button : styles.action}>
      {children} <MarketplaceIcon name="arrow" />
    </Link>
  );
}

function SectionHeading({
  id,
  children,
  action,
}: {
  id: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={styles.sectionHeading}>
      <h2 id={id}>{children}</h2>
      {action}
    </div>
  );
}

function Badge({
  children,
  kind,
}: {
  children: ReactNode;
  kind?: 'demo' | 'verified';
}) {
  return (
    <span className={styles.badge} data-kind={kind}>
      {children}
    </span>
  );
}

function location(city: string, region: string) {
  return city === region ? city : [city, region].filter(Boolean).join(', ');
}

function SupplierCard({ company }: { company: Company }) {
  const image = company.media.find(
    (asset) => asset.purpose === 'LOGO' && asset.mimeType.startsWith('image/'),
  );
  const initials = company.publicName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
  const tags = [
    ...new Set(
      [...company.teaTypes, ...company.processingMethods].map(
        (item) => item.name,
      ),
    ),
  ];
  const href = `/companies/${encodeURIComponent(company.slug)}`;
  return (
    <article className={styles.supplierCard} data-supplier-card>
      <div className={styles.companyIdentity}>
        <div className={styles.companyMark}>
          {image ? (
            <Image
              src={image.url}
              alt={image.altText}
              fill
              unoptimized
              className="object-contain"
            />
          ) : (
            <span aria-hidden="true">{initials}</span>
          )}
        </div>
        <div className={styles.badges}>
          {company.isDemo && <Badge kind="demo">Demo company</Badge>}
          {company.verified ? (
            <Badge kind="verified">Business verified</Badge>
          ) : (
            <Badge>Unverified</Badge>
          )}
        </div>
      </div>
      <h3>{company.publicName}</h3>
      <p className={styles.metadata}>
        {location(company.city, company.region.name)}
      </p>
      <p className={styles.companyRole}>
        {company.roles.map((role) => role.name).join(' · ')}
      </p>
      {tags.length > 0 && (
        <div className={styles.tags}>
          {tags.map((tag) => (
            <Badge key={tag}>{tag}</Badge>
          ))}
        </div>
      )}
      <div className={styles.cardAction}>
        <Action href={href}>
          View company profile
          <span className="sr-only"> for {company.publicName}</span>
        </Action>
      </div>
    </article>
  );
}

function ProductCard({ tea }: { tea: Tea }) {
  const photo = tea.media.find((asset) => asset.mimeType.startsWith('image/'));
  return (
    <article className={styles.productCard} data-product-card>
      <div className={styles.productImage}>
        {photo ? (
          <Image
            src={photo.url}
            alt={photo.altText}
            fill
            unoptimized
            className="object-cover"
          />
        ) : (
          <div className={styles.gradePlate}>
            <div>
              <span>{tea.grade ? 'Tea grade' : 'Tea type'}</span>
              <strong>{tea.grade?.name ?? tea.teaType.name}</strong>
            </div>
            {tea.processingMethod && <span>{tea.processingMethod.name}</span>}
          </div>
        )}
      </div>
      <div className={styles.productBody}>
        <div className={styles.badges}>
          <Badge>{tea.teaType.name}</Badge>
          {tea.supplier.isDemo && <Badge kind="demo">Demo tea</Badge>}
        </div>
        <h3>
          <Link href={teaPath(tea)}>{tea.title}</Link>
        </h3>
        <p className={styles.metadata}>
          {photo && `Grade ${tea.grade?.name ?? 'not specified'} · `}
          {tea.origin.name}
        </p>
        <Link
          href={`/companies/${encodeURIComponent(tea.supplier.slug)}`}
          className={styles.supplierLink}
        >
          {tea.supplier.publicName} <MarketplaceIcon name="arrow" />
        </Link>
      </div>
    </article>
  );
}

function EmptyState({
  children,
  action,
}: {
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className={styles.empty} role="status">
      <p>{children}</p>
      {action}
    </div>
  );
}

async function Discovery() {
  let discovery;
  try {
    discovery = await getHomepageDiscovery();
  } catch {
    return (
      <div className={`${marketplaceContainer} ${styles.section}`}>
        <EmptyState
          action={<Action href="/companies">Open company directory</Action>}
        >
          The listings couldn’t be loaded. You can still search or open the
          directory.
        </EmptyState>
      </div>
    );
  }
  const { companies, featuredTeas } = discovery;
  return (
    <>
      <section
        className={`${marketplaceContainer} ${styles.section}`}
        aria-labelledby="modern-suppliers"
      >
        <SectionHeading
          id="modern-suppliers"
          action={<Action href="/companies">All companies</Action>}
        >
          Featured tea businesses
        </SectionHeading>
        {companies.items.length ? (
          <div className={styles.suppliers}>
            {companies.items.map((company) => (
              <SupplierCard key={company.id} company={company} />
            ))}
          </div>
        ) : (
          <EmptyState
            action={<Action href="/companies">Browse companies</Action>}
          >
            Published companies will appear here.
          </EmptyState>
        )}
      </section>
      <section className={styles.catalog} aria-labelledby="modern-catalog">
        <div className={`${marketplaceContainer} ${styles.section}`}>
          <SectionHeading
            id="modern-catalog"
            action={<Action href="/teas">Explore the catalog</Action>}
          >
            Find a tea. Meet its maker.
          </SectionHeading>
          {featuredTeas.length ? (
            <div className={styles.products}>
              {featuredTeas.map((tea) => (
                <ProductCard key={tea.id} tea={tea} />
              ))}
            </div>
          ) : (
            <EmptyState action={<Action href="/teas">Browse teas</Action>}>
              Published tea catalogs will appear here.
            </EmptyState>
          )}
        </div>
      </section>
    </>
  );
}

const roles = {
  manufacturer: 'Production and processing',
  estate: 'Growers and origin',
  wholesaler: 'Bulk sourcing',
  exporter: 'International trade',
};

const roleIcons = {
  manufacturer: 'factory',
  estate: 'leaf',
  wholesaler: 'packages',
  exporter: 'globe',
} as const;

const steps = [
  ['Discover', 'Search for a tea business by name or browse by business type.'],
  [
    'Explore',
    'Open published profiles and catalogs to compare grades, origins and capabilities.',
  ],
  [
    'Connect',
    'Sign in and verify your email and phone to contact an eligible supplier. Before your first enquiry, tell us what you’re sourcing.',
  ],
];

function LoadingDiscovery() {
  return (
    <div className={`${marketplaceContainer} ${styles.section}`} role="status">
      <p>Loading company and tea listings…</p>
      <div className={styles.suppliers} aria-hidden="true">
        <div className={styles.skeleton} />
        <div className={styles.skeleton} />
        <div className={styles.skeleton} />
      </div>
    </div>
  );
}

export function ModernTradePage() {
  return (
    <div className={styles.page} data-modern-trade>
      <section
        className={`${marketplaceContainer} ${styles.hero}`}
        aria-labelledby="modern-title"
      >
        <div className={styles.heroCopy}>
          <h1 id="modern-title">
            Source tea from <span>Assam’s makers.</span>
          </h1>
          <p>
            Discover tea manufacturers, estates and suppliers. Compare their
            catalogs and contact eligible businesses directly.
          </p>
          <ManufacturerSearch className={styles.search} />
          <nav className={styles.shortcuts} aria-label="Sourcing shortcuts">
            <Action href="/teas">Tea catalog</Action>
            <Action href="/rates">Wholesale rates</Action>
          </nav>
        </div>
        <figure className={styles.heroFigure}>
          <div className={styles.landscape}>
            <Image
              src={estate}
              alt="Tea bushes growing beneath shade trees in Dibrugarh, Assam"
              fill
              preload
              sizes="(min-width:1280px) 620px, (min-width:768px) 49vw, 94vw"
              className="object-cover object-[center_64%]"
            />
            <span className={styles.imagePlace}>Dibrugarh, Assam</span>
          </div>
          <figcaption>
            Tea estate photographed by <a href={photoSource}>Joli</a> ·{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/">
              CC BY-SA 4.0
            </a>{' '}
            · Cropped in display.
          </figcaption>
        </figure>
      </section>

      <section
        className={`${marketplaceContainer} ${styles.categories}`}
        aria-labelledby="modern-categories"
      >
        <SectionHeading
          id="modern-categories"
          action={<Action href="/companies">Company directory</Action>}
        >
          Browse by business type
        </SectionHeading>
        <ul className={styles.tiles}>
          {businessTypes.map(({ slug, label }) => (
            <li key={slug}>
              <Link href={`/companies?role=${slug}`} className={styles.tile}>
                <span className={styles.tileIcon}>
                  <MarketplaceIcon name={roleIcons[slug]} />
                </span>
                <span className={styles.tileText}>
                  <strong>{label}</strong>
                  <small>{roles[slug]}</small>
                </span>
                <span className={styles.tileArrow}>
                  <MarketplaceIcon name="arrow" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <Suspense fallback={<LoadingDiscovery />}>
        <Discovery />
      </Suspense>

      <section
        className={`${marketplaceContainer} ${styles.workflow}`}
        aria-labelledby="modern-workflow"
      >
        <SectionHeading
          id="modern-workflow"
          action={
            <OfficialBrandLogo
              variant="emblem"
              className={styles.workflowEmblem}
              decorative
            />
          }
        >
          From search to supplier
        </SectionHeading>
        <ol>
          {steps.map(([title, description], index) => (
            <li key={title}>
              <span aria-hidden="true">0{index + 1}</span>
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={marketplaceContainer} aria-labelledby="modern-studio">
        <div className={styles.studio}>
          <div>
            <h2 id="modern-studio">Run an Assam tea business?</h2>
            <p>
              Build a company profile, add your catalog and submit it for review
              in Manufacturer Studio.
            </p>
            <Action href="/studio" primary>
              Open Manufacturer Studio
            </Action>
          </div>
          <OfficialBrandLogo
            variant="reverse"
            className={styles.studioLogo}
            decorative
          />
        </div>
      </section>

      <div className={styles.footer} role="contentinfo">
        <div className={`${marketplaceContainer} ${styles.footerGrid}`}>
          <div>
            <OfficialBrandLogo
              variant="stacked"
              className={styles.footerLogo}
            />
            <p>Discover and contact Assam tea suppliers.</p>
          </div>
          <nav aria-label="Footer navigation">
            <Link href="/companies">Companies</Link>
            <Link href="/teas">Tea catalog</Link>
            <Link href="/rates">Wholesale rates</Link>
            <Link href="/learn">Knowledge Hub</Link>
          </nav>
          <address>
            <a href="mailto:contact@mail.assamteamandi.com">
              contact@mail.assamteamandi.com
            </a>
          </address>
        </div>
      </div>
    </div>
  );
}
