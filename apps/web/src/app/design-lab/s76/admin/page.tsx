import type { Metadata } from 'next';
import { loadS76 } from '../../../../components/s76/data';
import {
  AdminProto,
  type QueueItem,
} from '../../../../components/s76/admin-proto';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'S76 Admin review prototype | Assam Tea Mandi',
};

/**
 * Synthetic queue items. Supplier and tea names come from the read-only demo
 * catalog so the layout carries realistic lengths; every change, note and
 * audit entry below is invented for the prototype and labelled as such.
 */
export default async function AdminPrototype({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const { state } = await searchParams;
  const data = await loadS76();
  const mode =
    state === 'loading' || state === 'empty'
      ? state
      : state === 'error' || !data
        ? 'error'
        : 'ok';
  const [s1, s2, s3] = data?.companies ?? [];
  const tea = data?.teas.find((t) => t.supplier.id === s1?.id);
  const name = (c: typeof s1) => c?.publicName ?? 'Demo supplier';

  const items: QueueItem[] = [
    {
      id: 'q1',
      kind: 'Tea revision',
      subject: tea?.title ?? 'Tea listing revision',
      supplier: name(s1),
      age: 'Submitted 3 days ago',
      priority: 'Overdue',
      diff: [
        { field: 'Grade', before: 'BOP', after: 'BP' },
        {
          field: 'Description',
          before: 'Strong, bright liquor suited to milk tea.',
          after: 'Strong, bright liquor suited to milk tea and masala chai.',
        },
      ],
      evidence: null,
      audit: [
        { when: '3 days ago', who: name(s1), what: 'submitted a revision' },
        { when: '2 days ago', who: 'System', what: 'image scan passed' },
      ],
    },
    {
      id: 'q2',
      kind: 'Verification',
      subject: 'Business verification',
      supplier: name(s2),
      age: 'Submitted today',
      priority: 'Due today',
      diff: [],
      evidence:
        'GST registration certificate · 1 PDF · uploaded by the company owner.',
      audit: [
        { when: 'Today', who: name(s2), what: 'uploaded evidence' },
        { when: 'Today', who: 'System', what: 'file scan passed' },
      ],
    },
    {
      id: 'q3',
      kind: 'Profile revision',
      subject: 'Company description and city',
      supplier: name(s3),
      age: 'Submitted yesterday',
      priority: 'Normal',
      diff: [
        {
          field: 'City',
          before: s3?.city || 'Not set',
          after: 'Jorhat',
        },
        {
          field: 'Description',
          before: 'Family-run leaf processor.',
          after: 'Family-run leaf processor supplying CTC and orthodox grades.',
        },
      ],
      evidence: null,
      audit: [
        { when: 'Yesterday', who: name(s3), what: 'submitted a revision' },
      ],
    },
    {
      id: 'q4',
      kind: 'Media',
      subject: 'Cover photograph',
      supplier: name(s1),
      age: 'Submitted 5 hours ago',
      priority: 'Normal',
      diff: [
        { field: 'Cover image', before: 'None', after: 'cover.jpg (scanned)' },
      ],
      evidence: null,
      audit: [
        { when: '5 hours ago', who: name(s1), what: 'uploaded an image' },
        { when: '5 hours ago', who: 'System', what: 'image scan passed' },
      ],
    },
  ];

  return <AdminProto items={mode === 'ok' ? items : []} mode={mode} />;
}
