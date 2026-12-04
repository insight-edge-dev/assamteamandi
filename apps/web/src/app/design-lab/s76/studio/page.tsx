import type { Metadata } from 'next';
import { teaPath } from '../../../../lib/api';
import { loadS76 } from '../../../../components/s76/data';
import { gradeCode } from '../../../../components/s76/shared';
import {
  StudioProto,
  type ProtoTea,
  type Status,
} from '../../../../components/s76/studio-proto';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'S76 Manufacturer Studio prototype | Assam Tea Mandi',
};

// Synthetic review states and notes, assigned in a fixed order so every state
// is shown. They are labelled as synthetic everywhere they appear.
const CYCLE: Status[] = [
  'published',
  'changes',
  'review',
  'published',
  'draft',
];
const NOTES = [
  'The grade says BOP, but the description mentions fannings. Confirm which grade this listing is for.',
  'Add a photograph of the dry leaf. The current image shows the estate, not the tea.',
];

export default async function StudioPrototype({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const { state: requested } = await searchParams;
  const data = await loadS76();
  const state =
    !data || requested === 'error'
      ? 'error'
      : requested === 'empty'
        ? 'empty'
        : 'ok';

  // "Your company": the demo supplier with the most listed teas.
  const byCompany = new Map<string, number>();
  for (const t of data?.teas ?? [])
    byCompany.set(t.supplier.id, (byCompany.get(t.supplier.id) ?? 0) + 1);
  const companyId = [...byCompany.entries()].sort(
    (a, b) => b[1] - a[1],
  )[0]?.[0];
  const co = data?.companies.find((c) => c.id === companyId) ?? null;

  let note = 0;
  const teas: ProtoTea[] = (data?.teas ?? [])
    .filter((t) => t.supplier.id === companyId)
    .map((t, i) => {
      const status = CYCLE[i % CYCLE.length]!;
      return {
        id: t.id,
        title: t.title,
        href: teaPath(t),
        grade: gradeCode(t),
        method: t.processingMethod?.name ?? '',
        type: t.teaType.name,
        origin: t.origin.name,
        excerpt: t.excerpt,
        status,
        feedback: status === 'changes' ? NOTES[note++ % NOTES.length]! : null,
      };
    });

  return (
    <StudioProto
      state={state}
      teas={teas}
      company={
        co
          ? {
              name: co.publicName,
              slug: co.slug,
              place: co.city ? `${co.city}, ${co.region.name}` : co.region.name,
              demo: co.isDemo,
            }
          : null
      }
    />
  );
}
