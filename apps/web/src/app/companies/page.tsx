import type { Metadata } from 'next';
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
  // S78: no Suspense boundary here. A streamed boundary ships the results
  // inside <div hidden> and swaps them in with JavaScript, so without
  // JavaScript visitors saw only the skeleton. The listing is one fast API
  // read; rendering it in the first response keeps the page complete.
  return <Directory kind="companies" params={params} />;
}
