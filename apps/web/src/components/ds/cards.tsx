import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  MapPin,
  SealCheck,
} from '@phosphor-icons/react/ssr';
import { teaPath, type Company, type Tea } from '../../lib/api';
import { demoMark, demoTeaArt } from '../../lib/demo-identities';
import styles from './cards.module.css';
import ds from './ds.module.css';

type Heading = 'h2' | 'h3';

export function initialsOf(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter((word) => /\p{L}|\p{N}/u.test(word))
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
}

export function placeOf(city: string, region: string) {
  return [...new Set([city, region])].filter(Boolean).join(', ');
}

/** A published logo when one exists; otherwise initials on a tint from the supplier's own data. */
export function SupplierMark({
  name,
  family,
  process,
  logo,
  size,
}: {
  name: string;
  family: string | undefined;
  process?: string | undefined;
  logo?: string | undefined;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  return (
    <span
      className={styles.mark}
      data-family={family}
      data-process={process}
      data-size={size}
      aria-hidden="true"
    >
      {logo ? (
        <Image src={logo} alt="" width={72} height={72} unoptimized />
      ) : (
        <span>{initialsOf(name)}</span>
      )}
    </span>
  );
}

export function Verification({
  verified,
  quiet = false,
}: {
  verified: boolean;
  quiet?: boolean;
}) {
  if (verified)
    return (
      <span className={ds.badge} data-tone="verified">
        <SealCheck weight="fill" aria-hidden="true" />
        Business verified
      </span>
    );
  return quiet ? (
    <span className={styles.quietStatus}>Business not verified</span>
  ) : (
    <span className={ds.badge}>Business not verified</span>
  );
}

export function DemoTag({ label = 'Demo' }: { label?: string }) {
  return (
    <span className={ds.badge} data-tone="demo">
      {label}
    </span>
  );
}

function logoOf(company: Company) {
  return company.media.find(
    (item) => item.purpose === 'LOGO' && item.mimeType.startsWith('image/'),
  )?.url;
}

function companyPath(company: Company) {
  return '/companies/' + encodeURIComponent(company.slug);
}

function markFor(company: Company, size?: 'xs' | 'sm' | 'md' | 'lg') {
  return (
    <SupplierMark
      name={company.publicName}
      family={company.teaTypes[0]?.slug}
      process={company.processingMethods[0]?.slug}
      logo={demoMark(company) ?? logoOf(company)}
      size={size}
    />
  );
}

/** Discovery results: one container; a column header on wide layouts. */
export function SupplierList({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <div className={styles.listWrap}>
      <div className={styles.list} role="list" aria-label={label}>
        <div className={styles.listHead} aria-hidden="true">
          <span>Supplier</span>
          <span>Location</span>
          <span>Specializes in</span>
          <span>Catalog</span>
        </div>
        {children}
      </div>
    </div>
  );
}

/** One supplier in the discovery list. The name links to the profile and covers the row. */
export function SupplierRow({
  company,
  heading: H = 'h2',
}: {
  company: Company;
  heading?: Heading;
}) {
  const specialties = [...company.teaTypes, ...company.processingMethods];
  return (
    <article className={styles.row} role="listitem">
      <div className={styles.rowSupplier}>
        {markFor(company, 'md')}
        <div className={styles.rowIdentity}>
          <H className={styles.rowName}>
            <Link href={companyPath(company)} className={styles.stretch}>
              {company.publicName}
            </Link>
          </H>
          <p className={styles.rowRoles}>
            {company.roles.map((role) => role.name).join(', ')}
          </p>
          {company.excerpt && (
            <p className={styles.rowExcerpt}>{company.excerpt}</p>
          )}
          <p className={styles.rowStatus}>
            <Verification verified={company.verified} quiet />
            {company.isDemo && <DemoTag />}
          </p>
        </div>
      </div>
      <p className={styles.rowPlace}>
        <MapPin size={15} aria-hidden="true" />
        {placeOf(company.city, company.region.name)}
      </p>
      <div className={styles.rowSpecs}>
        {specialties.length ? (
          <>
            {company.teaTypes.map((term) => (
              <span key={term.id} className={styles.spec} data-kind="tea">
                {term.name}
              </span>
            ))}
            {company.processingMethods.map((term) => (
              <span key={term.id} className={styles.spec} data-kind="process">
                {term.name}
              </span>
            ))}
          </>
        ) : (
          <span className={ds.meta}>Not listed</span>
        )}
      </div>
      <p className={styles.rowCatalog}>
        {company.productCount ? (
          <span className={ds.num}>
            <strong>{company.productCount}</strong>{' '}
            {company.productCount === 1 ? 'tea' : 'teas'}
          </span>
        ) : (
          <span className={ds.meta}>No teas yet</span>
        )}
        <ArrowRight size={16} aria-hidden="true" />
      </p>
    </article>
  );
}

/** Compact supplier line for the homepage list. */
export function SupplierListItem({ company }: { company: Company }) {
  return (
    <article className={styles.item}>
      {markFor(company, 'sm')}
      <div className="min-w-0">
        <h3 className={styles.itemName}>
          <Link href={companyPath(company)} className={styles.stretch}>
            {company.publicName}
          </Link>
        </h3>
        <p className={ds.meta}>
          {[company.roles[0]?.name, placeOf(company.city, company.region.name)]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <span className={styles.itemCount}>
        <span className={ds.num}>{company.productCount}</span>
        {company.productCount === 1 ? ' tea' : ' teas'}
        <ArrowRight size={15} aria-hidden="true" />
      </span>
    </article>
  );
}

/** Featured supplier with a sample of its published catalog. */
export function SupplierSpotlight({
  company,
  teas,
}: {
  company: Company;
  teas: Tea[];
}) {
  return (
    <article className={styles.spotlight}>
      <div
        className={styles.spotlightHead}
        data-family={company.teaTypes[0]?.slug}
        data-process={company.processingMethods[0]?.slug}
      >
        <div className={styles.spotlightTop}>
          {markFor(company, 'lg')}
          <span className={styles.spotlightBadges}>
            <Verification verified={company.verified} />
            {company.isDemo && <DemoTag label="Demo supplier" />}
          </span>
        </div>
        <div className="grid gap-1.5">
          <h3>
            <Link href={companyPath(company)} className={styles.stretch}>
              {company.publicName}
            </Link>
          </h3>
          <p className={styles.spotlightMeta}>
            {company.roles.map((role) => role.name).join(', ')} ·{' '}
            {placeOf(company.city, company.region.name)}
          </p>
        </div>
        <dl className={styles.facts}>
          <div>
            <dt>Specializes in</dt>
            <dd>
              {[...company.teaTypes, ...company.processingMethods]
                .map((term) => term.name)
                .join(', ') || 'Not listed'}
            </dd>
          </div>
          <div>
            <dt>Catalog</dt>
            <dd className={ds.num}>
              {company.productCount}{' '}
              {company.productCount === 1 ? 'tea' : 'teas'}
            </dd>
          </div>
        </dl>
      </div>
      {teas.length > 0 && (
        <div className={styles.spotlightTeas}>
          {teas.map((tea) => (
            <Link
              key={tea.id}
              href={teaPath(tea)}
              className={styles.gradeTile}
              data-family={tea.teaType.slug}
              data-process={tea.processingMethod?.slug}
            >
              <span className={styles.gradeTileGrade}>
                {tea.grade?.name ?? tea.teaType.name}
              </span>
              <span className={styles.gradeTileName}>{tea.title}</span>
              <span className={ds.meta}>
                {tea.processingMethod?.name ?? tea.teaType.name}
              </span>
            </Link>
          ))}
        </div>
      )}
      <p className={styles.spotlightFoot} aria-hidden="true">
        View supplier profile <ArrowUpRight size={16} />
      </p>
    </article>
  );
}

/** Tea product card: a supplied photo, or the real grade over its processing texture. */
export function ProductCard({
  tea,
  heading: H = 'h3',
}: {
  tea: Tea;
  heading?: Heading;
}) {
  const photo = tea.media.find((item) => item.mimeType.startsWith('image/'));
  const art = photo ? undefined : demoTeaArt(tea);
  return (
    <article className={styles.product}>
      <div
        className={styles.media}
        data-family={tea.teaType.slug}
        data-process={tea.processingMethod?.slug}
      >
        {photo ? (
          <Image
            src={photo.url}
            alt={photo.altText}
            fill
            sizes="(min-width: 64rem) 22vw, (min-width: 40rem) 45vw, 85vw"
            unoptimized
          />
        ) : art ? (
          <>
            <Image
              src={art}
              alt={`Illustration of ${tea.processingMethod?.name ?? ''} ${tea.grade?.name ?? ''} ${tea.teaType.name.toLowerCase()} (demo artwork, not a product photo)`.replace(
                /\s+/g,
                ' ',
              )}
              fill
              sizes="(min-width: 64rem) 22vw, (min-width: 40rem) 45vw, 85vw"
              unoptimized
            />
            {tea.grade && (
              <span className={styles.gradeChip} aria-hidden="true">
                {tea.grade.name}
              </span>
            )}
          </>
        ) : (
          tea.grade && (
            <span className={styles.grade} aria-hidden="true">
              <small>Grade</small>
              {tea.grade.name}
            </span>
          )
        )}
        <div className={styles.mediaTags}>
          <span className={ds.badge}>{tea.teaType.name}</span>
          {tea.supplier.isDemo && <DemoTag />}
        </div>
      </div>
      <div className={styles.productBody}>
        <H>
          <Link href={teaPath(tea)} className={styles.stretch}>
            {tea.title}
          </Link>
        </H>
        <Link
          href={'/companies/' + encodeURIComponent(tea.supplier.slug)}
          className={styles.supplierLine}
        >
          <SupplierMark
            name={tea.supplier.publicName}
            family={tea.teaType.slug}
            logo={demoMark(tea.supplier)}
            size="xs"
          />
          {tea.supplier.publicName}
        </Link>
        <dl className={styles.productSpecs}>
          {tea.grade && (
            <div>
              <dt>Grade</dt>
              <dd>{tea.grade.name}</dd>
            </div>
          )}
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
    </article>
  );
}
