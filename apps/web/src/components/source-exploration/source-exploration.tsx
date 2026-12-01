import Image from 'next/image';
import Link from 'next/link';
import { sourcePreviewPaths as paths } from '../../lib/preview-concepts';
import { MarketplaceIcon } from '../marketplace-ui';
import shoot from './assets/assam-tea-shoot.webp';
import shootSmall from './assets/assam-tea-shoot-small.webp';
import { SourceSearch } from './source-controls';
import styles from './source-exploration.module.css';
import { SourceNavigation } from './source-navigation';

const source =
  'https://commons.wikimedia.org/wiki/File:One_leaf_two_buds_of_Assam_tea.jpg';

const entryLinks = [
  {
    href: paths.discovery + '?role=manufacturer',
    title: 'Manufacturers',
    detail: 'Find factories and tea makers',
    icon: 'factory',
  },
  {
    href: paths.catalog,
    title: 'Tea catalog',
    detail: 'Compare tea types and grades',
    icon: 'leaf',
  },
  {
    href: '/rates',
    title: 'Wholesale rates',
    detail: 'View published supplier quotes',
    icon: 'packages',
  },
] as const;

export function SourceMarketplace({
  published = false,
}: {
  published?: boolean;
}) {
  return (
    <div
      data-r5={published ? undefined : 'marketplace'}
      className={`${styles.preview} ${published ? styles.publishedHero : ''}`}
    >
      {!published && <SourceNavigation />}
      <div className={styles.frame}>
        <section className={styles.hero} aria-labelledby="source-title">
          <div className={styles.heroContent}>
            <h1 id="source-title">
              Assam tea,
              <br /> at source.
            </h1>
            <p>Find Assam tea makers, explore catalogs and connect directly.</p>
            <SourceSearch published={published} />
          </div>
          <figure className={styles.botanical}>
            <picture>
              <source
                media="(max-width: 42rem)"
                srcSet={shootSmall.src}
                width={shootSmall.width}
                height={shootSmall.height}
              />
              <Image
                src={shoot}
                alt="A young Assam tea shoot above a tea garden"
                fill
                fetchPriority="high"
                loading="eager"
                unoptimized
              />
            </picture>
            <figcaption>
              <a href={source}>Baby Devi 26</a> <span>·</span>{' '}
              <a href="https://creativecommons.org/licenses/by-sa/4.0/">
                CC BY-SA 4.0
              </a>
            </figcaption>
          </figure>
        </section>
        <nav className={styles.entries} aria-label="Sourcing shortcuts">
          {entryLinks.map(({ href, title, detail, icon }) => (
            <Link
              key={href}
              href={
                published
                  ? href
                      .replace(paths.discovery, '/companies')
                      .replace(paths.catalog, '/teas')
                  : href
              }
            >
              <span className={styles.entryIcon}>
                <MarketplaceIcon name={icon} />
              </span>
              <span>
                <strong>{title}</strong>
                <small>{detail}</small>
              </span>
              <MarketplaceIcon name="arrow" />
            </Link>
          ))}
        </nav>
        {!published && (
          <p className={styles.previewNote}>Design preview · Assam Tea Mandi</p>
        )}
      </div>
    </div>
  );
}
