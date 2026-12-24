import Image from 'next/image';
import { SaveButton } from '../save-button';
import Link from 'next/link';
import { ArrowRight, MapPin, SealCheck } from '@phosphor-icons/react/ssr';
import { teaPath, type Company, type Tea } from '../../lib/api';
import { demoMark } from '../../lib/demo-identities';
import {
  classImageFor,
  gradeCode,
  imageDetail,
  imageLabel,
} from '../../lib/tea-imagery';
import { initialsOf, placeOf } from '../ds/cards';
import { CompareToggle } from './compare';
import m from './market.module.css';

function logoOf(company: Company) {
  return company.media.find(
    (item) => item.purpose === 'LOGO' && item.mimeType.startsWith('image/'),
  )?.url;
}

/** Published logo, the demo identity mark (non-production only) or initials. */
function Identity({
  name,
  logo,
  size = 'md',
}: {
  name: string;
  logo: string | undefined;
  size?: 'sm' | 'md';
}) {
  return (
    <span className={m.identity} data-size={size} aria-hidden="true">
      {logo ? (
        <Image src={logo} alt="" width={64} height={64} unoptimized />
      ) : (
        <span>{initialsOf(name)}</span>
      )}
    </span>
  );
}

/** Process-keyed typographic grade identifier: BP, BOP, DUST, WL. */
export function GradeMark({
  grade,
  process,
  size = 'md',
}: {
  grade: { slug: string; name: string } | null | undefined;
  process: string | undefined;
  size?: 'sm' | 'md' | 'lg';
}) {
  const code = gradeCode(grade);
  if (!code) return null;
  return (
    <span
      className={m.gradeMark}
      data-process={process}
      data-size={size}
      aria-hidden="true"
    >
      {code}
    </span>
  );
}

export function Verified({ verified }: { verified: boolean }) {
  return verified ? (
    <span className={m.verified}>
      <SealCheck weight="fill" size={15} aria-hidden="true" />
      Business verified
    </span>
  ) : (
    <span className={m.unverified}>Business not verified</span>
  );
}

