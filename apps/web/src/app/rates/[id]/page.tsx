import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Info } from '@phosphor-icons/react/ssr';
import {
  ContactJump,
  ContactOptions,
} from '../../../components/contact-options';
import { Crumbs, dt } from '../../../components/ds/detail';
import ds from '../../../components/ds/ds.module.css';
import {
  RateFacts,
  RatePrice,
  RateStatus,
} from '../../../components/rate-facts';
import { Unavailable } from '../../../components/ui';
import { ApiError, getRate } from '../../../lib/api';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ id: string }> };
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const rate = uuid.test(id) ? await getRate(id).catch(() => null) : null;
  return rate
    ? {
        title: `${rate.title} wholesale rate | Assam Tea Mandi`,
        alternates: { canonical: `/rates/${rate.id}` },
      }
    : {
        title: 'Wholesale rate unavailable | Assam Tea Mandi',
        robots: { index: false, follow: false },
      };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  let rate;
  try {
    rate = await getRate(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return <Unavailable />;
  }
  return (
    <div className={ds.root}>
      <section className={`${ds.container} ${dt.page}`}>
        <Crumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Wholesale rates', href: '/rates' },
            { label: rate.title },
          ]}
        />
        <header className={dt.header}>
          <div className={dt.badges}>
            <RateStatus />
          </div>
          <h1 className="wrap-anywhere">{rate.title}</h1>
          <p className={ds.lede}>
            {rate.supplier.publicName} ·{' '}
            {rate.supplier.city === rate.supplier.region.name
              ? rate.supplier.city
              : `${rate.supplier.city}, ${rate.supplier.region.name}`}
          </p>
          <div className={dt.contactJump}>
            <ContactJump demo={false} />
          </div>
        </header>
        <div className={dt.body}>
          <div className={dt.main}>
            <section className={dt.block} aria-label="Rate details">
              <RatePrice rate={rate} hero />
              <div className={dt.panel} style={{ padding: '0.25rem 0' }}>
                <RateFacts rate={rate} />
              </div>
              <p className={dt.note}>
                <Info size={18} aria-hidden="true" />
                Supplier-declared rate. Confirm availability and terms with the
                supplier.
              </p>
              {rate.sku && (
                <p className={`${dt.meta} wrap-break-word`}>SKU {rate.sku}</p>
              )}
              {rate.notes && (
                <p className={`${dt.prose} wrap-break-word`}>{rate.notes}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/companies/${rate.supplier.slug}`}
                  className={`${ds.btn} ${ds.secondary}`}
                >
                  View supplier
                </Link>
                {rate.product && (
                  <Link
                    href={`/companies/${rate.supplier.slug}/teas/${rate.product.slug}`}
                    className={`${ds.btn} ${ds.secondary}`}
                  >
                    View tea
                  </Link>
                )}
              </div>
            </section>
          </div>
          <div className={dt.aside}>
            <ContactOptions
              demo={false}
              companySlug={rate.supplier.slug}
              productId={rate.product?.id}
              rateId={rate.id}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
