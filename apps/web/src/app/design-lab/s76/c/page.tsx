import type { Metadata } from 'next';
import { ConceptC } from '../../../../components/s76/concept-c';
import { loadS76 } from '../../../../components/s76/data';
import { S76Unavailable } from '../../../../components/s76/shared';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title:
    'S76 Concept C · Interactive Tea Industry (prototype) | Assam Tea Mandi',
};

export default async function Page() {
  const data = await loadS76();
  if (!data) return <S76Unavailable concept="C" />;
  return <ConceptC data={data} />;
}
