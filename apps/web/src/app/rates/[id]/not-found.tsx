import Link from 'next/link';
import { dt, EmptyBlock } from '../../../components/ds/detail';
import ds from '../../../components/ds/ds.module.css';

export default function NotFound() {
  return (
    <div className={ds.root}>
      <section className={`${ds.container} ${dt.page}`}>
        <EmptyBlock
          heading="h1"
          title="This rate isn’t current."
          actions={
            <>
              <Link href="/rates" className={`${ds.btn} ${ds.primary}`}>
                View current rates
              </Link>
              <Link href="/companies" className={`${ds.btn} ${ds.secondary}`}>
                Browse companies
              </Link>
            </>
          }
        >
          It may have expired, been withdrawn by the supplier or not been
          approved yet.
        </EmptyBlock>
      </section>
    </div>
  );
}
