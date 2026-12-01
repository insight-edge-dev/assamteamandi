import Link from 'next/link';
import { dt, EmptyBlock } from '../components/ds/detail';
import ds from '../components/ds/ds.module.css';

export default function NotFound() {
  return (
    <div className={ds.root}>
      <section className={`${ds.container} ${dt.page}`}>
        <EmptyBlock
          heading="h1"
          title="This listing isn’t available."
          actions={
            <>
              <Link href="/companies" className={`${ds.btn} ${ds.primary}`}>
                Browse companies
              </Link>
              <Link href="/teas" className={`${ds.btn} ${ds.secondary}`}>
                Explore teas
              </Link>
            </>
          }
        >
          It may no longer be published, or the address may be incorrect.
        </EmptyBlock>
      </section>
    </div>
  );
}
