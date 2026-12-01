'use client';
import Link from 'next/link';
import { dt, EmptyBlock } from '../components/ds/detail';
import ds from '../components/ds/ds.module.css';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className={ds.root}>
      <section className={`${ds.container} ${dt.page}`}>
        <EmptyBlock
          heading="h1"
          role="alert"
          title="Something interrupted this page."
          actions={
            <>
              <button
                type="button"
                onClick={reset}
                className={`${ds.btn} ${ds.primary}`}
              >
                Try again
              </button>
              <Link href="/companies" className={`${ds.btn} ${ds.secondary}`}>
                Browse companies
              </Link>
            </>
          }
        >
          Please try loading it again.
        </EmptyBlock>
      </section>
    </div>
  );
}
