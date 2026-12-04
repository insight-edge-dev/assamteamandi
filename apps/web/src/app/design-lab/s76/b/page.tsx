import type { Metadata } from 'next';
import { ConceptB } from '../../../../components/s76/concept-b';
import { loadS76 } from '../../../../components/s76/data';
import { S76Unavailable } from '../../../../components/s76/shared';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'S76 Concept B · Modern Tea Exchange (prototype) | Assam Tea Mandi',
};

export default async function Page() {
  const data = await loadS76();
  if (!data) return <S76Unavailable concept="B" />;
  return <ConceptB data={data} />;
}
