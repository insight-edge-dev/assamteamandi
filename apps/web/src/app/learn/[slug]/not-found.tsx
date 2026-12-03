import Link from 'next/link';
import { dt, EmptyBlock } from '../../../components/ds/detail';
import ds from '../../../components/ds/ds.module.css';

export default function NotFound() {
  return (
    <div className={ds.root}>
      <section className={`${ds.container} ${dt.page}`}>
        <EmptyBlock
          heading="h1"
          title="This article isn’t available."
          actions={
            <>
              <Link href="/learn" className={`${ds.btn} ${ds.primary}`}>
                Back to Knowledge Hub
              </Link>
              <Link href="/rates" className={`${ds.btn} ${ds.secondary}`}>
                Wholesale rates
              </Link>
            </>
          }
        >
          It may not be published yet, or it was archived after review.
        </EmptyBlock>
      </section>
    </div>
  );
}