/** Supplier directory record. The name link covers the record; actions sit above it. */
export function SupplierRecord({ company }: { company: Company }) {
  const href = '/companies/' + encodeURIComponent(company.slug);
  const roles = company.roles.map((r) => r.name);
  return (
    <li className={m.record}>
      <Identity
        name={company.publicName}
        logo={demoMark(company) ?? logoOf(company)}
      />
      <div className={m.recordMain}>
        <p className={m.recordRoles}>{roles.join(' · ') || 'Tea business'}</p>
        <h2 className={m.recordName}>
          <Link href={href} className={m.stretch}>
            {company.publicName}
          </Link>
        </h2>
        {company.excerpt && (
          <p className={m.recordExcerpt}>{company.excerpt}</p>
        )}
        <p className={m.recordStatus}>
          <Verified verified={company.verified} />
          {company.isDemo && <span className={m.demo}>Demo record</span>}
        </p>
      </div>
      <dl className={m.recordFacts}>
        <div>
          <dt>District</dt>
          <dd>
            <MapPin size={14} aria-hidden="true" />
            {placeOf(company.city, company.region.name)}
          </dd>
        </div>
        <div>
          <dt>Makes</dt>
          <dd className={m.recordTerms}>
            {company.teaTypes.length + company.processingMethods.length ? (
              <>
                {company.teaTypes.map((t) => (
                  <span key={t.id} className={m.term} data-type={t.slug}>
                    {t.name}
                  </span>
                ))}
                {company.processingMethods.map((t) => (
                  <span key={t.id} className={m.term} data-process={t.slug}>
                    {t.name}
                  </span>
                ))}
              </>
            ) : (
              <span className={m.muted}>Not listed</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Catalog</dt>
          <dd>
            {company.productCount ? (
              <>
                <strong className={m.num}>{company.productCount}</strong>{' '}
                {company.productCount === 1 ? 'tea' : 'teas'}
              </>
            ) : (
              <span className={m.muted}>No teas yet</span>
            )}
          </dd>
        </div>
      </dl>
      <div className={m.recordActions}>
        {company.productCount > 0 && (
          <Link
            prefetch={false}
            href={`/teas?company=${encodeURIComponent(company.slug)}`}
            className={m.actionQuiet}
          >
            View teas
            <span className="sr-only"> from {company.publicName}</span>
          </Link>
        )}
        <SaveButton company={company.slug} name={company.publicName} />
        <span className={m.actionPrimary} aria-hidden="true">
          Profile <ArrowRight size={15} />
        </span>
      </div>
    </li>
  );
}

/** Tea catalog card: supplied photo, category photograph or typographic grade panel. */
export function TeaCard({ tea }: { tea: Tea }) {
  const own = tea.media.find((item) => item.mimeType.startsWith('image/'));
  const category = own ? null : classImageFor(tea);
  const process = tea.processingMethod?.slug;
  const href = teaPath(tea);
  const gradeLabel = tea.grade
    ? tea.grade.slug === 'whole-leaf'
      ? 'Whole leaf'
      : tea.grade.name
    : null;
  return (
    <li className={m.tea} data-type={tea.teaType.slug} data-process={process}>
      <div className={m.teaMedia}>
        {own ? (
          <Image
            src={own.url}
            alt={own.altText}
            fill
            sizes="(min-width: 80rem) 22rem, (min-width: 40rem) 45vw, 92vw"
            unoptimized
          />
        ) : category ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static derivative */}
            <img
              src={category.src.small}
              srcSet={`${category.src.small} 560w, ${category.src.large} 960w`}
              sizes="(min-width: 80rem) 22rem, (min-width: 40rem) 45vw, 92vw"
              width={560}
              height={420}
              alt={category.alt}
              loading="lazy"
              decoding="async"
            />
            <span
              className={m.teaCaption}
              data-generated={category.generated || undefined}
            >
              {imageLabel(category)}
              <span className={m.teaCaptionDetail}>
                {' · '}
                {imageDetail(category)}
              </span>
            </span>
          </>
        ) : (
          <div className={m.gradePanel} aria-hidden="true">
            <span className={m.gradePanelType}>{tea.teaType.name}</span>
            <span className={m.gradePanelCode}>
              {gradeCode(tea.grade) ?? tea.teaType.name.split(' ')[0]}
            </span>
            <span className={m.gradePanelProcess}>
              {tea.processingMethod?.name ?? 'Processing not stated'}
            </span>
          </div>
        )}
        {(own || category) && (
          <span className={m.teaGrade}>
            <GradeMark grade={tea.grade} process={process} />
          </span>
        )}
      </div>
      <div className={m.teaBody}>
        <p className={m.teaClass}>
          {[tea.teaType.name, tea.processingMethod?.name]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <h2 className={m.teaTitle}>
          <Link href={href} className={m.stretch}>
            {tea.title}
          </Link>
        </h2>
        <p className={m.teaSupplier}>
          <Identity
            name={tea.supplier.publicName}
            logo={demoMark(tea.supplier)}
            size="sm"
          />
          <Link
            prefetch={false}
            href={'/companies/' + encodeURIComponent(tea.supplier.slug)}
            className={m.teaSupplierLink}
          >
            {tea.supplier.publicName}
          </Link>
          {tea.supplier.isDemo && <span className={m.demo}>Demo</span>}
        </p>
        <dl className={m.teaSpecs}>
          <div>
            <dt>Grade</dt>
            <dd>{gradeLabel ?? 'Not stated'}</dd>
          </div>
          <div>
            <dt>Origin</dt>
            <dd>{tea.origin.name}</dd>
          </div>
        </dl>
        <div className={m.teaFoot}>
          <CompareToggle
            tea={{
              id: tea.id,
              title: tea.title,
              href,
              supplier: tea.supplier.publicName,
              type: tea.teaType.name,
              process: tea.processingMethod?.name ?? null,
              grade: gradeLabel,
              origin: tea.origin.name,
            }}
          />
          <SaveButton
            company={tea.supplier.slug}
            tea={tea.slug}
            name={tea.title}
          />
          <span className={m.teaOpen} aria-hidden="true">
            View tea <ArrowRight size={15} />
          </span>
        </div>
      </div>
    </li>
  );
}
