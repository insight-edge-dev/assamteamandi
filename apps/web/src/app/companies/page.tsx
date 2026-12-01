import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DiscoverySkeleton } from '../../components/ds/supplier-discovery';
import { Directory } from '../../components/directory';
import type { SearchParams } from '../../lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Tea Company Directory | Assam Tea Mandi',
  alternates: { canonical: '/companies' },
};
export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  return (
    <Suspense key={JSON.stringify(params)} fallback={<DiscoverySkeleton />}>
      <Directory kind="companies" params={params} />
    </Suspense>
  );
}
