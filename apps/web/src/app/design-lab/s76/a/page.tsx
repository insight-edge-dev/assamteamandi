import type { Metadata } from 'next';
import { ConceptA } from '../../../../components/s76/concept-a';
import { loadS76 } from '../../../../components/s76/data';
import { S76Unavailable } from '../../../../components/s76/shared';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'S76 Concept A · Cinematic Assam (prototype) | Assam Tea Mandi',
};

export default async function Page() {
  const data = await loadS76();
  if (!data) return <S76Unavailable concept="A" />;
  return <ConceptA data={data} />;
}
